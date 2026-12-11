const crypto = require('node:crypto');
const express = require('express');
const { getProductPhotos } = require('../services/catalog');
const { notify } = require('../services/notifications');
const { VALID_MEETING_POINTS } = require('../services/validators');

function formatOrderRow(db, row, viewerRole = 'buyer') {
  const photos = getProductPhotos(db, row.product_id);
  const unitPrice = row.agreed_price ?? row.product_price;
  const discountAmount = row.discount_amount || 0;
  const finalPrice = Math.max(0, unitPrice - discountAmount);

  const out = {
    id: row.id,
    product: row.product_id,
    productTitle: row.product_title,
    productPrice: unitPrice,
    discountAmount,
    finalPrice,
    productCat: row.product_cat,
    productPhoto: photos[0] || null,
    productDeleted: Boolean(row.product_deleted),
    buyerId: row.buyer_id,
    buyerName: row.buyer_name,
    buyerWa: row.buyer_wa || '',
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    sellerWa: row.seller_wa || '',
    mp: row.mp,
    time: row.scheduled_time,
    note: row.note || '',
    sellerNote: row.seller_note || '',
    rescheduleStatus: row.reschedule_status || null,
    cancelReason: row.cancel_reason || '',
    status: row.status,
    voucherCode: row.voucher_code || null,
    reviewed: Boolean(row.reviewed),
    createdAt: row.created_at,
  };

  if (viewerRole === 'buyer' && row.status === 'Dijadwalkan') {
    out.handoverCode = row.handover_code || '';
  }

  return out;
}

const ORDER_SELECT_SQL = `
  SELECT o.*, p.title AS product_title, p.price AS product_price, p.cat AS product_cat, p.is_deleted AS product_deleted,
         b.name AS buyer_name, b.wa AS buyer_wa, s.name AS seller_name, s.wa AS seller_wa
  FROM orders o
  JOIN products p ON p.id = o.product_id
  JOIN users b ON b.id = o.buyer_id
  JOIN users s ON s.id = o.seller_id
`;

function createOrdersRouter(db, { requireAuth }) {
  const router = express.Router();

  router.post('/', requireAuth, (req, res) => {
    const { productId, mp, date, hour, note, voucherCode } = req.body || {};
    const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(String(productId || ''));
    if (!product) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    if (product.status !== 'Tersedia') {
      return res.status(400).json({ error: `Barang sedang berstatus "${product.status}" dan tidak dapat diajukan COD.` });
    }
    if (product.seller_id === req.user.id) {
      return res.status(400).json({ error: 'Anda tidak dapat mengajukan COD untuk barang Anda sendiri.' });
    }

    const dupOrder = db.prepare(`
      SELECT id FROM orders
      WHERE product_id = ? AND buyer_id = ? AND status IN ('Menunggu konfirmasi', 'Dijadwalkan')
    `).get(product.id, req.user.id);
    if (dupOrder) {
      return res.status(409).json({ error: 'Anda sudah memiliki pengajuan COD aktif untuk barang ini.' });
    }

    const cleanMp = String(mp || '').trim();
    const cleanDate = String(date || '').trim();
    const cleanHour = String(hour || '').trim();
    const cleanNote = String(note || '').trim();

    if (!VALID_MEETING_POINTS.has(cleanMp)) {
      return res.status(400).json({ error: 'Meeting point tidak valid.' });
    }
    if (!cleanDate || cleanDate.length > 40 || !cleanHour || cleanHour.length > 10) {
      return res.status(400).json({ error: 'Pilih tanggal dan jam COD yang valid.' });
    }
    if (cleanNote.length > 500) {
      return res.status(400).json({ error: 'Catatan maksimal 500 karakter.' });
    }

    let cleanVoucher = null;
    let discountAmount = 0;
    if (voucherCode) {
      const codeUpper = String(voucherCode).trim().toUpperCase();
      const v = db.prepare(`
        SELECT * FROM vouchers WHERE code = ? AND user_id = ? AND status = 'Aktif'
      `).get(codeUpper, req.user.id);
      if (!v) return res.status(400).json({ error: 'Voucher tidak ditemukan atau sudah dipakai.' });
      if (new Date(v.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ error: 'Voucher sudah kedaluwarsa.' });
      }
      cleanVoucher = v.code;
      discountAmount = Math.min(product.price, v.discount_value);
    }

    const orderId = 'o_' + crypto.randomUUID().slice(0, 8);
    const nowIso = new Date().toISOString();
    const scheduledTime = `${cleanDate} · ${cleanHour}`;
    const agreedPrice = product.price;

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO orders (id, product_id, buyer_id, seller_id, mp, scheduled_time, note, status, agreed_price, voucher_code, discount_amount, reviewed, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Menunggu konfirmasi', ?, ?, ?, 0, ?, ?)
      `).run(
        orderId, product.id, req.user.id, product.seller_id,
        cleanMp, scheduledTime, cleanNote,
        agreedPrice, cleanVoucher, discountAmount, nowIso, nowIso
      );

      if (cleanVoucher) {
        db.prepare(`UPDATE vouchers SET status = 'Direservasi' WHERE code = ?`).run(cleanVoucher);
      }

      notify(
        db,
        product.seller_id,
        'handshake',
        `${req.user.name} mengajukan COD untuk “${product.title}” (${scheduledTime}).`,
        '#/seller/cod'
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const created = db.prepare(`${ORDER_SELECT_SQL} WHERE o.id = ?`).get(orderId);
    res.status(201).json({ order: formatOrderRow(db, created, 'buyer') });
  });

  router.get('/buyer', requireAuth, (req, res) => {
    const rows = db.prepare(`${ORDER_SELECT_SQL} WHERE o.buyer_id = ? ORDER BY o.created_at DESC`).all(req.user.id);
    res.json({ orders: rows.map((r) => formatOrderRow(db, r, 'buyer')) });
  });

  router.get('/seller', requireAuth, (req, res) => {
    const rows = db.prepare(`${ORDER_SELECT_SQL} WHERE o.seller_id = ? ORDER BY o.created_at DESC`).all(req.user.id);
    res.json({ orders: rows.map((r) => formatOrderRow(db, r, 'seller')) });
  });

  router.patch('/:id/status', requireAuth, (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Pesanan COD tidak ditemukan.' });

    const nextStatus = String(req.body?.status || '');
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(order.product_id);
    const nowIso = new Date().toISOString();

    if (nextStatus === 'Dijadwalkan') {
      if (order.seller_id !== req.user.id) return res.status(403).json({ error: 'Hanya penjual yang dapat menerima COD.' });
      if (order.status !== 'Menunggu konfirmasi') return res.status(400).json({ error: 'Status pesanan tidak valid untuk diterima.' });

      const anotherScheduled = db.prepare(`
        SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND id != ? AND status = 'Dijadwalkan'
      `).get(order.product_id, order.id);

      if (!product || product.is_deleted || product.status !== 'Tersedia' || anotherScheduled.cnt > 0) {
        return res.status(409).json({ error: 'Barang ini sudah dijadwalkan atau terjual ke pembeli lain.' });
      }

      const handoverCode = String(crypto.randomInt(1000, 10000));
      const competing = db.prepare(`
        SELECT id, buyer_id, voucher_code FROM orders
        WHERE product_id = ? AND id != ? AND status = 'Menunggu konfirmasi'
      `).all(order.product_id, order.id);

      db.exec('BEGIN');
      try {
        db.prepare(`
          UPDATE orders SET status = 'Dijadwalkan', handover_code = ?, updated_at = ? WHERE id = ?
        `).run(handoverCode, nowIso, order.id);
        db.prepare(`UPDATE products SET status = 'Dipesan', updated_at = ? WHERE id = ?`).run(nowIso, order.product_id);

        for (const other of competing) {
          db.prepare(`UPDATE orders SET status = 'Ditolak', updated_at = ? WHERE id = ?`).run(nowIso, other.id);
          if (other.voucher_code) {
            db.prepare(`UPDATE vouchers SET status = 'Aktif' WHERE code = ?`).run(other.voucher_code);
          }
          notify(db, other.buyer_id, 'x-circle', `Maaf, “${product.title}” sudah dijadwalkan COD dengan pembeli lain.`, '#/pesanan');
        }

        notify(db, order.buyer_id, 'calendar-check', `COD “${product.title}” diterima & dijadwalkan (${order.scheduled_time}). Cek kode serah terima di halaman Pesanan.`, '#/pesanan');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return res.json({ id: order.id, status: 'Dijadwalkan', productStatus: 'Dipesan' });
    }

    if (nextStatus === 'Ditolak') {
      if (order.seller_id !== req.user.id) return res.status(403).json({ error: 'Hanya penjual yang dapat menolak COD.' });
      if (order.status !== 'Menunggu konfirmasi') return res.status(400).json({ error: 'Status pesanan tidak valid untuk ditolak.' });

      db.exec('BEGIN');
      try {
        db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run('Ditolak', nowIso, order.id);
        if (order.voucher_code) {
          db.prepare("UPDATE vouchers SET status = 'Aktif' WHERE code = ?").run(order.voucher_code);
        }
        notify(db, order.buyer_id, 'x-circle', `Permintaan COD untuk “${product.title}” ditolak penjual.`, '#/pesanan');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return res.json({ id: order.id, status: 'Ditolak' });
    }

    if (nextStatus === 'Dibatalkan') {
      const isOrderBuyer = order.buyer_id === req.user.id;
      const isOrderSeller = order.seller_id === req.user.id;
      if (!isOrderBuyer && !isOrderSeller) {
        return res.status(403).json({ error: 'Anda tidak berhak membatalkan pesanan ini.' });
      }
      if (isOrderBuyer && !['Menunggu konfirmasi', 'Dijadwalkan'].includes(order.status)) {
        return res.status(400).json({ error: 'Pesanan yang sudah selesai/ditolak tidak bisa dibatalkan.' });
      }
      if (isOrderSeller && order.status !== 'Dijadwalkan') {
        return res.status(400).json({ error: 'Penjual hanya dapat membatalkan jadwal COD yang berstatus Dijadwalkan.' });
      }

      const cancelReason = String(req.body?.cancelReason || '').trim().slice(0, 300);

      db.exec('BEGIN');
      try {
        db.prepare(`
          UPDATE orders SET status = 'Dibatalkan', cancel_reason = ?, handover_code = NULL, updated_at = ?
          WHERE id = ?
        `).run(cancelReason, nowIso, order.id);

        const otherScheduled = db.prepare(`
          SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ? AND id != ? AND status = 'Dijadwalkan'
        `).get(order.product_id, order.id);
        if (otherScheduled.cnt === 0 && product && product.status === 'Dipesan') {
          db.prepare("UPDATE products SET status = 'Tersedia', updated_at = ? WHERE id = ?").run(nowIso, order.product_id);
        }
        if (order.voucher_code) {
          db.prepare("UPDATE vouchers SET status = 'Aktif' WHERE code = ?").run(order.voucher_code);
        }

        const reasonText = cancelReason ? ` Alasan: ${cancelReason}` : '';
        if (isOrderBuyer) {
          notify(db, order.seller_id, 'x-circle', `Pembeli membatalkan COD untuk “${product.title}”.${reasonText}`, '#/seller/cod');
        } else {
          notify(db, order.buyer_id, 'x-circle', `Penjual membatalkan jadwal COD untuk “${product.title}”.${reasonText}`, '#/pesanan');
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return res.json({ id: order.id, status: 'Dibatalkan', cancelReason });
    }

    if (nextStatus === 'Selesai') {
      const isOrderBuyer = order.buyer_id === req.user.id;
      const isOrderSeller = order.seller_id === req.user.id;
      if (!isOrderBuyer && !isOrderSeller) {
        return res.status(403).json({ error: 'Anda tidak terlibat dalam pesanan ini.' });
      }
      if (order.status !== 'Dijadwalkan') {
        return res.status(400).json({ error: 'Hanya pesanan berstatus Dijadwalkan yang dapat diselesaikan.' });
      }

      // Seller completing COD must provide the 4-digit handover PIN from buyer
      if (isOrderSeller) {
        const providedPin = String(req.body?.handoverCode || '').trim();
        if (!/^\d{4}$/.test(providedPin) || providedPin !== String(order.handover_code || '')) {
          return res.status(400).json({ error: 'Masukkan 4 digit kode serah terima yang valid dari pembeli.' });
        }
      }

      const basePrice = order.agreed_price ?? product.price;
      const netPaid = Math.max(0, basePrice - (order.discount_amount || 0));

      // Anti-farming daily cap: max 3 purchase point rewards per 24 hours
      const cutoffIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const recentRewards = db.prepare(`
        SELECT COUNT(*) AS cnt FROM points_history
        WHERE user_id = ? AND title LIKE 'Pembelian:%' AND created_at > ?
      `).get(order.buyer_id, cutoffIso).cnt;
      const earned = recentRewards < 3 ? Math.max(1, Math.floor(netPaid / 1000)) : 0;

      db.exec('BEGIN');
      try {
        db.prepare('UPDATE orders SET status = ?, handover_code = NULL, updated_at = ? WHERE id = ?').run('Selesai', nowIso, order.id);
        db.prepare("UPDATE products SET status = 'Terjual', updated_at = ? WHERE id = ?").run(nowIso, order.product_id);
        if (order.voucher_code) {
          db.prepare("UPDATE vouchers SET status = 'Terpakai' WHERE code = ?").run(order.voucher_code);
        }
        if (earned > 0) {
          db.prepare('UPDATE users SET points = points + ? WHERE id = ?').run(earned, order.buyer_id);
          db.prepare(`
            INSERT INTO points_history (user_id, title, delta, created_at)
            VALUES (?, ?, ?, ?)
          `).run(order.buyer_id, `Pembelian: ${product.title}`, earned, nowIso);
        }

        const ptsMsg = earned > 0 ? ` Anda mendapat +${earned} poin.` : '';
        notify(db, order.buyer_id, 'gift', `Transaksi “${product.title}” selesai!${ptsMsg}`, '#/pesanan');
        notify(db, order.seller_id, 'package-check', `Transaksi COD “${product.title}” telah selesai.`, '#/seller/cod');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      const buyer = db.prepare('SELECT points FROM users WHERE id = ?').get(order.buyer_id);
      return res.json({ id: order.id, status: 'Selesai', productStatus: 'Terjual', earnedPoints: earned, buyerPoints: buyer.points });
    }

    res.status(400).json({ error: 'Status tujuan tidak dikenal.' });
  });

  router.patch('/:id/reschedule', requireAuth, (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Pesanan COD tidak ditemukan.' });

    const isOrderSeller = order.seller_id === req.user.id;
    const isOrderBuyer = order.buyer_id === req.user.id;
    if (!isOrderSeller && !isOrderBuyer) {
      return res.status(403).json({ error: 'Anda tidak terlibat dalam pesanan COD ini.' });
    }
    if (!['Menunggu konfirmasi', 'Dijadwalkan'].includes(order.status)) {
      return res.status(400).json({ error: 'Jadwal tidak dapat diubah untuk pesanan ini.' });
    }

    const { mp, date, hour, note } = req.body || {};
    const cleanMp = String(mp || '').trim();
    const cleanDate = String(date || '').trim();
    const cleanHour = String(hour || '').trim();
    const cleanNote = String(note || '').trim();

    if (!VALID_MEETING_POINTS.has(cleanMp)) {
      return res.status(400).json({ error: 'Meeting point tidak valid.' });
    }
    if (!cleanDate || cleanDate.length > 40 || !cleanHour || cleanHour.length > 10) {
      return res.status(400).json({ error: 'Pilih tanggal dan jam baru yang valid.' });
    }
    if (cleanNote.length > 500) {
      return res.status(400).json({ error: 'Catatan maksimal 500 karakter.' });
    }

    const scheduledTime = `${cleanDate} · ${cleanHour}`;
    const nowIso = new Date().toISOString();
    const product = db.prepare('SELECT title FROM products WHERE id = ?').get(order.product_id);

    if (isOrderSeller) {
      const nextSellerNote = cleanNote || order.seller_note || '';
      db.prepare(`
        UPDATE orders SET mp = ?, scheduled_time = ?, seller_note = ?, reschedule_status = 'pending_buyer', updated_at = ?
        WHERE id = ?
      `).run(cleanMp, scheduledTime, nextSellerNote, nowIso, order.id);

      notify(
        db,
        order.buyer_id,
        'calendar-clock',
        `Penjual mengusulkan jadwal baru untuk “${product.title}”: ${cleanMp} (${scheduledTime}). Silakan setujui atau ajukan waktu lain.`,
        '#/pesanan'
      );

      return res.json({
        id: order.id,
        mp: cleanMp,
        time: scheduledTime,
        note: order.note || '',
        sellerNote: nextSellerNote,
        rescheduleStatus: 'pending_buyer',
      });
    }

    const nextBuyerNote = cleanNote || order.note || '';
    db.prepare(`
      UPDATE orders SET mp = ?, scheduled_time = ?, note = ?, reschedule_status = 'pending_seller', updated_at = ?
      WHERE id = ?
    `).run(cleanMp, scheduledTime, nextBuyerNote, nowIso, order.id);

    notify(
      db,
      order.seller_id,
      'calendar-clock',
      `Pembeli mengusulkan jadwal baru untuk “${product.title}”: ${cleanMp} (${scheduledTime}).`,
      '#/seller/cod'
    );

    return res.json({
      id: order.id,
      mp: cleanMp,
      time: scheduledTime,
      note: nextBuyerNote,
      sellerNote: order.seller_note || '',
      rescheduleStatus: 'pending_seller',
    });
  });

  router.post('/:id/confirm-schedule', requireAuth, (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Pesanan COD tidak ditemukan.' });
    if (!['Menunggu konfirmasi', 'Dijadwalkan'].includes(order.status)) {
      return res.status(400).json({ error: 'Pesanan ini sudah tidak aktif.' });
    }

    const product = db.prepare('SELECT title FROM products WHERE id = ?').get(order.product_id);
    const nowIso = new Date().toISOString();

    if (order.reschedule_status === 'pending_buyer' && order.buyer_id === req.user.id) {
      db.prepare(`UPDATE orders SET reschedule_status = 'accepted', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
      notify(db, order.seller_id, 'check-circle-2', `Pembeli menyetujui jadwal baru COD “${product.title}” (${order.scheduled_time}).`, '#/seller/cod');
      return res.json({ id: order.id, rescheduleStatus: 'accepted' });
    }

    if (order.reschedule_status === 'pending_seller' && order.seller_id === req.user.id) {
      db.prepare(`UPDATE orders SET reschedule_status = 'accepted', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
      notify(db, order.buyer_id, 'check-circle-2', `Penjual menyetujui jadwal baru COD “${product.title}” (${order.scheduled_time}).`, '#/pesanan');
      return res.json({ id: order.id, rescheduleStatus: 'accepted' });
    }

    return res.status(400).json({ error: 'Tidak ada usulan perubahan jadwal yang menunggu persetujuan Anda.' });
  });

  router.post('/:id/review', requireAuth, (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (order.buyer_id !== req.user.id) {
      return res.status(403).json({ error: 'Hanya pembeli pada transaksi ini yang dapat memberi ulasan.' });
    }
    if (order.status !== 'Selesai') {
      return res.status(400).json({ error: 'Ulasan hanya bisa dikirim setelah transaksi selesai.' });
    }
    if (order.reviewed) {
      return res.status(409).json({ error: 'Anda sudah memberi ulasan untuk transaksi ini.' });
    }

    const rating = Number(req.body?.rating);
    const text = String(req.body?.text || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Pilih rating antara 1 hingga 5 bintang.' });
    }
    if (text.length < 3 || text.length > 1000) {
      return res.status(400).json({ error: 'Tulis ulasan antara 3 hingga 1000 karakter.' });
    }

    const product = db.prepare('SELECT title FROM products WHERE id = ?').get(order.product_id);
    const reviewId = 'rev_' + crypto.randomUUID().slice(0, 8);
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO reviews (id, order_id, product_id, seller_id, buyer_id, reviewer_name, rating, text, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(reviewId, order.id, order.product_id, order.seller_id, req.user.id, req.user.name, rating, text, nowIso);

      db.prepare('UPDATE orders SET reviewed = 1, updated_at = ? WHERE id = ?').run(nowIso, order.id);
      db.prepare('UPDATE users SET points = points + 5 WHERE id = ?').run(req.user.id);
      db.prepare(`
        INSERT INTO points_history (user_id, title, delta, created_at)
        VALUES (?, ?, 5, ?)
      `).run(req.user.id, `Ulasan transaksi: ${product?.title || 'Barang'}`, nowIso);

      notify(db, order.seller_id, 'star', `${req.user.name} memberi ulasan bintang ${rating} untuk “${product?.title || 'transaksi'}”.`, '#/seller/ulasan');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updatedUser = db.prepare('SELECT points FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({ id: reviewId, rating, text, points: updatedUser.points });
  });

  return router;
}

module.exports = { createOrdersRouter };
