require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { initDb, ROOT_DIR } = require('./db');
const { seedIfEmpty } = require('./seed');
const { assertJwtSecretConfig, createAuthMiddleware } = require('./middleware/auth');
const { createUploaders, cleanupReqFiles } = require('./middleware/upload');
const { createRateLimiter } = require('./middleware/rateLimit');
const { securityHeaders, uploadsSecurityHeaders } = require('./middleware/security');
const { createAuthRouter } = require('./routes/auth');
const { createAiRouter } = require('./routes/ai');
const { createProductsRouter } = require('./routes/products');
const { createSellersRouter } = require('./routes/sellers');
const { createOrdersRouter } = require('./routes/orders');
const { createWishlistRouter } = require('./routes/wishlist');
const { createPointsRouter } = require('./routes/points');
const { createTicketsRouter } = require('./routes/tickets');
const { createNotificationsRouter } = require('./routes/notifications');
const { createAdminRouter } = require('./routes/admin');

function createApp(options = {}) {
  assertJwtSecretConfig();

  const db = initDb(options.dbPath, options.uploadsDir);
  if (options.seed !== false) {
    seedIfEmpty(db);
  }

  const { uploadsDir, uploadProductPhotos, uploadTicketProof } = createUploaders(options.uploadsDir);
  const rl = options.rateLimits || {};

  const authLimiters = {
    register: createRateLimiter({
      windowMs: rl.windowMs ?? 15 * 60 * 1000,
      max: rl.registerMax ?? 10,
      message: 'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.',
    }),
    otpSend: createRateLimiter({
      windowMs: rl.windowMs ?? 15 * 60 * 1000,
      max: rl.otpSendMax ?? 10,
      message: 'Terlalu sering meminta kode OTP. Coba lagi beberapa saat.',
    }),
    otpVerify: createRateLimiter({
      windowMs: rl.windowMs ?? 15 * 60 * 1000,
      max: rl.otpVerifyMax ?? 20,
      message: 'Terlalu banyak percobaan verifikasi OTP. Coba lagi nanti.',
    }),
    login: createRateLimiter({
      windowMs: rl.windowMs ?? 15 * 60 * 1000,
      max: rl.loginMax ?? 20,
      message: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.',
    }),
  };

  const apiWriteLimiter = createRateLimiter({
    windowMs: rl.windowMs ?? 60 * 1000,
    max: rl.apiWriteMax ?? 120,
    skip: (req) => req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
    message: 'Terlalu banyak aktivitas dalam waktu singkat. Coba lagi sebentar.',
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: '2mb' }));

  const authMw = createAuthMiddleware(db);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'prelove-campus' });
  });

  app.get('/api/stats', (_req, res) => {
    const registeredStudents = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role != 'admin'").get().c;
    const totalListings = db.prepare('SELECT COUNT(*) AS c FROM products WHERE is_deleted = 0').get().c;
    const completedDeals = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'Selesai'").get().c;
    const avgRow = db.prepare('SELECT AVG(rating) AS avg, COUNT(*) AS cnt FROM reviews').get();
    const avgRating = avgRow.cnt > 0 ? Math.round(avgRow.avg * 10) / 10 : 4.8;
    res.json({ registeredStudents, totalListings, completedDeals, avgRating });
  });

  app.use('/api', apiWriteLimiter);
  app.use('/api/auth', createAuthRouter(db, {
    ...authMw,
    limiters: authLimiters,
    otpCooldownMs: options.otpCooldownMs ?? 30_000,
  }));
  app.use('/api/ai', createAiRouter(db));
  app.use('/api/products', createProductsRouter(db, {
    ...authMw,
    uploadProductPhotos,
    uploadsDir,
  }));
  app.use('/api', createSellersRouter(db, authMw));
  app.use('/api/orders', createOrdersRouter(db, authMw));
  app.use('/api/wishlist', createWishlistRouter(db, authMw));
  app.use('/api/points', createPointsRouter(db, authMw));
  app.use('/api/tickets', createTicketsRouter(db, {
    ...authMw,
    uploadTicketProof,
  }));
  app.use('/api/notifications', createNotificationsRouter(db, authMw));
  app.use('/api/admin', createAdminRouter(db, authMw));

  app.use('/uploads', uploadsSecurityHeaders, express.static(uploadsDir));
  const distDir = path.join(ROOT_DIR, 'dist');
  const publicDir = path.join(ROOT_DIR, 'public');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
  }
  app.use(express.static(publicDir));

  app.use((err, req, res, _next) => {
    cleanupReqFiles(req);

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Ukuran file maksimal 5 MB per gambar.' });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ error: 'Jumlah file melebihi batas yang diizinkan.' });
      }
      return res.status(400).json({ error: `Gagal mengunggah file: ${err.message}` });
    }

    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Format data JSON tidak valid.' });
    }

    if (err && (err.expose || (err.status >= 400 && err.status < 500))) {
      return res.status(err.status || 400).json({ error: err.message });
    }

    if (err && err.message && err.message.startsWith('Format gambar harus')) {
      return res.status(400).json({ error: err.message });
    }

    console.error(err);
    return res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
  });

  return { app, db, uploadsDir };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 5173);
  const { app } = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Prelove Campus server running at http://0.0.0.0:${port}`);
  });
}

module.exports = { createApp };
