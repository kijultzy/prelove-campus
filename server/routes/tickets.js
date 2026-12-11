const crypto = require('node:crypto');
const express = require('express');
const { verifyUploadedImages, cleanupReqFiles } = require('../middleware/upload');
const { notify } = require('../services/notifications');
const { VALID_TICKET_TYPES } = require('../services/validators');

function createTicketsRouter(db, { requireAuth, uploadTicketProof }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT id, ticket_no AS ticketNo, type, ref_title AS refTitle, desc, proof_url AS proofUrl, status,
             admin_reply AS adminReply, resolved_at AS resolvedAt, created_at
      FROM tickets WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id).map((t) => ({
      ...t,
      adminReply: t.adminReply || '',
      date: new Date(t.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    }));
    res.json({ tickets: rows });
  });

  router.post('/', requireAuth, uploadTicketProof.single('proof'), verifyUploadedImages, (req, res, next) => {
    try {
      const type = String(req.body?.type || 'Lainnya').trim();
      const refTitle = String(req.body?.ref || '').trim();
      const desc = String(req.body?.desc || '').trim();

      if (!VALID_TICKET_TYPES.has(type)) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Jenis pengaduan tidak valid.' });
      }
      if (refTitle.length > 150) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Referensi barang maksimal 150 karakter.' });
      }
      if (desc.length < 10 || desc.length > 2000) {
        cleanupReqFiles(req);
        return res.status(400).json({ error: 'Ceritakan kronologi antara 10 hingga 2000 karakter.' });
      }

      const id = 't_' + crypto.randomUUID().slice(0, 8);
      const ticketNo = String(crypto.randomInt(10000, 100000));
      const proofUrl = req.file ? `uploads/tickets/${req.file.filename}` : null;
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO tickets (id, ticket_no, user_id, type, ref_title, desc, proof_url, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Diproses', ?)
      `).run(id, ticketNo, req.user.id, type, refTitle, desc, proofUrl, nowIso);

      notify(db, req.user.id, 'life-buoy', `Tiket pengaduan #${ticketNo} (${type}) diterima dan sedang diproses admin.`, '#/pengaduan');

      res.status(201).json({
        ticket: {
          id,
          ticketNo,
          type,
          refTitle,
          desc,
          proofUrl,
          status: 'Diproses',
          date: new Date(nowIso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
        },
      });
    } catch (err) {
      cleanupReqFiles(req);
      next(err);
    }
  });

  return router;
}

module.exports = { createTicketsRouter };
