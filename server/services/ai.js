function listingFee(price) {
  const num = Number(price) || 0;
  const rate = num < 100000 ? 0.05 : num <= 500000 ? 0.06 : 0.07;
  return { rate, fee: Math.round(num * rate) };
}

function estimateFairPrice(db, { cat, cond, newPrice, months }) {
  const np = Number(newPrice) || 0;
  const m = Math.max(0, Number(months) || 6);
  const condFactor = { 'Seperti Baru': 0.62, 'Baik': 0.50, 'Cukup Baik': 0.36 }[cond] ?? 0.45;
  const agePenalty = Math.min(0.14, Math.max(0, (m - 6) * 0.006));

  // Query real comparable listings in DB for this category
  const comparables = db.prepare(`
    SELECT price, new_price, cond FROM products
    WHERE cat = ? AND new_price IS NOT NULL AND new_price > 0 AND is_deleted = 0
  `).all(cat);

  const sameCond = comparables.filter((r) => r.cond === cond);
  const pool = sameCond.length >= 2 ? sameCond : comparables;

  let effectiveRatio = Math.max(0.22, condFactor - agePenalty);
  if (pool.length > 0) {
    const avgRatio = pool.reduce((sum, r) => sum + (r.price / r.new_price), 0) / pool.length;
    effectiveRatio = effectiveRatio * 0.6 + avgRatio * 0.4;
  }

  const baseNewPrice = np > 0
    ? np
    : (pool.length > 0
        ? pool.reduce((sum, r) => sum + r.new_price, 0) / pool.length
        : 100000);

  const round5k = (n) => Math.max(5000, Math.round(n / 5000) * 5000);
  const mid = round5k(baseNewPrice * effectiveRatio);
  const min = round5k(mid * 0.88);
  const max = Math.max(min + 5000, round5k(mid * 1.12));

  return {
    min,
    max,
    mid,
    cond,
    samples: comparables.length,
    source: comparables.length > 0 ? 'market-db' : 'depreciation-model',
  };
}

function getSellerInsights(db, sellerId, sellerRating) {
  const insights = [];
  const listings = db.prepare(`
    SELECT p.id, p.title, p.views, p.price, p.ai_min, p.ai_max,
      (SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status IN ('Menunggu konfirmasi', 'Dijadwalkan')) AS active_cod
    FROM products p
    WHERE p.seller_id = ? AND p.status = 'Tersedia' AND p.is_deleted = 0
    ORDER BY p.views DESC
  `).all(sellerId);

  const highViewNoCod = listings.find((l) => l.views >= 20 && l.active_cod === 0);
  if (highViewNoCod) {
    insights.push({
      type: 'listing',
      text: `“${highViewNoCod.title}” sudah dilihat ${highViewNoCod.views} kali namun belum ada pengajuan COD. Tambahkan foto detail atau pastikan harga dalam kisaran wajar.`,
    });
  } else if (listings.length === 0) {
    insights.push({
      type: 'empty',
      text: 'Belum ada listing aktif. Unggah barang dengan foto asli dan cek kisaran harga AI Partner agar cepat dilirik mahasiswa lain.',
    });
  } else {
    insights.push({
      type: 'active',
      text: `Anda memiliki ${listings.length} listing aktif. Pastikan foto menampilkan sisi depan, belakang, dan minus dengan jelas.`,
    });
  }

  const topCat = db.prepare(`
    SELECT p.cat, COUNT(*) AS total
    FROM orders o JOIN products p ON p.id = o.product_id
    GROUP BY p.cat ORDER BY total DESC LIMIT 1
  `).get();
  if (topCat) {
    const catNames = {
      kost: 'perlengkapan kost',
      kuliah: 'perlengkapan kuliah',
      elektronik: 'elektronik',
      fashion: 'fashion',
      buku: 'buku & modul',
      hobi: 'hobi & lainnya',
    };
    insights.push({
      type: 'trend',
      text: `Kategori paling diminati di kampus saat ini adalah ${catNames[topCat.cat] || topCat.cat} (${topCat.total} transaksi COD tercatat).`,
    });
  }

  if (sellerRating >= 4.7) {
    insights.push({
      type: 'badge',
      text: `Rating Anda ${sellerRating.toFixed(1)} ≥ 4.7 — akun Anda memenuhi syarat sebagai Penjual Terpercaya.`,
    });
  }

  return insights;
}

module.exports = { listingFee, estimateFairPrice, getSellerInsights };
