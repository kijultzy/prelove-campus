const express = require('express');
const { estimateFairPrice } = require('../services/ai');
const { VALID_CATEGORIES, VALID_CONDITIONS } = require('../services/validators');

function createAiRouter(db) {
  const router = express.Router();

  router.post('/estimate', (req, res) => {
    const { cat, cond, newPrice, months } = req.body || {};
    const cleanCat = String(cat || '').trim();
    const cleanCond = String(cond || '').trim();
    const cleanNewPrice = Number(newPrice);
    const cleanMonths = months !== undefined && months !== '' ? Number(months) : 6;

    if (!VALID_CATEGORIES.has(cleanCat)) {
      return res.status(400).json({ error: 'Kategori barang tidak valid.' });
    }
    if (!VALID_CONDITIONS.has(cleanCond)) {
      return res.status(400).json({ error: 'Kondisi barang tidak valid.' });
    }
    if (!Number.isFinite(cleanNewPrice) || cleanNewPrice < 1000 || cleanNewPrice > 100_000_000) {
      return res.status(400).json({ error: 'Harga beli baru harus antara Rp1.000 dan Rp100.000.000.' });
    }
    if (!Number.isFinite(cleanMonths) || cleanMonths < 0 || cleanMonths > 240) {
      return res.status(400).json({ error: 'Lama pemakaian harus antara 0 hingga 240 bulan.' });
    }

    const result = estimateFairPrice(db, {
      cat: cleanCat,
      cond: cleanCond,
      newPrice: cleanNewPrice,
      months: cleanMonths,
    });
    res.json(result);
  });

  return router;
}

module.exports = { createAiRouter };
