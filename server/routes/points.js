const crypto = require('node:crypto');
const express = require('express');

const VOUCHER_TIERS = {
  50: 5000,
  100: 12000,
  200: 25000,
};

function createPointsRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE vouchers SET status = 'Kedaluwarsa'
      WHERE user_id = ? AND status = 'Aktif' AND expires_at < ?
    `).run(req.user.id, nowIso);

    const user = db.prepare('SELECT points FROM users WHERE id = ?').get(req.user.id);
    const history = db.prepare(`
      SELECT id, title, delta, created_at
      FROM points_history WHERE user_id = ?
      ORDER BY id DESC
    `).all(req.user.id).map((h) => ({
      id: h.id,
      title: h.title,
      delta: h.delta,
      date: new Date(h.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    }));

    const vouchers = db.prepare(`
      SELECT id, code, discount_value AS value, points_cost AS cost, status, expires_at, created_at
      FROM vouchers WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id).map((v) => ({
      ...v,
      expiresLabel: new Date(v.expires_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    }));

    res.json({ balance: user.points, history, vouchers });
  });

  router.post('/redeem', requireAuth, (req, res) => {
    const cost = Number(req.body?.cost);
    const value = VOUCHER_TIERS[cost];
    if (!value) {
      return res.status(400).json({ error: 'Pilihan penukaran poin tidak valid.' });
    }

    const user = db.prepare('SELECT points FROM users WHERE id = ?').get(req.user.id);
    if (user.points < cost) {
      return res.status(400).json({ error: 'Poin Anda belum mencukupi untuk menukar voucher ini.' });
    }

    const code = 'PC' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const id = 'v_' + crypto.randomUUID().slice(0, 8);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET points = points - ? WHERE id = ?').run(cost, req.user.id);
      db.prepare(`
        INSERT INTO vouchers (id, user_id, code, discount_value, points_cost, status, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'Aktif', ?, ?)
      `).run(id, req.user.id, code, value, cost, expiresAt, now.toISOString());

      db.prepare(`
        INSERT INTO points_history (user_id, title, delta, created_at)
        VALUES (?, ?, ?, ?)
      `).run(req.user.id, `Tukar voucher diskon Rp${value.toLocaleString('id-ID')}`, -cost, now.toISOString());

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db.prepare('SELECT points FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({
      voucher: { id, code, value, cost, status: 'Aktif', expiresAt },
      balance: updated.points,
    });
  });

  return router;
}

module.exports = { createPointsRouter };
