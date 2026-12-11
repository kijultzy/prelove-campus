const express = require('express');
const { hydrateProducts } = require('../services/catalog');

function createWishlistRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT p.* FROM wishlists w
      JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND p.is_deleted = 0
      ORDER BY w.created_at DESC
    `).all(req.user.id);
    const items = hydrateProducts(db, rows, true);
    res.json({ items, ids: items.map((i) => i.id) });
  });

  router.post('/:productId', requireAuth, (req, res) => {
    const product = db.prepare('SELECT id FROM products WHERE id = ? AND is_deleted = 0').get(req.params.productId);
    if (!product) return res.status(404).json({ error: 'Barang tidak ditemukan.' });

    db.prepare(`
      INSERT OR IGNORE INTO wishlists (user_id, product_id, created_at) VALUES (?, ?, ?)
    `).run(req.user.id, product.id, new Date().toISOString());

    const ids = db.prepare('SELECT product_id FROM wishlists WHERE user_id = ?').all(req.user.id).map((r) => r.product_id);
    res.json({ wished: true, ids });
  });

  router.delete('/:productId', requireAuth, (req, res) => {
    db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(req.user.id, req.params.productId);
    const ids = db.prepare('SELECT product_id FROM wishlists WHERE user_id = ?').all(req.user.id).map((r) => r.product_id);
    res.json({ wished: false, ids });
  });

  return router;
}

module.exports = { createWishlistRouter };
