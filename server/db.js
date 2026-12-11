const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT_DIR = path.resolve(__dirname, '..');

function resolveUploadsDir(customUploadsDir) {
  return path.resolve(
    ROOT_DIR,
    customUploadsDir || process.env.UPLOADS_DIR || './uploads'
  );
}

function ensureDirs(dbPath, uploadsDir) {
  const dirs = [
    path.dirname(dbPath),
    path.join(uploadsDir, 'products'),
    path.join(uploadsDir, 'tickets'),
  ];
  for (const d of dirs) {
    fs.mkdirSync(d, { recursive: true });
  }
}

function initDb(customPath, customUploadsDir) {
  const resolvedPath = path.resolve(
    ROOT_DIR,
    customPath || process.env.DB_PATH || './data/prelove.db'
  );
  const uploadsDir = resolveUploadsDir(customUploadsDir);
  ensureDirs(resolvedPath, uploadsDir);

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nim TEXT,
      prodi TEXT,
      angkatan INTEGER,
      wa TEXT,
      mp TEXT,
      role TEXT NOT NULL DEFAULT 'buyer',
      points INTEGER NOT NULL DEFAULT 0,
      is_verified INTEGER NOT NULL DEFAULT 1,
      is_admin INTEGER NOT NULL DEFAULT 0,
      joined_label TEXT,
      response_time TEXT DEFAULT '± 15 menit',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      code TEXT NOT NULL,
      purpose TEXT NOT NULL,
      payload_json TEXT,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      cat TEXT NOT NULL,
      price INTEGER NOT NULL,
      new_price INTEGER,
      ai_min INTEGER NOT NULL,
      ai_max INTEGER NOT NULL,
      cond TEXT NOT NULL,
      defects TEXT NOT NULL,
      size TEXT,
      usage TEXT,
      months INTEGER,
      reason TEXT,
      mp TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Tersedia',
      is_ad INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      icon TEXT,
      views INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS listing_payments (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      seller_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      rate REAL NOT NULL,
      method TEXT NOT NULL,
      payment_ref TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'Lunas',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      buyer_id TEXT NOT NULL REFERENCES users(id),
      seller_id TEXT NOT NULL REFERENCES users(id),
      mp TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'Menunggu konfirmasi',
      agreed_price INTEGER,
      seller_note TEXT,
      reschedule_status TEXT,
      cancel_reason TEXT,
      handover_code TEXT,
      voucher_code TEXT,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      reviewed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      order_id TEXT UNIQUE REFERENCES orders(id) ON DELETE SET NULL,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      seller_id TEXT NOT NULL REFERENCES users(id),
      buyer_id TEXT REFERENCES users(id),
      reviewer_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS points_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      delta INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code TEXT UNIQUE NOT NULL,
      discount_value INTEGER NOT NULL,
      points_cost INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Aktif',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      ticket_no TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      ref_title TEXT,
      desc TEXT NOT NULL,
      proof_url TEXT,
      status TEXT NOT NULL DEFAULT 'Diproses',
      admin_reply TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      detail TEXT,
      status TEXT NOT NULL DEFAULT 'Ditinjau',
      admin_note TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      icon TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Idempotent migration for existing SQLite databases
  const ensureCol = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
    }
  };
  ensureCol('otp_codes', 'attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureCol('products', 'is_deleted', 'INTEGER NOT NULL DEFAULT 0');
  ensureCol('listing_payments', 'payment_ref', 'TEXT');
  ensureCol('listing_payments', 'note', 'TEXT');
  ensureCol('orders', 'agreed_price', 'INTEGER');
  ensureCol('orders', 'seller_note', 'TEXT');
  ensureCol('orders', 'reschedule_status', 'TEXT');
  ensureCol('orders', 'cancel_reason', 'TEXT');
  ensureCol('orders', 'handover_code', 'TEXT');
  ensureCol('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
  ensureCol('tickets', 'admin_reply', 'TEXT');
  ensureCol('tickets', 'resolved_at', 'TEXT');
  ensureCol('reports', 'admin_note', 'TEXT');
  ensureCol('reports', 'resolved_at', 'TEXT');

  db.exec(`
    UPDATE orders
    SET agreed_price = (SELECT price FROM products WHERE products.id = orders.product_id)
    WHERE agreed_price IS NULL;
    UPDATE orders
    SET handover_code = '4821'
    WHERE status = 'Dijadwalkan' AND handover_code IS NULL;

    CREATE INDEX IF NOT EXISTS idx_products_catalog ON products(is_deleted, status, cat, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_products_seller ON products(seller_id, is_deleted, status);
    CREATE INDEX IF NOT EXISTS idx_product_photos_pid ON product_photos(product_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_product ON orders(product_id, status);
    CREATE INDEX IF NOT EXISTS idx_reviews_seller ON reviews(seller_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, id DESC);
    CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON otp_codes(email, purpose, used, id DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_product_comments_pid ON product_comments(product_id, created_at ASC);
  `);

  return db;
}

module.exports = { initDb, resolveUploadsDir, ROOT_DIR };
