require('dotenv').config();
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { initDb, ROOT_DIR } = require('./db');
const { seedIfEmpty } = require('./seed');
const { createAuthMiddleware } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/auth');
const { createAiRouter } = require('./routes/ai');
const { createProductsRouter } = require('./routes/products');
const { createSellersRouter } = require('./routes/sellers');
const { createOrdersRouter } = require('./routes/orders');
const { createWishlistRouter } = require('./routes/wishlist');
const { createPointsRouter } = require('./routes/points');
const { createTicketsRouter } = require('./routes/tickets');
const { createNotificationsRouter } = require('./routes/notifications');

function createApp(options = {}) {
  const db = initDb(options.dbPath);
  if (options.seed !== false) {
    seedIfEmpty(db);
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const authMw = createAuthMiddleware(db);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'prelove-campus' });
  });

  app.use('/api/auth', createAuthRouter(db, authMw));
  app.use('/api/ai', createAiRouter(db));
  app.use('/api/products', createProductsRouter(db, authMw));
  app.use('/api', createSellersRouter(db, authMw));
  app.use('/api/orders', createOrdersRouter(db, authMw));
  app.use('/api/wishlist', createWishlistRouter(db, authMw));
  app.use('/api/points', createPointsRouter(db, authMw));
  app.use('/api/tickets', createTicketsRouter(db, authMw));
  app.use('/api/notifications', createNotificationsRouter(db, authMw));

  app.use('/uploads', express.static(path.join(ROOT_DIR, 'uploads')));
  app.use(express.static(path.join(ROOT_DIR, 'public')));

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: `Gagal mengunggah file: ${err.message}` });
    }
    if (err) {
      console.error(err);
      return res.status(err.status || 400).json({ error: err.message || 'Terjadi kesalahan pada server.' });
    }
  });

  return { app, db };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 5173);
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`Prelove Campus server running at http://localhost:${port}`);
  });
}

module.exports = { createApp };
