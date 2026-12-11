const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server/index');

// Tiny valid 1x1 PNG buffer for upload tests
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

describe('Tahap 4 — Stats Nyata, Ubah Password, WA Wajib Jual, & Diskusi Produk', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-s4-'));
    const created = createApp({
      dbPath: path.join(tempDir, 's4.db'),
      uploadsDir: path.join(tempDir, 'uploads'),
      seed: true,
      otpCooldownMs: 0,
      rateLimits: {
        windowMs: 60_000,
        registerMax: 50,
        otpSendMax: 50,
        otpVerifyMax: 50,
        loginMax: 50,
        apiWriteMax: 500,
      },
    });
    db = created.db;

    await new Promise((resolve) => {
      server = created.app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function api(urlPath, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload = body;
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}/api${urlPath}`, { method, headers, body: payload });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  async function registerAndVerify({ name, email, nim, wa = '', role = 'buyer' }) {
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        name,
        email,
        nim,
        angkatan: 2024,
        prodi: 'Informatika',
        wa,
        password: 'Password123',
        role,
      },
    });
    assert.equal(reg.status, 200);
    const ver = await api('/auth/verify-otp', {
      method: 'POST',
      body: { email, code: reg.data.devOtp },
    });
    assert.equal(ver.status, 201);
    return ver.data;
  }

  it('#2 returns real live marketplace statistics from /api/stats', async () => {
    const res = await api('/stats');
    assert.equal(res.status, 200);
    assert.equal(typeof res.data.registeredStudents, 'number');
    assert.equal(typeof res.data.totalListings, 'number');
    assert.equal(typeof res.data.completedDeals, 'number');
    assert.equal(typeof res.data.avgRating, 'number');
    assert.ok(res.data.registeredStudents >= 9);
    assert.equal(res.data.totalListings, 16);
    assert.ok(res.data.completedDeals >= 1);
    assert.ok(res.data.avgRating >= 4 && res.data.avgRating <= 5);
  });

  it('#6 validates and changes authenticated user password via /api/auth/change-password', async () => {
    const acc = await registerAndVerify({
      name: 'Bima Sandi',
      email: 'bima.sandi@student.telkomuniversity.ac.id',
      nim: '10402400090',
      wa: '81277770001',
    });

    const wrong = await api('/auth/change-password', {
      method: 'POST',
      token: acc.token,
      body: { currentPassword: 'WrongPassword1', newPassword: 'NewPassword99' },
    });
    assert.equal(wrong.status, 401);

    const same = await api('/auth/change-password', {
      method: 'POST',
      token: acc.token,
      body: { currentPassword: 'Password123', newPassword: 'Password123' },
    });
    assert.equal(same.status, 400);

    const weak = await api('/auth/change-password', {
      method: 'POST',
      token: acc.token,
      body: { currentPassword: 'Password123', newPassword: 'short' },
    });
    assert.equal(weak.status, 400);

    const ok = await api('/auth/change-password', {
      method: 'POST',
      token: acc.token,
      body: { currentPassword: 'Password123', newPassword: 'NewPassword2026' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.ok, true);

    const oldLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: acc.user.email, password: 'Password123' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: acc.user.email, password: 'NewPassword2026' },
    });
    assert.equal(newLogin.status, 200);
  });

  it('#17 enforces active WhatsApp on listing creation when profile has no WA and persists it', async () => {
    const seller = await registerAndVerify({
      name: 'Nora TanpaWA',
      email: 'nora.nowa@student.telkomuniversity.ac.id',
      nim: '10402400091',
      wa: '',
      role: 'seller',
    });

    const makeForm = (waValue) => {
      const fd = new FormData();
      fd.append('title', 'Lampu Meja Belajar LED');
      fd.append('cat', 'kost');
      fd.append('cond', 'Baik');
      fd.append('defects', 'Tidak ada minus');
      fd.append('mp', 'Gerbang Utama Kampus');
      fd.append('price', '75000');
      fd.append('paymentMethod', 'QRIS');
      if (waValue) fd.append('wa', waValue);
      fd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'lamp.png');
      return fd;
    };

    const fail = await api('/products', {
      method: 'POST',
      token: seller.token,
      body: makeForm(''),
    });
    assert.equal(fail.status, 400);
    assert.match(fail.data.error, /WhatsApp/i);

    const ok = await api('/products', {
      method: 'POST',
      token: seller.token,
      body: makeForm('081233344455'),
    });
    assert.equal(ok.status, 201);

    const me = await api('/auth/me', { token: seller.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.wa, '81233344455');
  });

  it('#17 supports product Q&A comments with seller badge and two-way notifications', async () => {
    const buyer = await api('/auth/demo', { method: 'POST', body: { role: 'buyer' } });
    const seller = await api('/auth/demo', { method: 'POST', body: { role: 'seller' } });
    assert.equal(buyer.status, 200);
    assert.equal(seller.status, 200);

    // Invalid short comment
    const shortRes = await api('/products/p1/comments', {
      method: 'POST',
      token: buyer.data.token,
      body: { body: 'a' },
    });
    assert.equal(shortRes.status, 400);

    // Buyer asks question on p1 (owned by s1)
    const ask = await api('/products/p1/comments', {
      method: 'POST',
      token: buyer.data.token,
      body: { body: 'Kak, ukuran mejanya muat laptop 15 inch?' },
    });
    assert.equal(ask.status, 201);
    assert.equal(ask.data.comment.isSeller, false);

    // Seller replies
    const reply = await api('/products/p1/comments', {
      method: 'POST',
      token: seller.data.token,
      body: { body: 'Muat banget kak, panjangnya 60 cm kok.' },
    });
    assert.equal(reply.status, 201);
    assert.equal(reply.data.comment.isSeller, true);

    // Product detail includes both comments in chronological order
    const detail = await api('/products/p1?track=0');
    assert.equal(detail.status, 200);
    assert.ok(detail.data.comments.length >= 2);
    const msgs = detail.data.comments.map((c) => c.body);
    assert.ok(msgs.includes('Kak, ukuran mejanya muat laptop 15 inch?'));
    assert.ok(msgs.includes('Muat banget kak, panjangnya 60 cm kok.'));

    // Buyer receives reply notification with deep link to #/produk/p1
    const buyerNotifs = await api('/notifications', { token: buyer.data.token });
    assert.equal(buyerNotifs.status, 200);
    assert.ok(
      buyerNotifs.data.notifications.some((n) => n.link === '#/produk/p1' && /membalas diskusi/i.test(n.message))
    );
  });
});
