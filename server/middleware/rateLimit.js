function createRateLimiter({ windowMs, max, message, keyGenerator, skip } = {}) {
  const hits = new Map();
  const win = Math.max(1000, Number(windowMs) || 60_000);
  const limit = Math.max(1, Number(max) || 60);
  const errMsg = message || 'Terlalu banyak permintaan. Coba lagi beberapa saat.';

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(k);
    }
  }, Math.min(win, 60_000));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    if (skip && skip(req)) return next();

    const key = String((keyGenerator ? keyGenerator(req) : req.ip) || 'unknown');
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + win };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: errMsg });
    }
    next();
  };
}

module.exports = { createRateLimiter };
