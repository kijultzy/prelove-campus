const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server/index');

describe('Tahap 3 — Performa Query, Pagination, Search Luas, Views Akurat, & Admin Moderasi', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-s3-'));
    const created = createApp({
      dbPath: path.join(tempDir, 's3.db'),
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

  it('#24 paginates catalog cleanly with zero item overlap and accurate totals', async () => {
    const page1 = await api('/products?page=1&limit=5&sort=new');
    assert.equal(page1.status, 200);
    assert.equal(page1.data.products.length, 5);
    assert.equal(page1.data.page, 1);
    assert.equal(page1.data.limit, 5);
    assert.equal(page1.data.total, 15); // 16 seeded minus 1 Terjual (p12)
    assert.equal(page1.data.totalPages, 3);
    assert.equal(page1.data.hasMore, true);

    const page2 = await api('/products?page=2&limit=5&sort=new');
    assert.equal(page2.status, 200);
    assert.equal(page2.data.products.length, 5);
    assert.equal(page2.data.hasMore, true);

    const page3 = await api('/products?page=3&limit=5&sort=new');
    assert.equal(page3.status, 200);
    assert.equal(page3.data.products.length, 5);
    assert.equal(page3.data.hasMore, false);

    const ids1 = new Set(page1.data.products.map((p) => p.id));
    for (const p of page2.data.products) assert.equal(ids1.has(p.id), false);
    for (const p of page3.data.products) assert.equal(ids1.has(p.id), false);
  });

  it('#7 searches across defects, seller name, and meeting point, parses dot prices, and flags inverted price range', async () => {
    // Search by defect ("dead pixel" on p13)
    const byDefect = await api('/products?q=dead+pixel');
    assert.equal(byDefect.status, 200);
    assert.ok(byDefect.data.products.some((p) => p.id === 'p13'));

    // Search by seller name ("Nadia" -> s2)
    const bySeller = await api('/products?q=Nadia');
    assert.equal(bySeller.status, 200);
    assert.ok(bySeller.data.products.length >= 3);
    assert.ok(bySeller.data.products.every((p) => p.sellerInfo.name.includes('Nadia')));

    // Search by meeting point ("Danau")
    const byMp = await api('/products?q=Danau');
    assert.equal(byMp.status, 200);
    assert.ok(byMp.data.products.some((p) => p.id === 'p8'));

    // Dot-formatted rupiah price query ("50.000" .. "100.000")
    const dotPrice = await api('/products?min=50.000&max=100.000');
    assert.equal(dotPrice.status, 200);
    assert.ok(dotPrice.data.products.length > 0);
    assert.ok(dotPrice.data.products.every((p) => p.price >= 50000 && p.price <= 100000));

    // Inverted range min > max
    const inverted = await api('/products?min=200000&max=50000');
    assert.equal(inverted.status, 200);
    assert.equal(inverted.data.priceRangeInvalid, true);
    assert.equal(inverted.data.products.length, 0);
  });

  it('#9 counts views accurately (skips ?track=0, owner views, and duplicate refreshes)', async () => {
    const buyerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'raditya@student.telkomuniversity.ac.id', password: 'password123' },
    });
    const sellerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'alifmaulana@student.telkomuniversity.ac.id', password: 'password123' },
    });
    const buyerToken = buyerLogin.data.token;
    const sellerToken = sellerLogin.data.token;

    // p1 belongs to s1 (Alif). Initial views = 128
    const noTrack = await api('/products/p1?track=0', { token: buyerToken });
    assert.equal(noTrack.data.product.views, 128);

    // Owner view does not increment
    const ownerView = await api('/products/p1', { token: sellerToken });
    assert.equal(ownerView.data.product.views, 128);

    // Buyer first view increments +1 -> 129
    const firstBuyerView = await api('/products/p1', { token: buyerToken });
    assert.equal(firstBuyerView.data.product.views, 129);

    // Buyer immediate refresh within 15 min does NOT increment -> stays 129
    const secondBuyerView = await api('/products/p1', { token: buyerToken });
    assert.equal(secondBuyerView.data.product.views, 129);
  });

  it('#18 auto-expires past-due vouchers and includes productTitle on seller reviews', async () => {
    const buyerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'raditya@student.telkomuniversity.ac.id', password: 'password123' },
    });
    const buyerToken = buyerLogin.data.token;

    const pastIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    db.prepare(`
      INSERT INTO vouchers (id, user_id, code, discount_value, points_cost, status, expires_at, created_at)
      VALUES ('v_exp_1', 'u_raditya', 'PCEXPIRED1', 5000, 50, 'Aktif', ?, ?)
    `).run(pastIso, pastIso);

    const pts = await api('/points', { token: buyerToken });
    assert.equal(pts.status, 200);
    const expVoucher = pts.data.vouchers.find((v) => v.code === 'PCEXPIRED1');
    assert.equal(expVoucher.status, 'Kedaluwarsa');

    const store = await api('/sellers/s1');
    assert.equal(store.status, 200);
    assert.ok(store.data.reviews.some((r) => r.productTitle === 'Meja Belajar Lipat Kayu'));
  });

  it('#19 enforces report guards, blocks non-admins, and lets admin moderate reports & reply to tickets', async () => {
    const buyerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'raditya@student.telkomuniversity.ac.id', password: 'password123' },
    });
    const sellerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'alifmaulana@student.telkomuniversity.ac.id', password: 'password123' },
    });
    const adminLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'admin@telkomuniversity.ac.id', password: 'admin12345' },
    });

    const buyerToken = buyerLogin.data.token;
    const sellerToken = sellerLogin.data.token;
    const adminToken = adminLogin.data.token;
    assert.equal(adminLogin.data.user.isAdmin, true);

    // Non-admin blocked from /api/admin/overview -> 403
    const nonAdmin = await api('/admin/overview', { token: buyerToken });
    assert.equal(nonAdmin.status, 403);

    // Self-report blocked -> 400
    const selfReport = await api('/products/p1/report', {
      method: 'POST',
      token: sellerToken,
      body: { reason: 'Lainnya', detail: 'Test' },
    });
    assert.equal(selfReport.status, 400);

    // Buyer submits report on p6 & duplicate report is blocked -> 409
    const rep1 = await api('/products/p6/report', {
      method: 'POST',
      token: buyerToken,
      body: { reason: 'Indikasi penipuan', detail: 'Akun mencurigakan' },
    });
    assert.equal(rep1.status, 201);

    const repDup = await api('/products/p6/report', {
      method: 'POST',
      token: buyerToken,
      body: { reason: 'Harga tidak masuk akal' },
    });
    assert.equal(repDup.status, 409);

    // Buyer submits ticket
    const tFd = new FormData();
    tFd.append('type', 'Transaksi');
    tFd.append('ref', 'Keyboard Bluetooth Logitech K380');
    tFd.append('desc', 'Mohon bantuan admin untuk memeriksa iklan ini.');
    const tCreate = await api('/tickets', { method: 'POST', token: buyerToken, body: tFd });
    assert.equal(tCreate.status, 201);
    const ticketId = tCreate.data.ticket.id;

    // Admin views overview
    const ov = await api('/admin/overview', { token: adminToken });
    assert.equal(ov.status, 200);
    assert.ok(ov.data.stats.openReports >= 1);
    assert.ok(ov.data.stats.openTickets >= 1);

    // Admin replies & closes ticket -> buyer sees adminReply
    const tReply = await api(`/admin/tickets/${ticketId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'Selesai', adminReply: 'Sudah kami tindak lanjuti ya kak, terima kasih!' },
    });
    assert.equal(tReply.status, 200);

    const buyerTickets = await api('/tickets', { token: buyerToken });
    const myTicket = buyerTickets.data.tickets.find((t) => t.id === ticketId);
    assert.equal(myTicket.status, 'Selesai');
    assert.equal(myTicket.adminReply, 'Sudah kami tindak lanjuti ya kak, terima kasih!');

    // Admin takes down reported p6 -> product disappears from catalog & pending COD c2 on p6 is rejected
    const takedown = await api(`/admin/reports/${rep1.data.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { action: 'takedown', adminNote: 'Terbukti melanggar aturan' },
    });
    assert.equal(takedown.status, 200);
    assert.equal(takedown.data.status, 'Ditindak');

    const p6After = await api('/products/p6');
    assert.equal(p6After.status, 404);
  });
});
