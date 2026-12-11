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

function batchFetchPhotos(db, productIds) {
  const map = new Map();
  if (!productIds.length) return map;
  const placeholders = productIds.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT product_id, url FROM product_photos
    WHERE product_id IN (${placeholders})
    ORDER BY sort_order ASC, id ASC
  `).all(...productIds);
  for (const r of rows) {
    if (!map.has(r.product_id)) map.set(r.product_id, []);
    map.get(r.product_id).push(r.url);
  }
  return map;
}

function batchFetchSellers(db, sellerIds, includeWa = false) {
  const map = new Map();
  if (!sellerIds.length) return map;
  const placeholders = sellerIds.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT u.*,
      COALESCE(rev.cnt, 0) AS rev_cnt,
      COALESCE(rev.avg_rating, 0) AS avg_rating,
      COALESCE(prod.sold_cnt, 0) AS sold_cnt,
      COALESCE(prod.active_cnt, 0) AS active_cnt
    FROM users u
    LEFT JOIN (
      SELECT seller_id, COUNT(*) AS cnt, AVG(rating) AS avg_rating
      FROM reviews
      WHERE seller_id IN (${placeholders})
      GROUP BY seller_id
    ) rev ON rev.seller_id = u.id
    LEFT JOIN (
      SELECT seller_id,
        SUM(CASE WHEN status = 'Terjual' THEN 1 ELSE 0 END) AS sold_cnt,
        SUM(CASE WHEN status = 'Tersedia' AND is_deleted = 0 THEN 1 ELSE 0 END) AS active_cnt
      FROM products
      WHERE seller_id IN (${placeholders})
      GROUP BY seller_id
    ) prod ON prod.seller_id = u.id
    WHERE u.id IN (${placeholders})
  `).all(...sellerIds, ...sellerIds, ...sellerIds);

  for (const u of rows) {
    const rating = u.rev_cnt > 0 ? Math.round(u.avg_rating * 10) / 10 : 0;
    const summary = {
      id: u.id,
      name: u.name,
      prodi: u.prodi || 'Mahasiswa Telkom University',
      angkatan: u.angkatan || 2026,
      joined: u.joined_label || 'Baru',
      response: u.response_time || '± 15 menit',
      rating,
      reviews: u.rev_cnt,
      sold: u.sold_cnt,
      activeListings: u.active_cnt,
    };
    if (includeWa) summary.wa = u.wa || '';
    map.set(u.id, summary);
  }
  return map;
}

function hydrateProducts(db, rows, includeWa = false) {
  if (!rows.length) return [];
  const productIds = rows.map((r) => r.id);
  const sellerIds = [...new Set(rows.map((r) => r.seller_id))];

  const photoMap = batchFetchPhotos(db, productIds);
  const sellerMap = batchFetchSellers(db, sellerIds, includeWa);

  return rows.map((p) => {
    const photos = photoMap.get(p.id) || [];
    return {
      id: p.id,
      seller: p.seller_id,
      sellerInfo: sellerMap.get(p.seller_id) || null,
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
