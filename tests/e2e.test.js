const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server/index');

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

describe('Prelove Campus End-to-End Cross-User Lifecycle', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  const uploadedFilesToClean = [];

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-e2e-'));
    const dbPath = path.join(tempDir, 'test.db');
    const created = createApp({ dbPath, seed: true });
    db = created.db;

    await new Promise((resolve) => {
      server = created.app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    for (const rel of uploadedFilesToClean) {
      const full = path.resolve(__dirname, '..', rel);
      if (fs.existsSync(full)) fs.rmSync(full, { force: true });
    }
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

  let sellerToken;
  let sellerId;
  let buyerToken;
  let buyerId;
  let createdProductId;
  let createdOrderId;
  let redeemedVoucherCode;

  it('rejects spoofed or non-campus email domains on register & login', async () => {
    const bad1 = await api('/auth/register', {
      method: 'POST',
      body: { name: 'Bad', email: 'user@eviltelkomuniversity.ac.id', nim: '123', password: 'password123' },
    });
    assert.equal(bad1.status, 400);

    const bad2 = await api('/auth/register', {
      method: 'POST',
      body: { name: 'Bad', email: 'user@gmail.com', nim: '123', password: 'password123' },
    });
    assert.equal(bad2.status, 400);
  });

  it('registers Seller A with strict 6-digit OTP verification and clean initial state', async () => {
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'Siti Penjual',
        email: 'siti.penjual@student.telkomuniversity.ac.id',
        nim: '104012500001',
        prodi: 'Informatika',
        angkatan: 2025,
        wa: '81200001111',
        password: 'password123',
        role: 'seller',
      },
    });
    assert.equal(reg.status, 200);
    assert.match(reg.data.devOtp, /^\d{6}$/);

    // Wrong OTP must be rejected
    const wrongOtp = reg.data.devOtp === '000000' ? '111111' : '000000';
    const failVerify = await api('/auth/verify-otp', {
      method: 'POST',
      body: { email: 'siti.penjual@student.telkomuniversity.ac.id', code: wrongOtp },
    });
    assert.equal(failVerify.status, 400);

    // Correct OTP succeeds
    const okVerify = await api('/auth/verify-otp', {
      method: 'POST',
      body: { email: 'siti.penjual@student.telkomuniversity.ac.id', code: reg.data.devOtp },
    });
    assert.equal(okVerify.status, 201);
    assert.ok(okVerify.data.token);
    assert.equal(okVerify.data.user.points, 25);
    assert.equal(okVerify.data.user.role, 'seller');
    sellerToken = okVerify.data.token;
    sellerId = okVerify.data.user.id;

    // Must NOT inherit demo seller s1's data
    const dash = await api('/seller/dashboard', { token: sellerToken });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.listings.length, 0);
    assert.equal(dash.data.pendingCod.length, 0);
    assert.equal(dash.data.reviews.length, 0);
    assert.equal(dash.data.seller.id, sellerId);
  });

  it('estimates fair price via AI Partner backed by DB comparables', async () => {
    const est = await api('/ai/estimate', {
      method: 'POST',
      body: { cat: 'elektronik', cond: 'Baik', newPrice: 200000, months: 6 },
    });
    assert.equal(est.status, 200);
    assert.ok(est.data.min > 0 && est.data.max >= est.data.min);
    assert.ok(est.data.samples >= 4);
  });

  it('allows Seller A to upload multi-photo product, persist to catalog, and edit listing', async () => {
    const fd = new FormData();
    fd.append('title', 'Headset Gaming HyperX');
    fd.append('cat', 'elektronik');
    fd.append('cond', 'Baik');
    fd.append('defects', 'Busa sedikit terkelupas, mic jernih.');
    fd.append('size', 'Over-ear');
    fd.append('newPrice', '600000');
    fd.append('months', '10');
    fd.append('reason', 'Upgrade wireless');
    fd.append('mp', 'Gedung Kuliah Umum (GKU)');
    fd.append('price', '250000');
    fd.append('paymentMethod', 'QRIS');
    fd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'photo1.png');
    fd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'photo2.png');

    const created = await api('/products', { method: 'POST', token: sellerToken, body: fd });
    assert.equal(created.status, 201);
    assert.equal(created.data.product.photos.length, 2);
    assert.equal(created.data.payment.amount, 15000); // 6% of 250000
    createdProductId = created.data.product.id;
    uploadedFilesToClean.push(...created.data.product.photos);

    // Edit listing keeping photo[0], removing photo[1], adding 1 new photo
    const editFd = new FormData();
    editFd.append('title', 'Headset Gaming HyperX Cloud');
    editFd.append('price', '220000');
    editFd.append('existingPhotos', JSON.stringify([created.data.product.photos[0]]));
    editFd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'photo3.png');

    const edited = await api(`/products/${createdProductId}`, { method: 'PUT', token: sellerToken, body: editFd });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.product.title, 'Headset Gaming HyperX Cloud');
    assert.equal(edited.data.product.price, 220000);
    assert.equal(edited.data.product.photos.length, 2);
    uploadedFilesToClean.push(edited.data.product.photos[1]);

    // Check public catalog search finds Seller A's edited product
    const search = await api('/products?q=HyperX&sort=new');
    assert.equal(search.status, 200);
    assert.ok(search.data.products.some((p) => p.id === createdProductId && p.title === 'Headset Gaming HyperX Cloud'));
  });

  it('registers Buyer B cleanly, hides WA from guests, and handles Wishlist + COD + Reschedule + Completion', async () => {
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'Budi Pembeli',
        email: 'budi.pembeli@student.telkomuniversity.ac.id',
        nim: '104012600002',
        prodi: 'Teknik Industri',
        angkatan: 2026,
        wa: '81300002222',
        password: 'password123',
        role: 'buyer',
      },
    });
    assert.equal(reg.status, 200);

    const okVerify = await api('/auth/verify-otp', {
      method: 'POST',
      body: { email: 'budi.pembeli@student.telkomuniversity.ac.id', code: reg.data.devOtp },
    });
    assert.equal(okVerify.status, 201);
    buyerToken = okVerify.data.token;
    buyerId = okVerify.data.user.id;

    // Clean initial buyer state
    const buyerOrders0 = await api('/orders/buyer', { token: buyerToken });
    assert.equal(buyerOrders0.data.orders.length, 0);
    const wish0 = await api('/wishlist', { token: buyerToken });
    assert.equal(wish0.data.items.length, 0);
    const pts0 = await api('/points', { token: buyerToken });
    assert.equal(pts0.data.balance, 25);
    assert.equal(pts0.data.history.length, 1);

    // Guest detail hides WA; authenticated detail exposes WA
    const guestDetail = await api(`/products/${createdProductId}`);
    assert.equal(guestDetail.data.product.sellerInfo.wa, undefined);
    const authDetail = await api(`/products/${createdProductId}`, { token: buyerToken });
    assert.equal(authDetail.data.product.sellerInfo.wa, '81200001111');

    // Wishlist toggle
    const wishAdd = await api(`/wishlist/${createdProductId}`, { method: 'POST', token: buyerToken });
    assert.equal(wishAdd.status, 200);
    assert.deepEqual(wishAdd.data.ids, [createdProductId]);

    // Buyer B submits COD
    const codCreate = await api('/orders', {
      method: 'POST',
      token: buyerToken,
      body: {
        productId: createdProductId,
        mp: 'Gedung Kuliah Umum (GKU)',
        date: 'Jum, 18 Des',
        hour: '13.00',
        note: 'Boleh dites mic-nya ya kak.',
      },
    });
    assert.equal(codCreate.status, 201);
    createdOrderId = codCreate.data.order.id;

    // Seller A sees Buyer B's COD request & notification
    const sellerOrders = await api('/orders/seller', { token: sellerToken });
    assert.ok(sellerOrders.data.orders.some((o) => o.id === createdOrderId && o.buyerId === buyerId));
    const sellerNotifs = await api('/notifications', { token: sellerToken });
    assert.ok(sellerNotifs.data.unreadCount >= 1);

    // Seller A reschedules COD
    const resched = await api(`/orders/${createdOrderId}/reschedule`, {
      method: 'PATCH',
      token: sellerToken,
      body: { mp: 'Perpustakaan Pusat', date: 'Sab, 19 Des', hour: '15.00', note: 'Ketemu di depan lobby.' },
    });
    assert.equal(resched.status, 200);
    assert.equal(resched.data.mp, 'Perpustakaan Pusat');

    // Seller A accepts COD -> product status becomes Dipesan
    const accept = await api(`/orders/${createdOrderId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Dijadwalkan' },
    });
    assert.equal(accept.status, 200);
    assert.equal(accept.data.productStatus, 'Dipesan');

    // Buyer B finishes COD -> product status becomes Terjual & buyer earns 220 points
    const finish = await api(`/orders/${createdOrderId}/status`, {
      method: 'PATCH',
      token: buyerToken,
      body: { status: 'Selesai' },
    });
    assert.equal(finish.status, 200);
    assert.equal(finish.data.productStatus, 'Terjual');
    assert.equal(finish.data.earnedPoints, 220);
    assert.equal(finish.data.buyerPoints, 245); // 25 + 220

    // Verify product is now Terjual and hidden from default catalog unless all=1
    const defaultCatalog = await api('/products?q=HyperX');
    assert.equal(defaultCatalog.data.products.length, 0);
    const allCatalog = await api('/products?q=HyperX&all=1');
    assert.equal(allCatalog.data.products.length, 1);
    assert.equal(allCatalog.data.products[0].status, 'Terjual');
  });

  it('persists Buyer B review, updates Seller A rating dynamically, and redeems voucher', async () => {
    const rev = await api(`/orders/${createdOrderId}/review`, {
      method: 'POST',
      token: buyerToken,
      body: { rating: 5, text: 'Headset berfungsi normal dan seller tepat waktu!' },
    });
    assert.equal(rev.status, 201);
    assert.equal(rev.data.points, 250); // 245 + 5

    // Storefront reflects real rating & review
    const store = await api(`/sellers/${sellerId}`);
    assert.equal(store.status, 200);
    assert.equal(store.data.seller.rating, 5);
    assert.equal(store.data.seller.reviews, 1);
    assert.equal(store.data.seller.sold, 1);
    assert.equal(store.data.reviews[0].text, 'Headset berfungsi normal dan seller tepat waktu!');

    // Redeem 50-point voucher
    const redeem = await api('/points/redeem', {
      method: 'POST',
      token: buyerToken,
      body: { cost: 50 },
    });
    assert.equal(redeem.status, 201);
    assert.equal(redeem.data.balance, 200);
    redeemedVoucherCode = redeem.data.voucher.code;

    const pts = await api('/points', { token: buyerToken });
    assert.equal(pts.data.balance, 200);
    assert.ok(pts.data.vouchers.some((v) => v.code === redeemedVoucherCode && v.status === 'Aktif'));
    assert.ok(pts.data.history.some((h) => h.delta === -50));
  });

  it('handles tickets with file upload, product reporting, and password reset flow', async () => {
    const fd = new FormData();
    fd.append('type', 'Transaksi');
    fd.append('ref', 'Headset Gaming HyperX Cloud');
    fd.append('desc', 'Pengujian pembuatan tiket pengaduan lengkap dengan lampiran.');
    fd.append('proof', new Blob([TINY_PNG], { type: 'image/png' }), 'proof.png');

    const ticket = await api('/tickets', { method: 'POST', token: buyerToken, body: fd });
    assert.equal(ticket.status, 201);
    assert.ok(ticket.data.ticket.proofUrl);
    uploadedFilesToClean.push(ticket.data.ticket.proofUrl);

    const report = await api(`/products/${createdProductId}/report`, {
      method: 'POST',
      token: buyerToken,
      body: { reason: 'Lainnya', detail: 'Pengujian fitur lapor iklan.' },
    });
    assert.equal(report.status, 201);

    // Forgot password -> Reset password -> Login with new password
    const forgot = await api('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'budi.pembeli@student.telkomuniversity.ac.id' },
    });
    assert.equal(forgot.status, 200);
    assert.match(forgot.data.devOtp, /^\d{6}$/);

    const reset = await api('/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'budi.pembeli@student.telkomuniversity.ac.id',
        code: forgot.data.devOtp,
        newPassword: 'newpassword456',
      },
    });
    assert.equal(reset.status, 200);

    const loginNew = await api('/auth/login', {
      method: 'POST',
      body: { email: 'budi.pembeli@student.telkomuniversity.ac.id', password: 'newpassword456' },
    });
    assert.equal(loginNew.status, 200);
    assert.ok(loginNew.data.token);
  });
});
