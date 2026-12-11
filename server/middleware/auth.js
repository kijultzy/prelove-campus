const jwt = require('jsonwebtoken');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'prelove-campus-dev-secret-change-in-production';
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    nim: u.nim || '',
    prodi: u.prodi || '',
    angkatan: u.angkatan || 2026,
    wa: u.wa || '',
    mp: u.mp || 'Gedung Kuliah Umum (GKU)',
    role: u.role,
    points: u.points ?? 0,
    isVerified: Boolean(u.is_verified),
    joined: u.joined_label || 'Baru',
    response: u.response_time || '± 15 menit',
  };
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, getJwtSecret(), { expiresIn: '7d' });
}

function extractBearer(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function createAuthMiddleware(db) {
  function loadUser(token) {
    if (!token) return null;
    try {
      const payload = jwt.verify(token, getJwtSecret());
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
      return user || null;
    } catch {
      return null;
    }
  }

  function requireAuth(req, res, next) {
    const user = loadUser(extractBearer(req));
    if (!user) {
      return res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.' });
    }
    req.user = user;
    next();
  }

  function optionalAuth(req, res, next) {
    req.user = loadUser(extractBearer(req));
    next();
  }

  return { requireAuth, optionalAuth };
}

module.exports = { createAuthMiddleware, sanitizeUser, signToken };
