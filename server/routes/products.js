const crypto = require('node:crypto');
const express = require('express');
const { verifyUploadedImages, cleanupReqFiles, safeUnlinkUpload } = require('../middleware/upload');
const { estimateFairPrice, listingFee } = require('../services/ai');
const { hydrateProducts } = require('../services/catalog');
const { notify } = require('../services/notifications');
const {
  VALID_REPORT_REASONS,
  cleanWa,
  validateProductInput,
} = require('../services/validators');

const CAT_ICONS = {
  kost: 'bed-double',
  kuliah: 'backpack',
  elektronik: 'laptop',
  fashion: 'shirt',
  buku: 'book-open',
  hobi: 'music',
};

const CAT_NAMES = {
  kost: 'perlengkapan kost',
  kuliah: 'perlengkapan kuliah',
  elektronik: 'elektronik',
  fashion: 'fashion',
  buku: 'buku & modul',
  hobi: 'hobi & lainnya',
};

function createProductsRouter(db, { requireAuth, optionalAuth, uploadProductPhotos, uploadsDir }) {
  const router = express.Router();

  router.get('/', optionalAuth, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const cat = String(req.query.cat || '').trim();
    const condParam = req.query.cond;
    const conds = Array.isArray(condParam)
      ? condParam.map(String)
      : (condParam ? [String(condParam)] : []);
    const mp = String(req.query.mp || '').trim();
    const min = Number(req.query.min) || 0;
    const max = Number(req.query.max) || 0;
    const fair = req.query.fair === '1';
    const showAll = req.query.all === '1';
    const sort = String(req.query.sort || 'rel');

    const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
    let list = hydrateProducts(db, rows, Boolean(req.user));

    list = list.filter((p) => {
      const catName = CAT_NAMES[p.cat] || '';
      if (q && !p.title.toLowerCase().includes(q) && !catName.includes(q)) return false;
      if (cat && p.cat !== cat) return false;
      if (conds.length && !conds.includes(p.cond)) return false;
      if (mp && p.mp !== mp) return false;
      if (min && p.price < min) return false;
      if (max && p.price > max) return false;
      if (!showAll && p.status === 'Terjual') return false;
      if (fair && (p.price < p.aiMin || p.price > p.aiMax)) return false;
      return true;
    });

    const sorters = {
      rel: (a, b) => (Number(b.ad) - Number(a.ad)) || (b.sellerInfo.rating - a.sellerInfo.rating),
      new: (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      rating: (a, b) => b.sellerInfo.rating - a.sellerInfo.rating,
    };
    list.sort(sorters[sort] || sorters.rel);

    res.json({ products: list });
  });

  router.get('/:id', optionalAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    }

    db.prepare('UPDATE products SET views = views + 1 WHERE id = ?').run(row.id);
    row.views = (row.views || 0) + 1;

    const [product] = hydrateProducts(db, [row], Boolean(req.user));

    const reviews = db.prepare(`
      SELECT id, reviewer_name AS "from", rating, text, created_at
      FROM reviews WHERE seller_id = ?
      ORDER BY created_at DESC LIMIT 5
    `).all(row.seller_id).map((r) => ({
      ...r,
      date: new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    }));

    const simRows = db.prepare(`
      SELECT * FROM products
      WHERE cat = ? AND id != ? AND status != 'Terjual'
      ORDER BY views DESC LIMIT 4
    `).all(row.cat, row.id);
    const similar = hydrateProducts(db, simRows, Boolean(req.user));

    res.json({ product, reviews, similar });
  });

  router.post('/', requireAuth, uploadProductPhotos.array('photos', 4), verifyUploadedImages, (req, res, next) => {
    try {
      const b = req.body || {};
      const files = req.files || [];
      if (!files.length) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Lengkapi: minimal 1 foto.' });
      }

      const v = validateProductInput(b, { partial: false });
      const cleanedWa = b.wa ? cleanWa(b.wa, { required: false }) : '';

      const est = estimateFairPrice(db, {
        cat: v.cat,
        cond: v.cond,
        newPrice: v.newPrice || v.price * 2,
        months: v.months,
      });

      const { rate, fee } = listingFee(v.price);
      const productId = 'p_' + crypto.randomUUID().slice(0, 8);
      const paymentId = 'pay_' + crypto.randomUUID().slice(0, 8);
      const nowIso = new Date().toISOString();
      const usage = v.months ? `${v.months} bulan` : '-';
      const icon = CAT_ICONS[v.cat] || 'package';

      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO products (id, seller_id, title, cat, price, new_price, ai_min, ai_max, cond, defects, size, usage, months, reason, mp, status, is_ad, icon, views, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tersedia', 0, ?, 0, ?, ?)
        `).run(
          productId, req.user.id, v.title, v.cat, v.price, v.newPrice, est.min, est.max,
          v.cond, v.defects, v.size, usage, v.months, v.reason, v.mp, icon, nowIso, nowIso
        );

        const insPhoto = db.prepare('INSERT INTO product_photos (product_id, url, sort_order) VALUES (?, ?, ?)');
        files.forEach((f, idx) => {
          insPhoto.run(productId, `uploads/products/${f.filename}`, idx);
        });

        db.prepare(`
          INSERT INTO listing_payments (id, product_id, seller_id, amount, rate, method, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'Lunas', ?)
        `).run(paymentId, productId, req.user.id, fee, rate, v.paymentMethod, nowIso);

        if (cleanedWa) {
          db.prepare('UPDATE users SET wa = ? WHERE id = ?').run(cleanedWa, req.user.id);
        }

        notify(db, req.user.id, 'package-check', `Listing “${v.title}” berhasil ditayangkan.`, `#/produk/${productId}`);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      const [product] = hydrateProducts(db, [row], true);
      res.status(201).json({
        product,
        payment: { id: paymentId, amount: fee, rate, method: v.paymentMethod, status: 'Lunas' },
      });
    } catch (err) {
      cleanupReqFiles(req);
      next(err);
    }
  });

  router.put('/:id', requireAuth, uploadProductPhotos.array('photos', 4), verifyUploadedImages, (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
      if (!existing) {
        cleanupReqFiles(req);
        return res.status(404).json({ error: 'Barang tidak ditemukan.' });
      }
      if (existing.seller_id !== req.user.id) {
        cleanupReqFiles(req);
        return res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah listing ini.' });
      }

      const b = req.body || {};
      const v = validateProductInput(b, { partial: true });

      const title = v.title ?? existing.title;
      const cat = v.cat ?? existing.cat;
      const cond = v.cond ?? existing.cond;
      const defects = v.defects ?? existing.defects;
      const mp = v.mp ?? existing.mp;
      const price = v.price ?? existing.price;
      const newPrice = b.newPrice !== undefined ? v.newPrice : existing.new_price;
      const months = v.months ?? (existing.months ?? 6);
      const size = v.size ?? (existing.size || '-');
      const reason = v.reason ?? (existing.reason || '-');

      const currentPhotos = db
        .prepare('SELECT url FROM product_photos WHERE product_id = ? ORDER BY sort_order ASC, id ASC')
        .all(existing.id)
        .map((r) => r.url);
      const currentSet = new Set(currentPhotos);

      let keptPhotos = currentPhotos;
      if (b.existingPhotos !== undefined) {
        let parsed;
        try {
          parsed = typeof b.existingPhotos === 'string' ? JSON.parse(b.existingPhotos) : b.existingPhotos;
        } catch {
          cleanupReqFiles(req);
          return res.status(400).json({ error: 'Format existingPhotos tidak valid.' });
        }
        if (!Array.isArray(parsed)) {
          cleanupReqFiles(req);
          return res.status(400).json({ error: 'Format existingPhotos harus berupa array.' });
        }
        keptPhotos = [];
        for (const u of parsed) {
          if (typeof u !== 'string' || !currentSet.has(u)) {
            cleanupReqFiles(req);
            return res.status(400).json({ error: 'Daftar foto lama mengandung referensi yang tidak valid.' });
          }
          if (!keptPhotos.includes(u)) keptPhotos.push(u);
        }
      }

      const newFiles = (req.files || []).map((f) => `uploads/products/${f.filename}`);
      const finalPhotos = [...keptPhotos, ...newFiles];

      if (finalPhotos.length === 0) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Listing harus memiliki minimal 1 foto.' });
      }
      if (finalPhotos.length > 4) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Maksimal 4 foto per listing.' });
      }

      const est = estimateFairPrice(db, {
        cat,
        cond,
        newPrice: newPrice || price * 2,
        months,
      });
      const nowIso = new Date().toISOString();
      const usage = months ? `${months} bulan` : '-';
      const icon = CAT_ICONS[cat] || 'package';

      db.exec('BEGIN');
      try {
        db.prepare(`
          UPDATE products
          SET title = ?, cat = ?, price = ?, new_price = ?, ai_min = ?, ai_max = ?, cond = ?, defects = ?, size = ?, usage = ?, months = ?, reason = ?, mp = ?, icon = ?, updated_at = ?
          WHERE id = ?
        `).run(
          title, cat, price, newPrice, est.min, est.max, cond, defects, size, usage, months, reason, mp, icon, nowIso, existing.id
        );

        db.prepare('DELETE FROM product_photos WHERE product_id = ?').run(existing.id);
        const insPhoto = db.prepare('INSERT INTO product_photos (product_id, url, sort_order) VALUES (?, ?, ?)');
        finalPhotos.forEach((url, idx) => insPhoto.run(existing.id, url, idx));

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const finalSet = new Set(finalPhotos);
      for (const oldUrl of currentPhotos) {
        if (!finalSet.has(oldUrl)) safeUnlinkUpload(uploadsDir, oldUrl);
      }

      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
      const [product] = hydrateProducts(db, [row], true);
      res.json({ product });
    } catch (err) {
      cleanupReqFiles(req);
      next(err);
    }
  });

  router.patch('/:id/status', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id !== req.user.id) {
      return res.status(403).json({ error: 'Anda tidak berhak mengubah status barang ini.' });
    }
    const status = String(req.body?.status || '');
    if (!['Tersedia', 'Dipesan', 'Terjual'].includes(status)) {
      return res.status(400).json({ error: 'Status stok tidak valid.' });
    }
    db.prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ?').run(status, new Date().toISOString(), existing.id);
    res.json({ id: existing.id, status });
  });

  router.delete('/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id !== req.user.id) {
      return res.status(403).json({ error: 'Anda tidak berhak menghapus barang ini.' });
    }
    const photos = db.prepare('SELECT url FROM product_photos WHERE product_id = ?').all(existing.id).map((r) => r.url);
    db.prepare('DELETE FROM products WHERE id = ?').run(existing.id);
    for (const url of photos) {
      safeUnlinkUpload(uploadsDir, url);
    }
    res.json({ deleted: true, id: existing.id });
  });

  router.post('/:id/report', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });

    const reason = String(req.body?.reason || '').trim();
    const detail = String(req.body?.detail || '').trim();
    if (!VALID_REPORT_REASONS.has(reason)) {
      return res.status(400).json({ error: 'Alasan pelaporan tidak valid.' });
    }
    if (detail.length > 1000) {
      return res.status(400).json({ error: 'Detail laporan maksimal 1000 karakter.' });
    }

    const id = 'rep_' + crypto.randomUUID().slice(0, 8);
    db.prepare(`
      INSERT INTO reports (id, product_id, reporter_id, reason, detail, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'Ditinjau', ?)
    `).run(id, existing.id, req.user.id, reason, detail, new Date().toISOString());

    notify(db, req.user.id, 'shield-check', `Laporan untuk “${existing.title}” (${reason}) telah diterima admin.`, '');
    res.status(201).json({ id, status: 'Ditinjau' });
  });

  return router;
}

module.exports = { createProductsRouter };
