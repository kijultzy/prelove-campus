const express = require('express');
const { notify } = require('../services/notifications');

function createAdminRouter(db, { requireAuth, requireAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireAdmin);

  router.get('/overview', (_req, res) => {
    const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_admin = 0').get().cnt;
    const activeProducts = db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE is_deleted = 0 AND status != 'Terjual'").get().cnt;
    const activeOrders = db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('Menunggu konfirmasi', 'Dijadwalkan')").get().cnt;
    const completedOrders = db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'Selesai'").get().cnt;
    const openReports = db.prepare("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'Ditinjau'").get().cnt;
    const openTickets = db.prepare("SELECT COUNT(*) AS cnt FROM tickets WHERE status = 'Diproses'").get().cnt;

    const reports = db.prepare(`
      SELECT r.id, r.product_id AS productId, r.reason, r.detail, r.status, r.admin_note AS adminNote,
             r.created_at AS createdAt, r.resolved_at AS resolvedAt,
             p.title AS productTitle, p.price AS productPrice, p.status AS productStatus, p.is_deleted AS productDeleted,
             seller.id AS sellerId, seller.name AS sellerName, seller.email AS sellerEmail,
             reporter.name AS reporterName, reporter.email AS reporterEmail
      FROM reports r
      JOIN products p ON p.id = r.product_id
      JOIN users seller ON seller.id = p.seller_id
      JOIN users reporter ON reporter.id = r.reporter_id
      ORDER BY CASE WHEN r.status = 'Ditinjau' THEN 0 ELSE 1 END, r.created_at DESC
    `).all().map((r) => ({
      ...r,
      productDeleted: Boolean(r.productDeleted),
      adminNote: r.adminNote || '',
      dateLabel: new Date(r.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    }));

    const tickets = db.prepare(`
      SELECT t.id, t.ticket_no AS ticketNo, t.user_id AS userId, t.type, t.ref_title AS refTitle,
             t.desc, t.proof_url AS proofUrl, t.status, t.admin_reply AS adminReply,
             t.created_at AS createdAt, t.resolved_at AS resolvedAt,
             u.name AS userName, u.email AS userEmail
      FROM tickets t
      JOIN users u ON u.id = t.user_id
      ORDER BY CASE WHEN t.status = 'Diproses' THEN 0 ELSE 1 END, t.created_at DESC
    `).all().map((t) => ({
      ...t,
      adminReply: t.adminReply || '',
      dateLabel: new Date(t.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    }));

    res.json({
      stats: {
        totalUsers,
        activeProducts,
        activeOrders,
        completedOrders,
        openReports,
        openTickets,
      },
      reports,
      tickets,
    });
  });

  router.patch('/reports/:id', (req, res) => {
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
    if (!report) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });

    const action = String(req.body?.action || '').trim();
    const adminNote = String(req.body?.adminNote || '').trim();
    if (!['takedown', 'dismiss'].includes(action)) {
      return res.status(400).json({ error: 'Aksi moderasi tidak valid.' });
    }
    if (adminNote.length > 500) {
      return res.status(400).json({ error: 'Catatan admin maksimal 500 karakter.' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(report.product_id);
    const nowIso = new Date().toISOString();

    if (action === 'takedown') {
      const openReports = db.prepare(`
        SELECT id, reporter_id FROM reports WHERE product_id = ? AND status = 'Ditinjau'
      `).all(report.product_id);
      const openOrders = db.prepare(`
        SELECT id, buyer_id, status, voucher_code FROM orders
        WHERE product_id = ? AND status IN ('Menunggu konfirmasi', 'Dijadwalkan')
      `).all(report.product_id);

      db.exec('BEGIN');
      try {
        db.prepare(`
          UPDATE reports SET status = 'Ditindak', admin_note = ?, resolved_at = ?
          WHERE product_id = ? AND status = 'Ditinjau'
        `).run(adminNote || 'Iklan diturunkan oleh moderator.', nowIso, report.product_id);

        if (product) {
          db.prepare('UPDATE products SET is_deleted = 1, updated_at = ? WHERE id = ?').run(nowIso, product.id);
        }

        for (const o of openOrders) {
          const nextOrdStatus = o.status === 'Menunggu konfirmasi' ? 'Ditolak' : 'Dibatalkan';
          db.prepare(`
            UPDATE orders SET status = ?, cancel_reason = 'Iklan diturunkan oleh moderator admin', handover_code = NULL, updated_at = ?
            WHERE id = ?
          `).run(nextOrdStatus, nowIso, o.id);
          if (o.voucher_code) {
            db.prepare("UPDATE vouchers SET status = 'Aktif' WHERE code = ?").run(o.voucher_code);
          }
          notify(db, o.buyer_id, 'shield-alert', `Pesanan COD untuk “${product?.title || 'barang'}” dibatalkan karena iklan diturunkan admin.`, '#/pesanan');
        }

        if (product) {
          const noteSuffix = adminNote ? ` Catatan: ${adminNote}` : '';
          notify(db, product.seller_id, 'shield-alert', `Iklan “${product.title}” diturunkan oleh admin karena melanggar ketentuan.${noteSuffix}`, '#/seller/listing');
        }

        const notifiedReporters = new Set();
        for (const r of openReports) {
          if (!notifiedReporters.has(r.reporter_id)) {
            notifiedReporters.add(r.reporter_id);
            notify(db, r.reporter_id, 'shield-check', `Laporan Anda untuk “${product?.title || 'iklan'}” telah ditindaklanjuti oleh admin.`, '');
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      return res.json({ id: report.id, status: 'Ditindak', productDeleted: true });
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE reports SET status = 'Ditolak', admin_note = ?, resolved_at = ?
        WHERE id = ?
      `).run(adminNote || 'Iklan dinyatakan aman sesuai ketentuan.', nowIso, report.id);

      notify(db, report.reporter_id, 'info', `Laporan Anda untuk “${product?.title || 'iklan'}” telah ditinjau: iklan dinyatakan aman.`, '');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return res.json({ id: report.id, status: 'Ditolak' });
  });

  router.patch('/tickets/:id', (req, res) => {
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Tiket pengaduan tidak ditemukan.' });

    const status = String(req.body?.status || '').trim();
    const adminReply = String(req.body?.adminReply || '').trim();
    if (!['Diproses', 'Selesai', 'Ditolak'].includes(status)) {
      return res.status(400).json({ error: 'Status tiket tidak valid.' });
    }
    if (adminReply.length < 5 || adminReply.length > 1500) {
      return res.status(400).json({ error: 'Tanggapan admin wajib diisi (5–1500 karakter).' });
    }

    const nowIso = new Date().toISOString();
    const resolvedAt = status === 'Diproses' ? null : nowIso;

    db.prepare(`
      UPDATE tickets SET status = ?, admin_reply = ?, resolved_at = ?
      WHERE id = ?
    `).run(status, adminReply, resolvedAt, ticket.id);

    notify(db, ticket.user_id, 'life-buoy', `Admin menanggapi tiket #${ticket.ticket_no} (${status}): ${adminReply.slice(0, 80)}`, '#/pengaduan');

    res.json({ id: ticket.id, status, adminReply, resolvedAt });
  });

  return router;
}

module.exports = { createAdminRouter };
