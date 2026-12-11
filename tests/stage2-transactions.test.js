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

describe('Tahap 2 — Integritas Transaksi COD, Stok, Snapshot Harga & Biaya Listing', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  let uploadsDir;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prelove-tx-'));
    uploadsDir = path.join(tempDir, 'uploads');
    const created = createApp({
      dbPath: path.join(tempDir, 'tx.db'),
      uploadsDir,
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

  async function registerUser(name, email, role) {
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        name,
        email,
        nim: '104012500321',
        prodi: 'Informatika',
        angkatan: 2025,
        wa: '81234567899',
        password: 'password123',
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

  async function createProduct(token, title, price) {
    const fd = new FormData();
    fd.append('title', title);
    fd.append('cat', 'elektronik');
    fd.append('cond', 'Baik');
    fd.append('defects', 'Tidak ada minus');
    fd.append('mp', 'Gedung Kuliah Umum (GKU)');
    fd.append('price', String(price));
    fd.append('paymentMethod', 'QRIS');
    fd.append('photos', new Blob([TINY_PNG], { type: 'image/png' }), 'item.png');
    return api('/products', { method: 'POST', token, body: fd });
  }

  let sellerToken;
  let buyer1Token;
  let buyer2Token;

  it('sets up Seller, Buyer 1, and Buyer 2 accounts cleanly', async () => {
    sellerToken = (await registerUser('Seller TX', 'seller.tx@student.telkomuniversity.ac.id', 'seller')).token;
    buyer1Token = (await registerUser('Buyer Satu', 'buyer1.tx@student.telkomuniversity.ac.id', 'buyer')).token;
    buyer2Token = (await registerUser('Buyer Dua', 'buyer2.tx@student.telkomuniversity.ac.id', 'buyer')).token;

    // Give Buyer 2 points & redeem a voucher so we can test auto-restore on competing rejection
    db.prepare('UPDATE users SET points = 100 WHERE email = ?').run('buyer2.tx@student.telkomuniversity.ac.id');
  });

  it('#10 records listing payment ref, requires 402 top-up on price increase, and records top-up payment', async () => {
    const created = await createProduct(sellerToken, 'Speaker Bluetooth Mini', 20000);
    assert.equal(created.status, 201);
    assert.match(created.data.payment.paymentRef, /^QRIS-\d{6}$/);
    const prodId = created.data.product.id;

    // Increase price from 20,000 (fee 1,000) -> 200,000 (fee 12,000) without paymentMethod -> 402
    const editNoPay = new FormData();
    editNoPay.append('price', '200000');
    const res402 = await api(`/products/${prodId}`, { method: 'PUT', token: sellerToken, body: editNoPay });
    assert.equal(res402.status, 402);
    assert.equal(res402.data.topUpRequired, true);
    assert.equal(res402.data.topUpFee, 11000);

    // Retry with paymentMethod -> 200 and records second payment
    const editWithPay = new FormData();
    editWithPay.append('price', '200000');
    editWithPay.append('paymentMethod', 'GoPay');
    const res200 = await api(`/products/${prodId}`, { method: 'PUT', token: sellerToken, body: editWithPay });
    assert.equal(res200.status, 200);
    assert.equal(res200.data.topUpPayment.amount, 11000);
    assert.match(res200.data.topUpPayment.paymentRef, /^GOPAY-\d{6}$/);

    const paymentsRes = await api('/seller/payments', { token: sellerToken });
    assert.equal(paymentsRes.status, 200);
    assert.equal(paymentsRes.data.payments.length, 2);
  });

  it('#12, #13, #14, #15 enforce duplicate guard, competing reject, price snapshot, 2-way reschedule, PIN handover & seller cancel', async () => {
    const created = await createProduct(sellerToken, 'Kamera Pocket Sony', 300000);
    const prodId = created.data.product.id;

    // Buyer 2 redeems 50-point voucher (Rp5,000)
    const redeem = await api('/points/redeem', { method: 'POST', token: buyer2Token, body: { cost: 50 } });
    assert.equal(redeem.status, 201);
    const b2Voucher = redeem.data.voucher.code;

    // Buyer 1 submits COD
    const cod1 = await api('/orders', {
      method: 'POST',
      token: buyer1Token,
      body: {
        productId: prodId,
        mp: 'Gedung Kuliah Umum (GKU)',
        date: 'Kam, 18 Des',
        hour: '10.00',
        note: 'Bawa baterai cadangan ya kak.',
      },
    });
    assert.equal(cod1.status, 201);
    assert.equal(cod1.data.order.productPrice, 300000);
    const order1Id = cod1.data.order.id;

    // Duplicate COD by same Buyer 1 -> 409
    const dupCod = await api('/orders', {
      method: 'POST',
      token: buyer1Token,
      body: { productId: prodId, mp: 'Gedung Kuliah Umum (GKU)', date: 'Jum, 19 Des', hour: '12.00' },
    });
    assert.equal(dupCod.status, 409);

    // Buyer 2 submits competing COD using voucher
    const cod2 = await api('/orders', {
      method: 'POST',
      token: buyer2Token,
      body: {
        productId: prodId,
        mp: 'Perpustakaan Pusat',
        date: 'Jum, 19 Des',
        hour: '13.00',
        voucherCode: b2Voucher,
      },
    });
    assert.equal(cod2.status, 201);
    assert.equal(cod2.data.order.discountAmount, 5000);
    assert.equal(cod2.data.order.finalPrice, 295000);
    const order2Id = cod2.data.order.id;

    // #15 Price snapshot: Seller lowers price to 250,000 while orders are Menunggu konfirmasi
    const lowerFd = new FormData();
    lowerFd.append('price', '250000');
    const lowerRes = await api(`/products/${prodId}`, { method: 'PUT', token: sellerToken, body: lowerFd });
    assert.equal(lowerRes.status, 200);

    const b1OrdersSnap = await api('/orders/buyer', { token: buyer1Token });
    const o1Snap = b1OrdersSnap.data.orders.find((o) => o.id === order1Id);
    assert.equal(o1Snap.productPrice, 300000); // Locked at agreed_price!

    // #13 Two-way reschedule: Seller proposes new time -> buyer note preserved, sellerNote set, pending_buyer
    const resched1 = await api(`/orders/${order1Id}/reschedule`, {
      method: 'PATCH',
      token: sellerToken,
      body: { mp: 'Perpustakaan Pusat', date: 'Sab, 20 Des', hour: '15.00', note: 'Di lobby perpus ya.' },
    });
    assert.equal(resched1.status, 200);
    assert.equal(resched1.data.note, 'Bawa baterai cadangan ya kak.');
    assert.equal(resched1.data.sellerNote, 'Di lobby perpus ya.');
    assert.equal(resched1.data.rescheduleStatus, 'pending_buyer');

    // Buyer counters reschedule -> pending_seller
    const resched2 = await api(`/orders/${order1Id}/reschedule`, {
      method: 'PATCH',
      token: buyer1Token,
      body: { mp: 'Danau Kampus', date: 'Min, 21 Des', hour: '16.30', note: 'Saya bisa jam 16.30 di Danau.' },
    });
    assert.equal(resched2.status, 200);
    assert.equal(resched2.data.rescheduleStatus, 'pending_seller');

    // Seller confirms buyer's proposed schedule -> accepted
    const confirmSched = await api(`/orders/${order1Id}/confirm-schedule`, { method: 'POST', token: sellerToken });
    assert.equal(confirmSched.status, 200);
    assert.equal(confirmSched.data.rescheduleStatus, 'accepted');

    // #12 Seller accepts Buyer 1 -> product becomes Dipesan, Buyer 2 auto-rejected & voucher restored to Aktif
    const accept1 = await api(`/orders/${order1Id}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Dijadwalkan' },
    });
    assert.equal(accept1.status, 200);
    assert.equal(accept1.data.productStatus, 'Dipesan');

    const b2Orders = await api('/orders/buyer', { token: buyer2Token });
    assert.equal(b2Orders.data.orders.find((o) => o.id === order2Id).status, 'Ditolak');
    const b2Pts = await api('/points', { token: buyer2Token });
    assert.equal(b2Pts.data.vouchers.find((v) => v.code === b2Voucher).status, 'Aktif');

    // #11 Status override, price edit, and delete are all blocked (409) during active Dijadwalkan order
    const lockStatus = await api(`/products/${prodId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Tersedia' },
    });
    assert.equal(lockStatus.status, 409);

    const lockPriceFd = new FormData();
    lockPriceFd.append('price', '260000');
    const lockPrice = await api(`/products/${prodId}`, { method: 'PUT', token: sellerToken, body: lockPriceFd });
    assert.equal(lockPrice.status, 409);

    const lockDel = await api(`/products/${prodId}`, { method: 'DELETE', token: sellerToken });
    assert.equal(lockDel.status, 409);

    // #14 Seller cancels Dijadwalkan order (e.g. buyer ghosted) -> product returns to Tersedia
    const sellerCancel = await api(`/orders/${order1Id}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Dibatalkan', cancelReason: 'Pembeli tidak hadir di meeting point' },
    });
    assert.equal(sellerCancel.status, 200);

    const prodAfterCancel = await api(`/products/${prodId}`);
    assert.equal(prodAfterCancel.data.product.status, 'Tersedia');

    // Now Buyer 2 applies voucher again and Seller accepts
    const cod2Retry = await api('/orders', {
      method: 'POST',
      token: buyer2Token,
      body: { productId: prodId, mp: 'Perpustakaan Pusat', date: 'Sen, 22 Des', hour: '10.00', voucherCode: b2Voucher },
    });
    assert.equal(cod2Retry.status, 201);
    const order2RetryId = cod2Retry.data.order.id;

    const accept2 = await api(`/orders/${order2RetryId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Dijadwalkan' },
    });
    assert.equal(accept2.status, 200);

    // #14 Buyer sees 4-digit handoverCode; Seller does NOT see handoverCode
    const sellerSee = await api('/orders/seller', { token: sellerToken });
    const sOrd = sellerSee.data.orders.find((o) => o.id === order2RetryId);
    assert.equal(sOrd.handoverCode, undefined);

    const buyerSee = await api('/orders/buyer', { token: buyer2Token });
    const bOrd = buyerSee.data.orders.find((o) => o.id === order2RetryId);
    assert.match(bOrd.handoverCode, /^\d{4}$/);

    // Seller completing without/with wrong PIN fails (400)
    const wrongPin = bOrd.handoverCode === '1234' ? '5678' : '1234';
    const failPin = await api(`/orders/${order2RetryId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Selesai', handoverCode: wrongPin },
    });
    assert.equal(failPin.status, 400);

    // Seller completing with right PIN succeeds (200)
    const okPin = await api(`/orders/${order2RetryId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Selesai', handoverCode: bOrd.handoverCode },
    });
    assert.equal(okPin.status, 200);
    assert.equal(okPin.data.productStatus, 'Terjual');
    assert.equal(okPin.data.earnedPoints, 245); // (250,000 - 5,000) / 1,000

    // #11 Trying to revert status of sold product -> 409
    const revertSold = await api(`/products/${prodId}/status`, {
      method: 'PATCH',
      token: sellerToken,
      body: { status: 'Tersedia' },
    });
    assert.equal(revertSold.status, 409);

    // #11 Deleting product with Selesai order -> softDeleted, hidden from catalog, preserved in buyer orders
    const softDel = await api(`/products/${prodId}`, { method: 'DELETE', token: sellerToken });
    assert.equal(softDel.status, 200);
    assert.equal(softDel.data.softDeleted, true);

    const prod404 = await api(`/products/${prodId}`);
    assert.equal(prod404.status, 404);

    const buyerHistory = await api('/orders/buyer', { token: buyer2Token });
    const preserved = buyerHistory.data.orders.find((o) => o.id === order2RetryId);
    assert.ok(preserved);
    assert.equal(preserved.productDeleted, true);
    assert.equal(preserved.status, 'Selesai');
  });
});
