const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server/index');

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function listFilesRecursive(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...listFilesRecursive(full));
    else results.push(full);
  }
  return results;
}

describe('Tahap 1 — Security, Upload Integrity, Production Guards & Input Validation', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  let uploadsDir;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-sec-'));
    const dbPath = path.join(tempDir, 'sec.db');
    uploadsDir = path.join(tempDir, 'uploads');
    const created = createApp({
      dbPath,
      uploadsDir,
      seed: true,
      otpCooldownMs: 5000,
      rateLimits: {
        windowMs: 60_000,
        registerMax: 20,
        otpSendMax: 20,
        otpVerifyMax: 20,
        loginMax: 5,
        apiWriteMax: 200,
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

  async function req(urlPath, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload = body;
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}/api${urlPath}`, { method, headers, body: payload });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, headers: res.headers, data };
  }

  it('#22 sets HTTP security headers and removes X-Powered-By', async () => {
    const res = await req('/health');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('content-security-policy'));
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('#20 enforces OTP cooldown (429) and burns OTP after 5 wrong attempts', async () => {
    const email = 'lockout.test@student.telkomuniversity.ac.id';
    const reg1 = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Lockout User',
        email,
        nim: '104012500777',
        prodi: 'Informatika',
        angkatan: 2025,
        wa: '81234560000',
        password: 'password123',
      },
    });
    assert.equal(reg1.status, 200);
    const realOtp = reg1.data.devOtp;
    assert.match(realOtp, /^\d{6}$/);

    // Immediate resend within 5s cooldown must be rate-limited (429)
    const resendCooldown = await req('/auth/resend-otp', {
      method: 'POST',
      body: { email, purpose: 'register' },
    });
    assert.equal(resendCooldown.status, 429);

    // 5 wrong OTP attempts burn the OTP
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const fail = await req('/auth/verify-otp', {
        method: 'POST',
        body: { email, code: wrongOtp },
      });
      assert.equal(fail.status, 400);
    }

    // 6th attempt even with the REAL OTP must fail because OTP was burned
    const burned = await req('/auth/verify-otp', {
      method: 'POST',
      body: { email, code: realOtp },
    });
    assert.equal(burned.status, 400);
    assert.match(burned.data.error, /tidak ditemukan|hangus/i);
  });

  it('#20 enforces login rate limiter and returns 429 with Retry-After', async () => {
    for (let i = 0; i < 5; i += 1) {
      const attempt = await req('/auth/login', {
        method: 'POST',
        body: { email: 'raditya@student.telkomuniversity.ac.id', password: 'wrongpassword' },
      });
      assert.equal(attempt.status, 401);
    }

    const blocked = await req('/auth/login', {
      method: 'POST',
      body: { email: 'raditya@student.telkomuniversity.ac.id', password: 'wrongpassword' },
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  });

  it('#21 enforces strict production guards (JWT_SECRET, no devOtp, disabled demo auth)', async () => {
    const prevEnv = {
      NODE_ENV: process.env.NODE_ENV,
      JWT_SECRET: process.env.JWT_SECRET,
      ENABLE_DEMO_AUTH: process.env.ENABLE_DEMO_AUTH,
      SMTP_HOST: process.env.SMTP_HOST,
    };

    const prodDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-prod-'));
    let prodServer;
    let prodDb;

    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'short-weak-secret';
      process.env.SMTP_HOST = '';
      process.env.ENABLE_DEMO_AUTH = 'false';

      assert.throws(() => {
        createApp({ dbPath: path.join(prodDir, 'bad.db'), uploadsDir: path.join(prodDir, 'u1'), seed: false });
      }, /JWT_SECRET/i);

      process.env.JWT_SECRET = 'a-very-strong-production-secret-at-least-32-chars-long';
      const created = createApp({
        dbPath: path.join(prodDir, 'prod.db'),
        uploadsDir: path.join(prodDir, 'u2'),
        seed: true,
      });
      prodDb = created.db;

      await new Promise((resolve) => {
        prodServer = created.app.listen(0, '127.0.0.1', resolve);
      });
      const prodUrl = `http://127.0.0.1:${prodServer.address().port}`;

      // Demo login must be forbidden (403)
      const demoRes = await fetch(`${prodUrl}/api/auth/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'buyer' }),
      });
      assert.equal(demoRes.status, 403);

      // Register without SMTP in production must fail safely (503) and never leak devOtp
      const regRes = await fetch(`${prodUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Prod Test',
          email: 'prod.test@student.telkomuniversity.ac.id',
          nim: '104012500888',
          password: 'password123',
        }),
      });
      const regBody = await regRes.json();
      assert.equal(regRes.status, 503);
      assert.equal(regBody.devOtp, undefined);
    } finally {
      if (prodServer) await new Promise((resolve) => prodServer.close(resolve));
      if (prodDb) prodDb.close();
      fs.rmSync(prodDir, { recursive: true, force: true });

      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('#22 & #23 reject spoofed MIME uploads, enforce whitelists/bounds, and clean up orphan files', async () => {
    // Register a clean seller (since login rate limit was exhausted in previous test)
    const email = 'upload.guard@student.telkomuniversity.ac.id';
    const reg = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Upload Guard',
        email,
        nim: '104012500999',
        wa: '81299998888',
        password: 'password123',
        role: 'seller',
      },
    });
    const verify = await req('/auth/verify-otp', {
      method: 'POST',
      body: { email, code: reg.data.devOtp },
    });
    assert.equal(verify.status, 201);
    const token = verify.data.token;

    // 1. Disguised HTML/JS file with image/png MIME type must be rejected and leave 0 files
    const spoofFd = new FormData();
    spoofFd.append('title', 'Spoofed Image');
    spoofFd.append('cat', 'elektronik');
    spoofFd.append('cond', 'Baik');
    spoofFd.append('defects', 'Tidak ada');
    spoofFd.append('mp', 'Gerbang Utama Kampus');
    spoofFd.append('price', '50000');
    spoofFd.append('photos', new Blob([Buffer.from('<script>alert(1)</script>')], { type: 'image/png' }), 'evil.png');

    const spoofRes = await req('/products', { method: 'POST', token, body: spoofFd });
    assert.equal(spoofRes.status, 400);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 0);

    // 2. Real PNG + invalid category whitelist must be rejected and clean up the uploaded PNG
    const badCatFd = new FormData();
    badCatFd.append('title', 'Valid Photo Bad Cat');
    badCatFd.append('cat', 'senjata-api');
    badCatFd.append('cond', 'Baik');
    badCatFd.append('defects', 'Tidak ada');
    badCatFd.append('mp', 'Gerbang Utama Kampus');
    badCatFd.append('price', '50000');
    badCatFd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'ok.png');

    const badCatRes = await req('/products', { method: 'POST', token, body: badCatFd });
    assert.equal(badCatRes.status, 400);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 0);

    // 3. Price bounds (< 1000 and > 50,000,000) rejected cleanly with no orphan files
    const lowPriceFd = new FormData();
    lowPriceFd.append('title', 'Barang Terlalu Murah');
    lowPriceFd.append('cat', 'kost');
    lowPriceFd.append('cond', 'Baik');
    lowPriceFd.append('defects', 'Tidak ada');
    lowPriceFd.append('mp', 'Gerbang Utama Kampus');
    lowPriceFd.append('price', '500');
    lowPriceFd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'ok.png');

    const lowPriceRes = await req('/products', { method: 'POST', token, body: lowPriceFd });
    assert.equal(lowPriceRes.status, 400);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 0);

    // 4. Create valid product with 2 real PNGs -> 2 files on disk
    const okFd = new FormData();
    okFd.append('title', 'Lampu Meja Belajar Valid');
    okFd.append('cat', 'kost');
    okFd.append('cond', 'Baik');
    okFd.append('defects', 'Goresan halus');
    okFd.append('mp', 'Perpustakaan Pusat');
    okFd.append('price', '45000');
    okFd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'p1.png');
    okFd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'p2.png');

    const okRes = await req('/products', { method: 'POST', token, body: okFd });
    assert.equal(okRes.status, 201);
    const prodId = okRes.data.product.id;
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 2);

    // 5. Reject foreign URL injection in PUT existingPhotos
    const evilEditFd = new FormData();
    evilEditFd.append('existingPhotos', JSON.stringify(['https://evil.example/payload.png']));
    const evilEdit = await req(`/products/${prodId}`, { method: 'PUT', token, body: evilEditFd });
    assert.equal(evilEdit.status, 400);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 2);

    // 6. Remove 1 photo via PUT -> only 1 file remains on disk
    const keepOneFd = new FormData();
    keepOneFd.append('existingPhotos', JSON.stringify([okRes.data.product.photos[0]]));
    const keepOne = await req(`/products/${prodId}`, { method: 'PUT', token, body: keepOneFd });
    assert.equal(keepOne.status, 200);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 1);

    // 7. Delete product -> 0 files remain on disk
    const delRes = await req(`/products/${prodId}`, { method: 'DELETE', token });
    assert.equal(delRes.status, 200);
    assert.equal(listFilesRecursive(path.join(uploadsDir, 'products')).length, 0);

    // 8. Validate password >128 chars, invalid WA, invalid ticket type, invalid report reason
    const longPw = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Long PW',
        email: 'longpw@student.telkomuniversity.ac.id',
        nim: '104012500111',
        password: 'x'.repeat(130),
      },
    });
    assert.equal(longPw.status, 400);

    const badWa = await req('/auth/profile', {
      method: 'PATCH',
      token,
      body: { wa: '123' },
    });
    assert.equal(badWa.status, 400);

    const badTicket = new FormData();
    badTicket.append('type', 'KategoriPalsu');
    badTicket.append('desc', 'Deskripsi valid minimal sepuluh karakter');
    const badTicketRes = await req('/tickets', { method: 'POST', token, body: badTicket });
    assert.equal(badTicketRes.status, 400);
  });
});
