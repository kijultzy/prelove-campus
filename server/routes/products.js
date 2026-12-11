const crypto = require('node:crypto');
const express = require('express');
const { uploadProductPhotos } = require('../middleware/upload');
const { estimateFairPrice, listingFee } = require('../services/ai');
const { hydrateProducts } = require('../services/catalog');
const { notify } = require('../services/notifications');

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

function createProductsRouter(db, { requireAuth, optionalAuth }) {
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

  router.post('/', requireAuth, uploadProductPhotos.array('photos', 4), (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const cat = String(b.cat || '').trim();
    const cond = String(b.cond || '').trim();
    const defects = String(b.defects || '').trim();
    const mp = String(b.mp || '').trim();
    const price = Number(String(b.price || '').replace(/\D/g, '')) || 0;
    const newPrice = Number(String(b.newPrice || '').replace(/\D/g, '')) || null;
    const months = Number(String(b.months || '').replace(/\D/g, '')) || 6;
    const size = String(b.size || '').trim() || '-';
    const reason = String(b.reason || '').trim() || '-';
    const paymentMethod = String(b.paymentMethod || 'QRIS').trim();
    const files = req.files || [];

    const missing = [];
    if (!files.length) missing.push('minimal 1 foto');
    if (!title) missing.push('nama barang');
    if (!cat) missing.push('kategori');
    if (!cond) missing.push('kondisi');
    if (!defects) missing.push('kekurangan');
    if (!mp) missing.push('meeting point');
    if (!price) missing.push('harga jual');
    if (missing.length) {
      return res.status(400).json({ error: 'Lengkapi: ' + missing.join(', ') + '.' });
    }

    const est = estimateFairPrice(db, {
      cat,
      cond,
      newPrice: newPrice || price * 2,
      months,
    });

    const { rate, fee } = listingFee(price);
    const productId = 'p_' + crypto.randomUUID().slice(0, 8);
    const paymentId = 'pay_' + crypto.randomUUID().slice(0, 8);
    const nowIso = new Date().toISOString();
    const usage = months ? `${months} bulan` : '-';
    const icon = CAT_ICONS[cat] || 'package';

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO products (id, seller_id, title, cat, price, new_price, ai_min, ai_max, cond, defects, size, usage, months, reason, mp, status, is_ad, icon, views, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tersedia', 0, ?, 0, ?, ?)
      `).run(
        productId, req.user.id, title, cat, price, newPrice, est.min, est.max,
        cond, defects, size, usage, months, reason, mp, icon, nowIso, nowIso
      );

      const insPhoto = db.prepare('INSERT INTO product_photos (product_id, url, sort_order) VALUES (?, ?, ?)');
      files.forEach((f, idx) => {
        insPhoto.run(productId, `uploads/products/${f.filename}`, idx);
      });

      db.prepare(`
        INSERT INTO listing_payments (id, product_id, seller_id, amount, rate, method, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Lunas', ?)
      `).run(paymentId, productId, req.user.id, fee, rate, paymentMethod, nowIso);

      // Update seller's WA if provided in form
      if (b.wa) {
        const cleanWa = String(b.wa).replace(/\D/g, '').replace(/^62/, '').replace(/^0/, '');
        if (cleanWa) db.prepare('UPDATE users SET wa = ? WHERE id = ?').run(cleanWa, req.user.id);
      }

      notify(db, req.user.id, 'package-check', `Listing “${title}” berhasil ditayangkan.`, `#/produk/${productId}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    const [product] = hydrateProducts(db, [row], true);
    res.status(201).json({ product, payment: { id: paymentId, amount: fee, rate, method: paymentMethod, status: 'Lunas' } });
  });

  router.put('/:id', requireAuth, uploadProductPhotos.array('photos', 4), (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id !== req.user.id) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah listing ini.' });
    }

    const b = req.body || {};
    const title = String(b.title ?? existing.title).trim();
    const cat = String(b.cat ?? existing.cat).trim();
    const cond = String(b.cond ?? existing.cond).trim();
    const defects = String(b.defects ?? existing.defects).trim();
    const mp = String(b.mp ?? existing.mp).trim();
    const price = b.price !== undefined ? (Number(String(b.price).replace(/\D/g, '')) || 0) : existing.price;
    const newPrice = b.newPrice !== undefined
      ? (Number(String(b.newPrice).replace(/\D/g, '')) || null)
      : existing.new_price;
    const months = b.months !== undefined ? (Number(String(b.months).replace(/\D/g, '')) || 6) : (existing.months || 6);
    const size = String(b.size ?? existing.size ?? '-').trim() || '-';
    const reason = String(b.reason ?? existing.reason ?? '-').trim() || '-';

    let keptPhotos = [];
    if (b.existingPhotos !== undefined) {
      try {
        const parsed = typeof b.existingPhotos === 'string' ? JSON.parse(b.existingPhotos) : b.existingPhotos;
        if (Array.isArray(parsed)) keptPhotos = parsed.filter((u) => typeof u === 'string' && u.trim());
      } catch {
        return res.status(400).json({ error: 'Format existingPhotos tidak valid.' });
      }
    } else {
      keptPhotos = db.prepare('SELECT url FROM product_photos WHERE product_id = ? ORDER BY sort_order ASC').all(existing.id).map((r) => r.url);
    }

    const newFiles = (req.files || []).map((f) => `uploads/products/${f.filename}`);
    const finalPhotos = [...keptPhotos, ...newFiles].slice(0, 4);

    if (!finalPhotos.length) {
      return res.status(400).json({ error: 'Listing harus memiliki minimal 1 foto.' });
    }
    if (!title || !cat || !cond || !defects || !mp || !price) {
      return res.status(400).json({ error: 'Lengkapi semua kolom wajib.' });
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

    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
    const [product] = hydrateProducts(db, [row], true);
    res.json({ product });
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
    db.prepare('DELETE FROM products WHERE id = ?').run(existing.id);
    res.json({ deleted: true, id: existing.id });
  });

  router.post('/:id/report', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    const reason = String(req.body?.reason || '').trim();
    const detail = String(req.body?.detail || '').trim();
    if (!reason) return res.status(400).json({ error: 'Pilih alasan pelaporan.' });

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
