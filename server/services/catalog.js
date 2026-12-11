function getSellerStats(db, sellerId) {
  const rev = db.prepare(`
    SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
    FROM reviews WHERE seller_id = ?
  `).get(sellerId);

  const soldRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ? AND status = 'Terjual'
  `).get(sellerId);

  const activeRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ? AND status = 'Tersedia' AND is_deleted = 0
  `).get(sellerId);

  const rating = rev.cnt > 0 ? Math.round(rev.avg_rating * 10) / 10 : 0;
  return {
    rating,
    reviews: rev.cnt,
    sold: soldRow.cnt,
    activeListings: activeRow.cnt,
  };
}

function formatSellerSummary(db, userRow, includeWa = false) {
  if (!userRow) return null;
  const stats = getSellerStats(db, userRow.id);
  const out = {
    id: userRow.id,
    name: userRow.name,
    prodi: userRow.prodi || 'Mahasiswa Telkom University',
    angkatan: userRow.angkatan || 2026,
    joined: userRow.joined_label || 'Baru',
    response: userRow.response_time || '± 15 menit',
    rating: stats.rating,
    reviews: stats.reviews,
    sold: stats.sold,
    activeListings: stats.activeListings,
  };
  if (includeWa) out.wa = userRow.wa || '';
  return out;
}

function getProductPhotos(db, productId) {
  return db.prepare(`
    SELECT url FROM product_photos WHERE product_id = ? ORDER BY sort_order ASC, id ASC
  `).all(productId).map((r) => r.url);
}

function hydrateProducts(db, rows, includeWa = false) {
  const sellerCache = new Map();
  return rows.map((p) => {
    if (!sellerCache.has(p.seller_id)) {
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(p.seller_id);
      sellerCache.set(p.seller_id, formatSellerSummary(db, u, includeWa));
    }
    const photos = getProductPhotos(db, p.id);
    return {
      id: p.id,
      seller: p.seller_id,
      sellerInfo: sellerCache.get(p.seller_id),
      title: p.title,
      cat: p.cat,
      price: p.price,
      newPrice: p.new_price,
      aiMin: p.ai_min,
      aiMax: p.ai_max,
      cond: p.cond,
      defects: p.defects,
      size: p.size || '-',
      usage: p.usage || '-',
      months: p.months || 6,
      reason: p.reason || '-',
      mp: p.mp,
      status: p.status,
      ad: Boolean(p.is_ad),
      icon: p.icon || 'package',
      views: p.views || 0,
      photo: photos[0] || null,
      photos,
      posted: formatRelativeTime(p.created_at),
      createdAt: p.created_at,
    };
  });
}

function formatRelativeTime(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} hari lalu`;
  const weeks = Math.floor(days / 7);
  return `${weeks} minggu lalu`;
}

module.exports = {
  getSellerStats,
  formatSellerSummary,
  getProductPhotos,
  hydrateProducts,
  formatRelativeTime,
};
