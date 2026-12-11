const crypto = require('node:crypto');
const express = require('express');
const { verifyUploadedImages, cleanupReqFiles, safeUnlinkUpload } = require('../middleware/upload');
const { estimateFairPrice, listingFee } = require('../services/ai');
const { hydrateProducts, formatRelativeTime } = require('../services/catalog');
const { notify } = require('../services/notifications');
const {
  VALID_PAYMENT_METHODS,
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

function generatePaymentRef(method) {
  const prefixMap = {
    QRIS: 'QRIS',
    GoPay: 'GOPAY',
    OVO: 'OVO',
    DANA: 'DANA',
    'Transfer Virtual Account': 'VA-8808',
  };
  const prefix = prefixMap[method] || 'PAY';
  return `${prefix}-${crypto.randomInt(100000, 1000000)}`;
}

function rejectPendingOrdersForProduct(db, productId, title, nowIso) {
  const pending = db.prepare(`
    SELECT id, buyer_id, voucher_code FROM orders
    WHERE product_id = ? AND status = 'Menunggu konfirmasi'
  `).all(productId);
  for (const o of pending) {
    db.prepare(`UPDATE orders SET status = 'Ditolak', updated_at = ? WHERE id = ?`).run(nowIso, o.id);
    if (o.voucher_code) {
      db.prepare(`UPDATE vouchers SET status = 'Aktif' WHERE code = ?`).run(o.voucher_code);
    }
    notify(db, o.buyer_id, 'x-circle', `Pengajuan COD untuk “${title}” dibatalkan karena penjual memperbarui status stok/listing.`, '#/pesanan');
  }
}

function parseRupiahQuery(val) {
  if (val === undefined || val === null || val === '') return 0;
  const digits = String(val).replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

const VIEW_TTL_MS = 15 * 60 * 1000;

function createProductsRouter(db, { requireAuth, optionalAuth, uploadProductPhotos, uploadsDir }) {
  const router = express.Router();
  const recentViews = new Map();
  const viewCleanup = setInterval(() => {
    const now = Date.now();
    for (const [k, exp] of recentViews.entries()) {
      if (exp <= now) recentViews.delete(k);
    }
  }, 5 * 60 * 1000);
  if (typeof viewCleanup.unref === 'function') viewCleanup.unref();

  router.get('/', optionalAuth, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const cat = String(req.query.cat || '').trim();
    const condParam = req.query.cond;
    const conds = Array.isArray(condParam)
      ? condParam.map(String).filter(Boolean)
      : (condParam ? [String(condParam)] : []);
    const mp = String(req.query.mp || '').trim();
    const min = parseRupiahQuery(req.query.min);
    const max = parseRupiahQuery(req.query.max);
    const fair = req.query.fair === '1';
    const showAll = req.query.all === '1';
    const sort = String(req.query.sort || 'rel');
    const hasPaginationParam = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = hasPaginationParam
      ? Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 12))
      : 50;

    if (min > 0 && max > 0 && min > max) {
      return res.json({
        products: [],
        total: 0,
        page: 1,
        limit,
        totalPages: 0,
        hasMore: false,
        priceRangeInvalid: true,
      });
    }

    const where = ['p.is_deleted = 0'];
    const params = [];

    if (cat) { where.push('p.cat = ?'); params.push(cat); }
    if (conds.length) {
      where.push(`p.cond IN (${conds.map(() => '?').join(',')})`);
      params.push(...conds);
    }
    if (mp) { where.push('p.mp = ?'); params.push(mp); }
    if (min > 0) { where.push('p.price >= ?'); params.push(min); }
    if (max > 0) { where.push('p.price <= ?'); params.push(max); }
    if (!showAll) { where.push("p.status != 'Terjual'"); }
    if (fair) { where.push('p.price >= p.ai_min AND p.price <= p.ai_max'); }

    const rows = db.prepare(`
      SELECT p.*
      FROM products p
      WHERE ${where.join(' AND ')}
      ORDER BY p.created_at DESC
    `).all(...params);

    let list = hydrateProducts(db, rows, Boolean(req.user));

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      list = list.filter((p) => {
        const searchable = [
          p.title,
          CAT_NAMES[p.cat] || '',
          p.defects,
          p.reason,
          p.size,
          p.mp,
          p.sellerInfo?.name || '',
          p.sellerInfo?.prodi || '',
        ].join(' ').toLowerCase();
        return tokens.every((tok) => searchable.includes(tok));
      });
    }

    const sorters = {
      rel: (a, b) => (Number(b.ad) - Number(a.ad)) || ((b.sellerInfo?.rating || 0) - (a.sellerInfo?.rating || 0)),
      new: (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      rating: (a, b) => (b.sellerInfo?.rating || 0) - (a.sellerInfo?.rating || 0),
    };
    list.sort(sorters[sort] || sorters.rel);

    const total = list.length;
    const totalPages = Math.ceil(total / limit);
    const offset = (page - 1) * limit;
    const pagedList = list.slice(offset, offset + limit);

    res.json({
      products: pagedList,
      total,
      page,
      limit,
      totalPages,
      hasMore: offset + pagedList.length < total,
      priceRangeInvalid: false,
    });
  });

  router.get('/:id', optionalAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    }

    const skipTrack = req.query.track === '0' || (req.user && req.user.id === row.seller_id);
    if (!skipTrack) {
      const viewerKey = req.user ? `u:${req.user.id}` : `ip:${req.ip || 'anon'}`;
      const viewKey = `${viewerKey}:${row.id}`;
      const now = Date.now();
      const exp = recentViews.get(viewKey) || 0;
      if (exp <= now) {
        recentViews.set(viewKey, now + VIEW_TTL_MS);
        db.prepare('UPDATE products SET views = views + 1 WHERE id = ?').run(row.id);
        row.views = (row.views || 0) + 1;
      }
    }

    const [product] = hydrateProducts(db, [row], Boolean(req.user));

    const reviews = db.prepare(`
      SELECT r.id, r.reviewer_name AS "from", r.rating, r.text, r.created_at, p.title AS product_title
      FROM reviews r
      LEFT JOIN products p ON p.id = r.product_id
      WHERE r.seller_id = ?
      ORDER BY r.created_at DESC LIMIT 5
    `).all(row.seller_id).map((r) => ({
      id: r.id,
      from: r.from,
      rating: r.rating,
      text: r.text,
      productTitle: r.product_title || null,
      date: new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    }));

    const simRows = db.prepare(`
      SELECT * FROM products
      WHERE cat = ? AND id != ? AND status != 'Terjual' AND is_deleted = 0
      ORDER BY views DESC LIMIT 4
    `).all(row.cat, row.id);
    const similar = hydrateProducts(db, simRows, Boolean(req.user));

    const comments = db.prepare(`
      SELECT c.id, c.user_id, c.body, c.created_at, u.name AS author_name, u.prodi AS author_prodi
      FROM product_comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.product_id = ?
      ORDER BY c.created_at ASC
      LIMIT 50
    `).all(row.id).map((c) => ({
      id: c.id,
      userId: c.user_id,
      authorName: c.author_name,
      authorProdi: c.author_prodi,
      isSeller: c.user_id === row.seller_id,
      body: c.body,
      time: formatRelativeTime(c.created_at),
    }));

    res.json({ product, reviews, similar, comments });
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
      const effectiveWa = cleanedWa || req.user.wa || '';
      if (!effectiveWa) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Nomor WhatsApp aktif wajib diisi agar pembeli dapat menghubungimu saat COD.' });
      }

      const est = estimateFairPrice(db, {
        cat: v.cat,
        cond: v.cond,
        newPrice: v.newPrice || v.price * 2,
        months: v.months,
      });

      const { rate, fee } = listingFee(v.price);
      const productId = 'p_' + crypto.randomUUID().slice(0, 8);
      const paymentId = 'pay_' + crypto.randomUUID().slice(0, 8);
      const paymentRef = generatePaymentRef(v.paymentMethod);
      const nowIso = new Date().toISOString();
      const usage = v.months ? `${v.months} bulan` : '-';
      const icon = CAT_ICONS[v.cat] || 'package';

      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO products (id, seller_id, title, cat, price, new_price, ai_min, ai_max, cond, defects, size, usage, months, reason, mp, status, is_ad, is_deleted, icon, views, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tersedia', 0, 0, ?, 0, ?, ?)
        `).run(
          productId, req.user.id, v.title, v.cat, v.price, v.newPrice, est.min, est.max,
          v.cond, v.defects, v.size, usage, v.months, v.reason, v.mp, icon, nowIso, nowIso
        );

        const insPhoto = db.prepare('INSERT INTO product_photos (product_id, url, sort_order) VALUES (?, ?, ?)');
        files.forEach((f, idx) => {
          insPhoto.run(productId, `uploads/products/${f.filename}`, idx);
        });

        db.prepare(`
          INSERT INTO listing_payments (id, product_id, seller_id, amount, rate, method, payment_ref, note, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Biaya tayang listing baru', 'Lunas', ?)
        `).run(paymentId, productId, req.user.id, fee, rate, v.paymentMethod, paymentRef, nowIso);

        if (cleanedWa) {
          db.prepare('UPDATE users SET wa = ? WHERE id = ?').run(cleanedWa, req.user.id);
        }

        notify(db, req.user.id, 'package-check', `Listing “${v.title}” berhasil ditayangkan (${paymentRef}).`, `#/produk/${productId}`);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      const [product] = hydrateProducts(db, [row], true);
      res.status(201).json({
        product,
        payment: { id: paymentId, paymentRef, amount: fee, rate, method: v.paymentMethod, status: 'Lunas' },
      });
    } catch (err) {
      cleanupReqFiles(req);
      next(err);
    }
  });

  router.put('/:id', requireAuth, uploadProductPhotos.array('photos', 4), verifyUploadedImages, (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
      if (!existing) {
        cleanupReqFiles(req);
        return res.status(404).json({ error: 'Barang tidak ditemukan.' });
      }
      if (existing.seller_id !== req.user.id) {
        cleanupReqFiles(req);
        return res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah listing ini.' });
      }
      if (existing.status === 'Terjual') {
        cleanupReqFiles(req);
        return res.status(409).json({ error: 'Barang yang sudah terjual tidak dapat diedit.' });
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

      // Lock price while an active Dijadwalkan COD exists
      const activeScheduled = db.prepare(`
        SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND status = 'Dijadwalkan'
      `).get(existing.id);
      if (activeScheduled.cnt > 0 && price !== existing.price) {
        cleanupReqFiles(req);
        return res.status(409).json({ error: 'Harga barang tidak dapat diubah saat sedang ada jadwal COD aktif.' });
      }

      // Check listing fee top-up if price increased
      let topUpInfo = null;
      if (price > existing.price) {
        const paidRow = db.prepare(`
          SELECT COALESCE(SUM(amount), 0) AS paid, COUNT(*) AS cnt
          FROM listing_payments WHERE product_id = ? AND status = 'Lunas'
        `).get(existing.id);
        const coveredFee = paidRow.cnt > 0 ? paidRow.paid : listingFee(existing.price).fee;
        const { rate: newRate, fee: requiredFee } = listingFee(price);
        const topUpFee = Math.max(0, requiredFee - coveredFee);
        if (topUpFee > 0) {
          const method = b.paymentMethod !== undefined ? String(b.paymentMethod).trim() : '';
          if (!method) {
            cleanupReqFiles(req);
            return res.status(402).json({
              error: `Kenaikan harga memerlukan pembayaran selisih biaya listing sebesar Rp${topUpFee.toLocaleString('id-ID')}.`,
              topUpRequired: true,
              topUpFee,
              newRate,
            });
          }
          if (!VALID_PAYMENT_METHODS.has(method)) {
            cleanupReqFiles(req);
            return res.status(400).json({ error: 'Metode pembayaran biaya listing tidak valid.' });
          }
          topUpInfo = {
            id: 'pay_' + crypto.randomUUID().slice(0, 8),
            paymentRef: generatePaymentRef(method),
            amount: topUpFee,
            rate: newRate,
            method,
          };
        }
      }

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

        if (topUpInfo) {
          db.prepare(`
            INSERT INTO listing_payments (id, product_id, seller_id, amount, rate, method, payment_ref, note, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Selisih kenaikan harga listing', 'Lunas', ?)
          `).run(topUpInfo.id, existing.id, req.user.id, topUpInfo.amount, topUpInfo.rate, topUpInfo.method, topUpInfo.paymentRef, nowIso);
        }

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
      res.json({ product, ...(topUpInfo ? { topUpPayment: { ...topUpInfo, status: 'Lunas' } } : {}) });
    } catch (err) {
      cleanupReqFiles(req);
      next(err);
    }
  });

  router.patch('/:id/status', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id !== req.user.id) {
      return res.status(403).json({ error: 'Anda tidak berhak mengubah status barang ini.' });
    }

    const status = String(req.body?.status || '');
    if (!['Tersedia', 'Dipesan', 'Terjual'].includes(status)) {
      return res.status(400).json({ error: 'Status stok tidak valid.' });
    }

    const completedOrder = db.prepare(`
      SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND status = 'Selesai'
    `).get(existing.id);
    if (completedOrder.cnt > 0) {
      return res.status(409).json({ error: 'Barang sudah terjual melalui transaksi COD dan statusnya tidak dapat diubah kembali.' });
    }

    const activeOrder = db.prepare(`
      SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND status = 'Dijadwalkan'
    `).get(existing.id);
    if (activeOrder.cnt > 0) {
      return res.status(409).json({ error: 'Status stok dikunci karena sedang ada jadwal COD aktif. Kelola dari menu Permintaan COD.' });
    }

    const nowIso = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ?').run(status, nowIso, existing.id);
      if (status !== 'Tersedia') {
        rejectPendingOrdersForProduct(db, existing.id, existing.title, nowIso);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ id: existing.id, status });
  });

  router.delete('/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id !== req.user.id) {
      return res.status(403).json({ error: 'Anda tidak berhak menghapus barang ini.' });
    }

    const activeOrder = db.prepare(`
      SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND status = 'Dijadwalkan'
    `).get(existing.id);
    if (activeOrder.cnt > 0) {
      return res.status(409).json({ error: 'Barang sedang memiliki jadwal COD aktif. Selesaikan atau batalkan jadwal COD terlebih dahulu.' });
    }

    const orderCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ?').get(existing.id).cnt;
    const nowIso = new Date().toISOString();

    if (orderCount > 0) {
      db.exec('BEGIN');
      try {
        rejectPendingOrdersForProduct(db, existing.id, existing.title, nowIso);
        db.prepare('UPDATE products SET is_deleted = 1, updated_at = ? WHERE id = ?').run(nowIso, existing.id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return res.json({ deleted: true, softDeleted: true, id: existing.id });
    }

    const photos = db.prepare('SELECT url FROM product_photos WHERE product_id = ?').all(existing.id).map((r) => r.url);
    db.prepare('DELETE FROM products WHERE id = ?').run(existing.id);
    for (const url of photos) {
      safeUnlinkUpload(uploadsDir, url);
    }
    res.json({ deleted: true, softDeleted: false, id: existing.id });
  });

  router.post('/:id/report', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (existing.seller_id === req.user.id) {
      return res.status(400).json({ error: 'Anda tidak dapat melaporkan listing Anda sendiri.' });
    }

    const dup = db.prepare(`
      SELECT id FROM reports WHERE product_id = ? AND reporter_id = ? AND status = 'Ditinjau'
    `).get(existing.id, req.user.id);
    if (dup) {
      return res.status(409).json({ error: 'Anda sudah melaporkan iklan ini dan laporan sedang ditinjau admin.' });
    }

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

  router.post('/:id/comments', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan.' });

    const body = String(req.body?.body || '').trim();
    if (body.length < 2 || body.length > 500) {
      return res.status(400).json({ error: 'Pertanyaan atau komentar harus antara 2–500 karakter.' });
    }

    const nowIso = new Date().toISOString();
    const info = db.prepare(`
      INSERT INTO product_comments (product_id, user_id, body, created_at)
      VALUES (?, ?, ?, ?)
    `).run(existing.id, req.user.id, body, nowIso);

    if (req.user.id !== existing.seller_id) {
      notify(
        db,
        existing.seller_id,
        'message-circle',
        `${req.user.name} bertanya tentang “${existing.title}”: "${body.slice(0, 60)}${body.length > 60 ? '…' : ''}"`,
        `#/produk/${existing.id}`
      );
    } else {
      const askers = db.prepare(`
        SELECT DISTINCT user_id FROM product_comments
        WHERE product_id = ? AND user_id != ?
      `).all(existing.id, existing.seller_id);
      for (const a of askers) {
        notify(
          db,
          a.user_id,
          'message-circle',
          `Penjual membalas diskusi pada “${existing.title}”.`,
          `#/produk/${existing.id}`
        );
      }
    }

    res.status(201).json({
      comment: {
        id: Number(info.lastInsertRowid),
        userId: req.user.id,
        authorName: req.user.name,
        authorProdi: req.user.prodi,
        isSeller: req.user.id === existing.seller_id,
        body,
        time: formatRelativeTime(nowIso),
      },
    });
  });

  return router;
}

module.exports = { createProductsRouter };
