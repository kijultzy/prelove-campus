function notify(db, userId, icon, message, link = '') {
  db.prepare(`
    INSERT INTO notifications (user_id, icon, message, link, is_read, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(userId, icon, message, link, new Date().toISOString());
}

module.exports = { notify };
