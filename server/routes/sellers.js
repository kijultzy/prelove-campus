const express = require('express');
const { formatSellerSummary, getProductPhotos, hydrateProducts } = require('../services/catalog');
const { getSellerInsights } = require('../services/ai');

function getReviewsAndDistribution(db, sellerId) {
  const rows = db.prepare(`
    SELECT r.id, r.reviewer_name AS "from", r.rating, r.text, r.created_at, p.title AS product_title
    FROM reviews r
    LEFT JOIN products p ON p.id = r.product_id
    WHERE r.seller_id = ?
    ORDER BY r.created_at DESC
  `).all(sellerId);

  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of rows) {
    if (counts[r.rating] !== undefined) counts[r.rating] += 1;
  }

  const list = rows.map((r) => ({
    id: r.id,
    from: r.from,
    rating: r.rating,
    text: r.text,
    productTitle: r.product_title || null,
    date: new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
  }));

  const distribution = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: counts[stars] }));
  return { reviews: list, distribution };
}

function createSellersRouter(db, { requireAuth, optionalAuth }) {
  const router = express.Router();

  router.get('/sellers/:id', optionalAuth, (req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!u) return res.status(404).json({ error: 'Toko penjual tidak ditemukan.' });

    const sellerInfo = formatSellerSummary(db, u, Boolean(req.user));
    const prodRows = db.prepare('SELECT * FROM products WHERE seller_id = ? AND is_deleted = 0 ORDER BY created_at DESC').all(u.id);
    const items = hydrateProducts(db, prodRows, Boolean(req.user));
    const { reviews, distribution } = getReviewsAndDistribution(db, u.id);

    res.json({ seller: sellerInfo, items, reviews, distribution });
  });

  router.get('/seller/dashboard', requireAuth, (req, res) => {
    const sellerInfo = formatSellerSummary(db, req.user, true);
    const prodRows = db.prepare('SELECT * FROM products WHERE seller_id = ? AND is_deleted = 0 ORDER BY created_at DESC').all(req.user.id);
    const listings = hydrateProducts(db, prodRows, true);

    const pendingRows = db.prepare(`
      SELECT o.*, p.title AS product_title, p.price AS product_price, p.cat AS product_cat,
             u.name AS buyer_name, u.wa AS buyer_wa
      FROM orders o
      JOIN products p ON p.id = o.product_id
      JOIN users u ON u.id = o.buyer_id
      WHERE o.seller_id = ? AND o.status = 'Menunggu konfirmasi'
      ORDER BY o.created_at DESC
    `).all(req.user.id);

    const pendingCod = pendingRows.map((o) => {
      const photos = getProductPhotos(db, o.product_id);
      const unitPrice = o.agreed_price ?? o.product_price;
      const discountAmount = o.discount_amount || 0;
      return {
        id: o.id,
        product: o.product_id,
        productTitle: o.product_title,
        productPrice: unitPrice,
        discountAmount,
        finalPrice: Math.max(0, unitPrice - discountAmount),
        productCat: o.product_cat,
        productPhoto: photos[0] || null,
        buyer: o.buyer_name,
        buyerWa: o.buyer_wa || '',
        mp: o.mp,
        time: o.scheduled_time,
        note: o.note || '',
        sellerNote: o.seller_note || '',
        rescheduleStatus: o.reschedule_status || null,
        status: o.status,
      };
    });

    const totalViews = listings.reduce((sum, p) => sum + (p.views || 0), 0);
    const { reviews, distribution } = getReviewsAndDistribution(db, req.user.id);
    const insights = getSellerInsights(db, req.user.id, sellerInfo.rating);

    res.json({
      seller: sellerInfo,
      stats: {
        activeListings: sellerInfo.activeListings,
        totalListings: listings.length,
        totalViews,
        pendingCodCount: pendingCod.length,
        rating: sellerInfo.rating,
        reviewCount: sellerInfo.reviews,
      },
      listings,
      pendingCod,
      reviews,
      distribution,
      insights,
    });
  });

  router.get('/seller/listings', requireAuth, (req, res) => {
    const prodRows = db.prepare('SELECT * FROM products WHERE seller_id = ? AND is_deleted = 0 ORDER BY created_at DESC').all(req.user.id);
    const listings = hydrateProducts(db, prodRows, true);
    res.json({ listings });
  });

  router.get('/seller/payments', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT lp.id, lp.product_id AS productId, p.title AS productTitle,
             lp.amount, lp.rate, lp.method, lp.payment_ref AS paymentRef, lp.note, lp.status, lp.created_at AS createdAt
      FROM listing_payments lp
      LEFT JOIN products p ON p.id = lp.product_id
      WHERE lp.seller_id = ?
      ORDER BY lp.created_at DESC
    `).all(req.user.id).map((r) => ({
      ...r,
      dateLabel: new Date(r.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    }));
    res.json({ payments: rows });
  });

  return router;
}

module.exports = { createSellersRouter };
