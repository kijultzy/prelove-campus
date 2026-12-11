const express = require('express');
const { formatRelativeTime } = require('../services/catalog');

function createNotificationsRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT id, icon, message, link, is_read AS isRead, created_at
      FROM notifications WHERE user_id = ?
      ORDER BY id DESC LIMIT 30
    `).all(req.user.id);

    const unreadCount = rows.filter((r) => !r.isRead).length;
    res.json({
      unreadCount,
      notifications: rows.map((r) => ({
        ...r,
        isRead: Boolean(r.isRead),
        timeLabel: formatRelativeTime(r.created_at),
      })),
    });
  });

  router.patch('/read', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createNotificationsRouter };
