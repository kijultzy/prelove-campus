const crypto = require('node:crypto');
const express = require('express');
const { uploadTicketProof } = require('../middleware/upload');
const { notify } = require('../services/notifications');

function createTicketsRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT id, ticket_no AS ticketNo, type, ref_title AS refTitle, desc, proof_url AS proofUrl, status, created_at
      FROM tickets WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id).map((t) => ({
      ...t,
      date: new Date(t.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    }));
    res.json({ tickets: rows });
  });

  router.post('/', requireAuth, uploadTicketProof.single('proof'), (req, res) => {
    const type = String(req.body?.type || 'Lainnya').trim();
    const refTitle = String(req.body?.ref || '').trim();
    const desc = String(req.body?.desc || '').trim();
    if (desc.length < 10) {
      return res.status(400).json({ error: 'Ceritakan kronologi minimal 10 karakter.' });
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
  });

  return router;
}

module.exports = { createTicketsRouter };
