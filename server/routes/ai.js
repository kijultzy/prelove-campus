const express = require('express');
const { estimateFairPrice } = require('../services/ai');

function createAiRouter(db) {
  const router = express.Router();

  router.post('/estimate', (req, res) => {
    const { cat, cond, newPrice, months } = req.body || {};
    if (!cat || !cond || !Number(newPrice)) {
      return res.status(400).json({ error: 'Isi kategori, kondisi, dan harga beli baru terlebih dahulu.' });
    }
    const result = estimateFairPrice(db, {
      cat: String(cat),
      cond: String(cond),
      newPrice: Number(newPrice),
      months: Number(months) || 6,
    });
    res.json(result);
  });

  return router;
}

module.exports = { createAiRouter };
