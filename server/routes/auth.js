const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { sanitizeUser, signToken } = require('../middleware/auth');
const { sendOtpEmail } = require('../services/email');
const { notify } = require('../services/notifications');
const {
  VALID_MEETING_POINTS,
  httpError,
  isValidCampusEmail,
  cleanWa,
  validatePassword,
  validateNim,
  validateAngkatan,
} = require('../services/validators');

const MAX_OTP_ATTEMPTS = 5;
const DUMMY_BCRYPT_HASH = '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234';

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function checkOtpCooldown(db, email, purpose, cooldownMs) {
  if (!cooldownMs || cooldownMs <= 0) return;
  const recent = db.prepare(`
    SELECT created_at FROM otp_codes
    WHERE email = ? AND purpose = ?
    ORDER BY id DESC LIMIT 1
  `).get(email, purpose);
  if (recent) {
    const elapsed = Date.now() - new Date(recent.created_at).getTime();
    if (elapsed < cooldownMs) {
      const waitSec = Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000));
      throw httpError(429, `Tunggu ${waitSec} detik sebelum meminta kode OTP baru.`);
    }
  }
}

async function issueAndSendOtp(db, { email, purpose, payloadJson, cooldownMs }) {
  checkOtpCooldown(db, email, purpose, cooldownMs);

  const code = generateOtp();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  db.prepare(`UPDATE otp_codes SET used = 1 WHERE email = ? AND purpose = ? AND used = 0`).run(email, purpose);
  const info = db.prepare(`
    INSERT INTO otp_codes (email, code, purpose, payload_json, expires_at, attempts, used, created_at)
    VALUES (?, ?, ?, ?, ?, 0, 0, ?)
  `).run(email, code, purpose, payloadJson, expiresAt, now.toISOString());

  try {
    return await sendOtpEmail({ to: email, code, purpose });
  } catch (err) {
    // Do not leave an unusable cooldown row if mail delivery failed
    db.prepare('DELETE FROM otp_codes WHERE id = ?').run(info.lastInsertRowid);
    throw err;
  }
}

function verifyOtpCode(db, email, purpose, code) {
  const otpRow = db.prepare(`
    SELECT * FROM otp_codes
    WHERE email = ? AND purpose = ? AND used = 0
    ORDER BY id DESC LIMIT 1
  `).get(email, purpose);

  if (!otpRow) {
    throw httpError(400, 'Kode OTP tidak ditemukan, sudah hangus, atau sudah dipakai.');
  }
  if (new Date(otpRow.expires_at).getTime() < Date.now()) {
    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
    throw httpError(400, 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.');
  }

  const stored = Buffer.from(String(otpRow.code), 'utf8');
  const incoming = Buffer.from(String(code), 'utf8');
  const matched = stored.length === incoming.length && crypto.timingSafeEqual(stored, incoming);

  if (!matched) {
    const nextAttempts = (otpRow.attempts || 0) + 1;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      db.prepare('UPDATE otp_codes SET attempts = ?, used = 1 WHERE id = ?').run(nextAttempts, otpRow.id);
      throw httpError(400, 'Terlalu banyak percobaan OTP salah. Kode telah hangus, silakan minta kode baru.');
    }
    db.prepare('UPDATE otp_codes SET attempts = ? WHERE id = ?').run(nextAttempts, otpRow.id);
    throw httpError(400, `Kode OTP salah. Sisa percobaan: ${MAX_OTP_ATTEMPTS - nextAttempts}.`);
  }

  return otpRow;
}

function createAuthRouter(db, { requireAuth, limiters = {}, otpCooldownMs = 30_000 }) {
  const router = express.Router();
  const noop = (_req, _res, next) => next();
  const limitRegister = limiters.register || noop;
  const limitOtpSend = limiters.otpSend || noop;
  const limitOtpVerify = limiters.otpVerify || noop;
  const limitLogin = limiters.login || noop;

  router.post('/register', limitRegister, async (req, res, next) => {
    try {
      const { name, email, nim, prodi, angkatan, wa, password, role } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanName = String(name || '').trim();
      const cleanProdi = String(prodi || '').trim() || 'Mahasiswa Telkom University';

      if (!cleanName || !cleanEmail || !nim || !password) {
        return res.status(400).json({ error: 'Lengkapi nama, email kampus, NIM, dan kata sandi.' });
      }
      if (cleanName.length < 2 || cleanName.length > 80) {
        return res.status(400).json({ error: 'Nama lengkap harus antara 2 hingga 80 karakter.' });
      }
      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Email harus menggunakan domain resmi telkomuniversity.ac.id.' });
      }
      if (cleanProdi.length > 80) {
        return res.status(400).json({ error: 'Program studi maksimal 80 karakter.' });
      }

      const cleanNim = validateNim(nim);
      const cleanAngkatan = angkatan ? validateAngkatan(angkatan) : 2026;
      const validPassword = validatePassword(String(password));
      const cleanedWa = cleanWa(wa, { required: false });

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (existing) {
        return res.status(409).json({ error: 'Email kampus ini sudah terdaftar. Silakan masuk.' });
      }

      const passwordHash = await bcrypt.hash(validPassword, 10);
      const userRole = role === 'seller' ? 'seller' : 'buyer';
      const payload = {
        name: cleanName,
        email: cleanEmail,
        nim: cleanNim,
        prodi: cleanProdi,
        angkatan: cleanAngkatan,
        wa: cleanedWa,
        passwordHash,
        role: userRole,
      };

      const mail = await issueAndSendOtp(db, {
        email: cleanEmail,
        purpose: 'register',
        payloadJson: JSON.stringify(payload),
        cooldownMs: otpCooldownMs,
      });

      res.json({
        message: `Kode OTP 6 digit telah dikirim ke ${cleanEmail}.`,
        email: cleanEmail,
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/resend-otp', limitOtpSend, async (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const purpose = req.body?.purpose === 'reset' ? 'reset' : 'register';
      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Email kampus tidak valid.' });
      }

      const latest = db.prepare(`
        SELECT * FROM otp_codes WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1
      `).get(cleanEmail, purpose);

      if (!latest) {
        return res.status(404).json({ error: 'Permintaan verifikasi tidak ditemukan. Silakan ulangi proses.' });
      }

      const mail = await issueAndSendOtp(db, {
        email: cleanEmail,
        purpose,
        payloadJson: latest.payload_json,
        cooldownMs: otpCooldownMs,
      });

      res.json({
        message: 'Kode OTP baru telah dikirim.',
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify-otp', limitOtpVerify, (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const code = String(req.body?.code || '').trim();
      if (!cleanEmail || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Masukkan email dan 6 digit kode OTP yang valid.' });
      }

      const otpRow = verifyOtpCode(db, cleanEmail, 'register', code);

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (existing) {
        return res.status(409).json({ error: 'Akun dengan email ini sudah terdaftar.' });
      }

      const payload = JSON.parse(otpRow.payload_json);
      const userId = 'u_' + crypto.randomUUID().slice(0, 8);
      const nowIso = new Date().toISOString();
      const joinedLabel = new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });

      db.exec('BEGIN');
      try {
        db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
        db.prepare(`
          INSERT INTO users (id, name, email, password_hash, nim, prodi, angkatan, wa, mp, role, points, is_verified, joined_label, response_time, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Gedung Kuliah Umum (GKU)', ?, 25, 1, ?, '± 15 menit', ?)
        `).run(
          userId,
          payload.name,
          payload.email,
          payload.passwordHash,
          payload.nim,
          payload.prodi,
          payload.angkatan,
          payload.wa,
          payload.role,
          joinedLabel,
          nowIso
        );

        db.prepare(`
          INSERT INTO points_history (user_id, title, delta, created_at)
          VALUES (?, 'Bonus pendaftaran akun', 25, ?)
        `).run(userId, nowIso);

        notify(db, userId, 'party-popper', 'Selamat datang di Prelove Campus! Anda mendapat +25 poin bonus pendaftaran.', '#/poin');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const token = signToken(user);
      res.status(201).json({ token, user: sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', limitLogin, async (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const role = req.body?.role;

      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Gunakan email kampus resmi (…@student.telkomuniversity.ac.id).' });
      }
      if (!password || password.length > 128) {
        return res.status(400).json({ error: 'Kata sandi wajib diisi (maks. 128 karakter).' });
      }

      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
      const valid = user
        ? await bcrypt.compare(password, user.password_hash)
        : await bcrypt.compare(password, DUMMY_BCRYPT_HASH).then(() => false);

      if (!user || !valid) {
        return res.status(401).json({ error: 'Email atau kata sandi salah.' });
      }

      if (role === 'buyer' || role === 'seller') {
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
        user.role = role;
      }

      const token = signToken(user);
      res.json({ token, user: sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/demo', limitLogin, (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_AUTH !== 'true') {
      return res.status(403).json({ error: 'Akun demo dinonaktifkan di mode produksi.' });
    }

    const reqRole = req.body?.role;
    const isAdminDemo = reqRole === 'admin';
    const role = reqRole === 'seller' ? 'seller' : 'buyer';
    const userId = isAdminDemo ? 'u_admin' : (role === 'seller' ? 's1' : 'u_raditya');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ error: 'Akun demo belum tersedia.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
    user.role = role;
    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/forgot-password', limitOtpSend, async (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Masukkan email kampus telkomuniversity.ac.id yang valid.' });
      }
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (!user) {
        return res.status(404).json({ error: 'Email kampus tersebut belum terdaftar.' });
      }

      const mail = await issueAndSendOtp(db, {
        email: cleanEmail,
        purpose: 'reset',
        payloadJson: null,
        cooldownMs: otpCooldownMs,
      });

      res.json({
        message: `Kode OTP reset kata sandi telah dikirim ke ${cleanEmail}.`,
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', limitOtpVerify, async (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const code = String(req.body?.code || '').trim();
      const rawPassword = req.body?.newPassword;

      if (!isValidCampusEmail(cleanEmail) || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Email kampus dan 6 digit kode OTP wajib diisi.' });
      }
      const newPassword = validatePassword(String(rawPassword || ''));
      const otpRow = verifyOtpCode(db, cleanEmail, 'reset', code);

      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (!user) {
        return res.status(404).json({ error: 'Akun tidak ditemukan.' });
      }

      const hash = await bcrypt.hash(newPassword, 10);
      db.exec('BEGIN');
      try {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
        db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      res.json({ message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.' });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: sanitizeUser(req.user) });
  });

  router.patch('/role', requireAuth, (req, res) => {
    const role = req.body?.role;
    if (role !== 'buyer' && role !== 'seller') {
      return res.status(400).json({ error: 'Mode akun tidak valid.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updated) });
  });

  router.patch('/profile', requireAuth, (req, res, next) => {
    try {
      const { name, nim, prodi, angkatan, wa, mp } = req.body || {};
      const cleanName = String(name ?? req.user.name).trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return res.status(400).json({ error: 'Nama lengkap harus antara 2 hingga 80 karakter.' });
      }
      const cleanNim = nim !== undefined && String(nim).trim() !== '' ? validateNim(nim) : (req.user.nim || '');
      const cleanProdi = String(prodi ?? req.user.prodi ?? '').trim();
      if (cleanProdi.length > 80) {
        return res.status(400).json({ error: 'Program studi maksimal 80 karakter.' });
      }
      const cleanAngkatan = angkatan !== undefined ? validateAngkatan(angkatan) : (req.user.angkatan || 2026);
      const cleanedWa = wa !== undefined ? cleanWa(wa, { required: false }) : (req.user.wa || '');
      const cleanMp = String(mp ?? req.user.mp ?? 'Gedung Kuliah Umum (GKU)').trim();
      if (!VALID_MEETING_POINTS.has(cleanMp)) {
        return res.status(400).json({ error: 'Meeting point favorit tidak valid.' });
      }

      db.prepare(`
        UPDATE users SET name = ?, nim = ?, prodi = ?, angkatan = ?, wa = ?, mp = ?
        WHERE id = ?
      `).run(cleanName, cleanNim, cleanProdi, cleanAngkatan, cleanedWa, cleanMp, req.user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      res.json({ user: sanitizeUser(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', requireAuth, limitLogin, async (req, res, next) => {
    try {
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (!currentPassword) throw httpError(400, 'Kata sandi saat ini wajib diisi.');
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      if (!user) throw httpError(404, 'Akun tidak ditemukan.');
      const match = await bcrypt.compare(currentPassword, user.password_hash);
      if (!match) throw httpError(401, 'Kata sandi saat ini salah.');
      validatePassword(newPassword);
      if (newPassword === currentPassword) {
        throw httpError(400, 'Kata sandi baru tidak boleh sama dengan kata sandi saat ini.');
      }
      const newHash = await bcrypt.hash(newPassword, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
      notify(db, user.id, 'lock', 'Kata sandi akunmu berhasil diperbarui.', '#/profil');
      res.json({ ok: true, message: 'Kata sandi berhasil diperbarui.' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createAuthRouter, isValidCampusEmail };
