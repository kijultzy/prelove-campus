const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { sanitizeUser, signToken } = require('../middleware/auth');
const { sendOtpEmail } = require('../services/email');
const { notify } = require('../services/notifications');

const CAMPUS_EMAIL_RE = /^[^\s@]+@([a-z0-9-]+\.)?telkomuniversity\.ac\.id$/i;

function isValidCampusEmail(email) {
  return typeof email === 'string' && CAMPUS_EMAIL_RE.test(email.trim());
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function createAuthRouter(db, { requireAuth }) {
  const router = express.Router();

  router.post('/register', async (req, res, next) => {
    try {
      const { name, email, nim, prodi, angkatan, wa, password, role } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanName = String(name || '').trim();
      const cleanNim = String(nim || '').trim();

      if (!cleanName || !cleanEmail || !cleanNim || !password) {
        return res.status(400).json({ error: 'Lengkapi nama, email kampus, NIM, dan kata sandi.' });
      }
      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Email harus menggunakan domain resmi telkomuniversity.ac.id.' });
      }
      if (String(password).length < 8) {
        return res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (existing) {
        return res.status(409).json({ error: 'Email kampus ini sudah terdaftar. Silakan masuk.' });
      }

      const passwordHash = bcrypt.hashSync(String(password), 10);
      const cleanWa = String(wa || '').replace(/\D/g, '').replace(/^62/, '').replace(/^0/, '');
      const userRole = role === 'seller' ? 'seller' : 'buyer';
      const payload = {
        name: cleanName,
        email: cleanEmail,
        nim: cleanNim,
        prodi: String(prodi || '').trim() || 'Mahasiswa Telkom University',
        angkatan: Number(angkatan) || 2026,
        wa: cleanWa,
        passwordHash,
        role: userRole,
      };

      const code = generateOtp();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

      db.prepare(`UPDATE otp_codes SET used = 1 WHERE email = ? AND purpose = 'register' AND used = 0`).run(cleanEmail);
      db.prepare(`
        INSERT INTO otp_codes (email, code, purpose, payload_json, expires_at, used, created_at)
        VALUES (?, ?, 'register', ?, ?, 0, ?)
      `).run(cleanEmail, code, JSON.stringify(payload), expiresAt, now.toISOString());

      const mail = await sendOtpEmail({ to: cleanEmail, code, purpose: 'register' });
      res.json({
        message: `Kode OTP 6 digit telah dikirim ke ${cleanEmail}.`,
        email: cleanEmail,
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/resend-otp', async (req, res, next) => {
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

      const code = generateOtp();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

      db.prepare(`UPDATE otp_codes SET used = 1 WHERE email = ? AND purpose = ? AND used = 0`).run(cleanEmail, purpose);
      db.prepare(`
        INSERT INTO otp_codes (email, code, purpose, payload_json, expires_at, used, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
      `).run(cleanEmail, code, purpose, latest.payload_json, expiresAt, now.toISOString());

      const mail = await sendOtpEmail({ to: cleanEmail, code, purpose });
      res.json({
        message: 'Kode OTP baru telah dikirim.',
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify-otp', (req, res) => {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!cleanEmail || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Masukkan email dan 6 digit kode OTP yang valid.' });
    }

    const otpRow = db.prepare(`
      SELECT * FROM otp_codes
      WHERE email = ? AND purpose = 'register' AND used = 0
      ORDER BY id DESC LIMIT 1
    `).get(cleanEmail);

    if (!otpRow) {
      return res.status(400).json({ error: 'Kode OTP tidak ditemukan atau sudah dipakai.' });
    }
    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Kode OTP sudah kedaluwarsa. Kirim ulang kode baru.' });
    }
    if (otpRow.code !== code) {
      return res.status(400).json({ error: 'Kode OTP salah. Periksa kembali kode yang dikirim.' });
    }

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
  });

  router.post('/login', (req, res) => {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = req.body?.role;

    if (!isValidCampusEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Gunakan email kampus resmi (…@student.telkomuniversity.ac.id).' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Kata sandi wajib diisi.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Email atau kata sandi salah.' });
    }

    if (role === 'buyer' || role === 'seller') {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
      user.role = role;
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/demo', (req, res) => {
    const role = req.body?.role === 'seller' ? 'seller' : 'buyer';
    const userId = role === 'seller' ? 's1' : 'u_raditya';
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ error: 'Akun demo belum tersedia.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
    user.role = role;
    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/forgot-password', async (req, res, next) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!isValidCampusEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Masukkan email kampus telkomuniversity.ac.id yang valid.' });
      }
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (!user) {
        return res.status(404).json({ error: 'Email kampus tersebut belum terdaftar.' });
      }

      const code = generateOtp();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

      db.prepare(`UPDATE otp_codes SET used = 1 WHERE email = ? AND purpose = 'reset' AND used = 0`).run(cleanEmail);
      db.prepare(`
        INSERT INTO otp_codes (email, code, purpose, payload_json, expires_at, used, created_at)
        VALUES (?, ?, 'reset', NULL, ?, 0, ?)
      `).run(cleanEmail, code, expiresAt, now.toISOString());

      const mail = await sendOtpEmail({ to: cleanEmail, code, purpose: 'reset' });
      res.json({
        message: `Kode OTP reset kata sandi telah dikirim ke ${cleanEmail}.`,
        ...(mail.devOtp ? { devOtp: mail.devOtp } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', (req, res) => {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!isValidCampusEmail(cleanEmail) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Email kampus dan 6 digit kode OTP wajib diisi.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
    }

    const otpRow = db.prepare(`
      SELECT * FROM otp_codes
      WHERE email = ? AND purpose = 'reset' AND used = 0
      ORDER BY id DESC LIMIT 1
    `).get(cleanEmail);

    if (!otpRow || new Date(otpRow.expires_at).getTime() < Date.now() || otpRow.code !== code) {
      return res.status(400).json({ error: 'Kode OTP reset tidak valid atau sudah kedaluwarsa.' });
    }

    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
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

  router.patch('/profile', requireAuth, (req, res) => {
    const { name, nim, prodi, angkatan, wa, mp } = req.body || {};
    const cleanName = String(name || req.user.name).trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    }
    const cleanWa = String(wa ?? req.user.wa ?? '').replace(/\D/g, '').replace(/^62/, '').replace(/^0/, '');

    db.prepare(`
      UPDATE users SET name = ?, nim = ?, prodi = ?, angkatan = ?, wa = ?, mp = ?
      WHERE id = ?
    `).run(
      cleanName,
      String(nim ?? req.user.nim ?? '').trim(),
      String(prodi ?? req.user.prodi ?? '').trim(),
      Number(angkatan || req.user.angkatan || 2026),
      cleanWa,
      String(mp ?? req.user.mp ?? 'Gedung Kuliah Umum (GKU)'),
      req.user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updated) });
  });

  return router;
}

module.exports = { createAuthRouter, isValidCampusEmail };
