// Prelove Campus — prototipe frontend (tanpa backend).
// Routing berbasis hash, state disimpan sementara di localStorage.

const CAMPUS_DOMAIN = 'telkomuniversity.ac.id';
const MY_SELLER_ID = 's1'; // akun seller demo dipetakan ke seller s1

/* ================= Storage ================= */
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('pc_' + key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('pc_' + key, JSON.stringify(value)); } catch { /* abaikan */ }
  },
  remove(key) {
    try { localStorage.removeItem('pc_' + key); } catch { /* abaikan */ }
  },
};

const state = {
  user: store.get('user', null),
  wish: store.get('wish', ['p3', 'p9']),
  orders: store.get('orders', [
    { id: 'o1', product: 'p4', mp: 'Perpustakaan Pusat', time: 'Sen, 3 Nov · 14.00', note: '', status: 'Selesai', reviewed: false },
    { id: 'o2', product: 'p7', mp: 'Gedung Kuliah Umum (GKU)', time: 'Kam, 13 Nov · 11.00', note: 'Saya pakai jaket hijau.', status: 'Dijadwalkan', reviewed: false },
  ]),
  added: store.get('added', []),
  cod: store.get('cod', INCOMING_COD),
  statusOverride: store.get('status', {}),
  removed: store.get('removed', []),
  tickets: store.get('tickets', []),
  ui: { menuOpen: false, filtersOpen: false, regStep: 1, regRole: 'buyer', loginRole: 'buyer', photos: [], sellCond: '', aiResult: null },
};

function save() {
  store.set('wish', state.wish);
  store.set('orders', state.orders);
  store.set('added', state.added);
  store.set('cod', state.cod);
  store.set('status', state.statusOverride);
  store.set('removed', state.removed);
  store.set('tickets', state.tickets);
  if (state.user) store.set('user', state.user); else store.remove('user');
}

/* ================= Helpers ================= */
const $ = (sel) => document.querySelector(sel);
const rp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;
const initials = (name) => name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
const isSeller = () => state.user?.role === 'seller';
const isBuyer = () => state.user?.role === 'buyer';

function allProducts() {
  return [...state.added, ...PRODUCTS]
    .filter((p) => !state.removed.includes(p.id))
    .map((p) => (state.statusOverride[p.id] ? { ...p, status: state.statusOverride[p.id] } : p));
}
const productById = (id) => allProducts().find((p) => p.id === id);

function seller(id) {
  const s = SELLERS[id];
  if (id === MY_SELLER_ID && isSeller()) return { ...s, name: state.user.name, prodi: state.user.prodi || s.prodi };
  return s;
}

// Biaya listing 5%–7% sesuai harga jual (lihat BMC: Revenue Stream)
function listingFee(price) {
  const rate = price < 100000 ? 0.05 : price <= 500000 ? 0.06 : 0.07;
  return { rate, fee: Math.round(price * rate) };
}

// Simulasi AI Partner: estimasi kisaran harga wajar dari harga baru, kondisi, dan lama pakai
function aiEstimate({ newPrice, cond, months }) {
  const base = { 'Seperti Baru': 0.62, 'Baik': 0.5, 'Cukup Baik': 0.36 }[cond] ?? 0.45;
  const age = Math.min(0.12, Math.max(0, (months - 6) * 0.006));
  const mid = newPrice * (base - age);
  const round = (n) => Math.max(5000, Math.round(n / 5000) * 5000);
  return { min: round(mid * 0.9), max: round(mid * 1.1), mid: round(mid) };
}

function priceVerdict(p) {
  if (p.price < p.aiMin) return { label: 'Di bawah pasaran', cls: 'badge-green', icon: 'trending-down' };
  if (p.price > p.aiMax) return { label: 'Di atas pasaran', cls: 'badge-warn', icon: 'trending-up' };
  return { label: 'Harga wajar', cls: 'badge-ai', icon: 'sparkles' };
}

// Foto barang bila ada, kalau tidak ikon kategori
function productVisual(p) {
  return p.photo ? `<img src="${p.photo}" alt="${esc(p.title)}" loading="lazy">` : icon(p.icon || catOf(p.cat).icon);
}

function statusBadge(status) {
  const map = {
    'Tersedia': 'badge-green', 'Dipesan': 'badge-warn', 'Terjual': 'badge-danger',
    'Menunggu': 'badge-warn', 'Menunggu konfirmasi': 'badge-warn', 'Dijadwalkan': 'badge-ai', 'Selesai': 'badge-green', 'Dibatalkan': 'badge-danger', 'Ditolak': 'badge-danger',
    'Diproses': 'badge-ai',
  };
  return `<span class="badge ${map[status] || ''}">${esc(status)}</span>`;
}

function stars(rating, count) {
  return `<span class="stars">${icon('star')} ${rating.toFixed(1)}</span>${count != null ? ` <span class="muted">(${count})</span>` : ''}`;
}

function toast(msg, ic = 'check-circle-2') {
  const t = $('#toast');
  t.innerHTML = icon(ic) + `<span>${msg}</span>`;
  t.hidden = false;
  refreshIcons();
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2600);
}

function openModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  refreshIcons();
}
function closeModal() { $('#modal').hidden = true; }

function refreshIcons() { if (window.lucide) lucide.createIcons(); }

function go(path) { location.hash = path; }

/* ================= Router ================= */
function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs || '') };
}

const routes = {
  '': renderHome,
  login: renderLogin,
  daftar: renderRegister,
  katalog: renderCatalog,
  produk: renderDetail,
  toko: renderStore,
  wishlist: () => guard('buyer', renderWishlist),
  pesanan: () => guard('buyer', renderOrders),
  poin: () => guard('buyer', renderPoints),
  profil: () => guard(null, renderProfile),
  pengaduan: () => guard(null, renderComplaint),
  seller: () => guard('seller', renderSellerRoute),
};

function guard(role, fn) {
  if (!state.user) {
    return `<div class="container page"><div class="card empty">
      <div class="ic-circle">${icon('lock')}</div>
      <h3>Masuk dulu, yuk</h3><p class="mt-1">Halaman ini khusus mahasiswa yang sudah masuk dengan email kampus.</p>
      <div class="row mt-3" style="justify-content:center"><a class="btn btn-primary" href="#/login">Masuk</a><a class="btn" href="#/daftar">Daftar</a></div>
    </div></div>`;
  }
  if (role && state.user.role !== role) {
    const label = role === 'seller' ? 'Penjual' : 'Pembeli';
    return `<div class="container page"><div class="card empty">
      <div class="ic-circle">${icon('repeat')}</div>
      <h3>Halaman ini untuk mode ${label}</h3><p class="mt-1">Anda sedang di mode ${isSeller() ? 'Penjual' : 'Pembeli'}. Satu akun bisa beralih kapan saja.</p>
      <div class="row mt-3" style="justify-content:center"><button class="btn btn-primary" onclick="App.switchRole('${role}', true)">Beralih ke mode ${label}</button></div>
    </div></div>`;
  }
  const { parts, query } = parseHash();
  return fn(parts, query);
}

function render() {
  const { parts, query } = parseHash();
  const handler = routes[parts[0] || ''] || renderNotFound;
  const isAuth = parts[0] === 'login' || parts[0] === 'daftar';
  state.ui.menuOpen = false;
  $('#topbar').innerHTML = renderTopbar(parts);
  $('#app').innerHTML = handler(parts, query);
  $('#footer').innerHTML = isAuth ? '' : renderFooter();
  $('#footer').hidden = isAuth;
  $('#bottomNav').innerHTML = renderBottomNav(parts);
  refreshIcons();
  window.scrollTo(0, 0);
  afterRender(parts);
}

function afterRender(parts) {
  if (parts[0] === 'seller' && parts[1] === 'jual') updateFee();
}

/* ================= Layout ================= */
function navLinksFor(parts) {
  const cur = parts.join('/');
  let links;
  if (!state.user) links = [['', 'Beranda'], ['katalog', 'Katalog'], ['', 'Cara Kerja', "javascript:App.scrollTo('cara-kerja')"]];
  else if (isSeller()) links = [['seller', 'Dashboard'], ['seller/listing', 'Listing Saya'], ['seller/cod', 'Permintaan COD'], ['katalog', 'Katalog']];
  else links = [['', 'Beranda'], ['katalog', 'Katalog'], ['pesanan', 'Pesanan'], ['poin', 'Poin']];
  return links.map(([p, label, href]) => `<a href="${href || '#/' + p}" class="${!href && cur === p ? 'active' : ''}">${label}</a>`).join('');
}

function renderTopbar(parts) {
  const u = state.user;
  const q = parts[0] === 'katalog' ? parseHash().query.get('q') || '' : '';
  const right = u
    ? `${isSeller()
        ? `<a class="btn btn-accent btn-sm hide-sm" href="#/seller/jual">${icon('plus')} Jual Barang</a>`
        : `<a class="icon-btn hide-sm" href="#/wishlist" title="Wishlist">${icon('heart')}</a>`}
       <button class="icon-btn hide-sm" title="Notifikasi" onclick="App.notifications()">${icon('bell')}<span class="dot"></span></button>
       <div class="user-menu">
         <button class="user-menu-btn" onclick="App.toggleMenu(event)">
           <span class="avatar ${isSeller() ? 'alt' : ''}">${initials(u.name)}</span>
         </button>
         <div class="dropdown" id="userDropdown" hidden>
           <div class="dropdown-head">
             <div class="row"><strong>${esc(u.name)}</strong><span class="verified">${icon('badge-check')}</span></div>
             <div class="small muted">${esc(u.email)}</div>
             <span class="role-pill ${isSeller() ? 'role-seller' : 'role-buyer'} mt-1">${icon(isSeller() ? 'store' : 'shopping-bag')} Mode ${isSeller() ? 'Penjual' : 'Pembeli'}</span>
           </div>
           <button class="dd-item" onclick="App.switchRole('${isSeller() ? 'buyer' : 'seller'}')">${icon('repeat')} Beralih ke mode ${isSeller() ? 'Pembeli' : 'Penjual'}</button>
           <a href="#/profil">${icon('user')} Profil Saya</a>
           ${isSeller() ? `<a href="#/toko/${MY_SELLER_ID}">${icon('store')} Lihat Toko Saya</a>` : `<a href="#/poin">${icon('gift')} Poin Loyalitas</a>`}
           <a href="#/pengaduan">${icon('life-buoy')} Pusat Pengaduan</a>
           <button class="dd-item btn-danger" onclick="App.logout()">${icon('log-out')} Keluar</button>
         </div>
       </div>`
    : `<a class="btn btn-ghost btn-sm hide-sm" href="#/login">Masuk</a><a class="btn btn-primary btn-sm" href="#/daftar">Daftar</a>`;

  return `<div class="container topbar-inner">
    <a class="logo" href="${isSeller() ? '#/seller' : '#/'}"><span class="logo-mark">${icon('recycle')}</span><span>Prelove<em>Campus</em></span></a>
    <form class="search" onsubmit="App.search(event)">
      ${icon('search')}<input name="q" placeholder="Cari jaket, meja lipat, kalkulator…" value="${esc(q)}" />
    </form>
    <nav class="nav-links">${navLinksFor(parts)}</nav>
    <div class="top-actions">${right}</div>
  </div>`;
}

function renderBottomNav(parts) {
  const cur = parts.join('/');
  let items;
  if (!state.user) items = [['', 'home', 'Beranda'], ['katalog', 'layout-grid', 'Katalog'], ['login', 'log-in', 'Masuk']];
  else if (isSeller()) items = [['seller', 'layout-dashboard', 'Dashboard'], ['seller/listing', 'package', 'Listing'], ['seller/jual', 'plus-circle', 'Jual'], ['seller/cod', 'handshake', 'COD'], ['profil', 'user', 'Akun']];
  else items = [['', 'home', 'Beranda'], ['katalog', 'layout-grid', 'Katalog'], ['wishlist', 'heart', 'Wishlist'], ['pesanan', 'receipt', 'Pesanan'], ['profil', 'user', 'Akun']];
  return items.map(([p, ic, label]) => `<a href="#/${p}" class="${cur === p ? 'active' : ''}">${icon(ic)}${label}</a>`).join('');
}

function renderFooter() {
  return `<div class="container">
    <div class="footer-grid">
      <div class="stack" style="gap:10px">
        <a class="logo" href="#/"><span class="logo-mark">${icon('recycle')}</span><span>Prelove<em>Campus</em></span></a>
        <p class="muted small" style="max-width:320px">Marketplace barang preloved khusus mahasiswa. Pakai lagi barang yang masih layak, hemat uang saku, kurangi sampah.</p>
      </div>
      <div><h5>Jelajahi</h5><ul><li><a href="#/katalog">Katalog</a></li><li><a href="#/katalog?cat=kost">Perlengkapan Kost</a></li><li><a href="#/katalog?cat=elektronik">Elektronik</a></li></ul></div>
      <div><h5>Bantuan</h5><ul><li><a href="#/pengaduan">Pusat Pengaduan</a></li><li><a href="javascript:App.scrollTo('cara-kerja')">Cara Kerja</a></li><li><a href="javascript:App.scrollTo('meeting-point')">Meeting Point</a></li></ul></div>
      <div><h5>Kontak</h5><ul><li class="muted">admin@prelovecampus.id</li><li class="muted">Respons maks. 1×24 jam</li></ul></div>
    </div>
    <div class="footer-bottom"><span>© 2026 Prelove Campus · Kelompok 7</span><span>Prototipe UI — data bersifat contoh · <a href="img/CREDITS.md" target="_blank" rel="noopener" style="text-decoration:underline">Kredit foto</a></span></div>
  </div>`;
}

/* ================= Komponen ================= */
function productCard(p) {
  const s = seller(p.seller);
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const wished = state.wish.includes(p.id);
  return `<a class="p-card" href="#/produk/${p.id}">
    <div class="p-thumb ${p.status === 'Terjual' ? 'sold' : ''}" style="background:${c.color}">
      ${productVisual(p)}
      <div class="tl">
        ${p.ad ? `<span class="badge badge-accent">${icon('zap')} Unggulan</span>` : ''}
        ${p.status !== 'Tersedia' ? statusBadge(p.status) : ''}
      </div>
      ${!isSeller() ? `<button class="wish ${wished ? 'on' : ''}" onclick="App.toggleWish(event,'${p.id}')" aria-label="Simpan">${icon('heart')}</button>` : ''}
    </div>
    <div class="p-body">
      <div class="p-title">${esc(p.title)}</div>
      <div class="p-price">${rp(p.price)}</div>
      <div class="row wrap" style="gap:6px"><span class="badge ${v.cls}">${icon(v.icon)} ${v.label}</span><span class="badge">${esc(p.cond)}</span></div>
      <div class="p-meta">${icon('map-pin')} ${esc(p.mp)}</div>
      <div class="p-seller"><span class="row" style="gap:5px">${esc(s.name.split(' ')[0])} <span class="verified">${icon('badge-check')}</span></span>${stars(s.rating)}</div>
    </div>
  </a>`;
}

function emptyState(ic, title, text, action = '') {
  return `<div class="empty"><div class="ic-circle">${icon(ic)}</div><h3>${title}</h3><p class="mt-1">${text}</p>${action ? `<div class="mt-3">${action}</div>` : ''}</div>`;
}

/* ================= Halaman: Beranda ================= */
function renderHome() {
  const products = allProducts().filter((p) => p.status === 'Tersedia');
  const featured = products.filter((p) => p.ad).slice(0, 4);
  const latest = products.filter((p) => !p.ad).slice(0, 8);
  const hp = PRODUCTS[0];

  return `
  <section class="hero"><div class="container hero-grid">
    <div>
      <span class="badge badge-green">${icon('badge-check')} Khusus mahasiswa terverifikasi email kampus</span>
      <h1 class="mt-2">Barang kampus <span class="hl">layak pakai</span>, harga ramah uang saku.</h1>
      <p class="lead">Satu tempat jual-beli barang preloved antar mahasiswa. Harga wajar dibantu AI Partner, penjual terverifikasi, dan serah terima lewat COD di meeting point kampus.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="#/katalog">${icon('search')} Cari Barang</a>
        <a class="btn btn-lg" href="${state.user ? (isSeller() ? '#/seller/jual' : '#/seller') : '#/daftar?role=seller'}">${icon('tag')} Mulai Jualan</a>
      </div>
      <div class="hero-stats">
        <div><strong>1.200+</strong><span class="muted small">Mahasiswa terdaftar</span></div>
        <div><strong>850+</strong><span class="muted small">Barang berpindah tangan</span></div>
        <div><strong>4.8</strong><span class="muted small">Rata-rata rating</span></div>
      </div>
    </div>
    <div class="hero-visual">
      <div class="hero-card">
        <div class="p-thumb" style="background:${catOf(hp.cat).color};border-radius:12px">${productVisual(hp)}
          <div class="tl"><span class="badge badge-accent">${icon('zap')} Unggulan</span></div></div>
        <div class="mt-2 row between"><strong>${hp.title}</strong><span class="p-price">${rp(hp.price)}</span></div>
        <div class="ai-check mt-2">
          <div class="row small" style="font-weight:700;color:var(--ai)">${icon('sparkles')} AI Partner: Harga wajar</div>
          <div class="small muted mt-1">Kisaran pasar ${rp(hp.aiMin)} – ${rp(hp.aiMax)} untuk kondisi “${hp.cond}”.</div>
        </div>
      </div>
      <div class="hero-float f1"><span class="ic-circle" style="background:var(--primary-50);color:var(--primary)">${icon('map-pin')}</span>COD di Kantin Asrama</div>
      <div class="hero-float f2"><span class="ic-circle" style="background:#FFF6DC;color:var(--star)">${icon('star')}</span>4.9 · 32 ulasan</div>
    </div>
  </div></section>

  <section class="section-sm"><div class="container">
    <div class="section-head"><h2>Kategori</h2><a class="btn btn-ghost btn-sm" href="#/katalog">Lihat semua ${icon('arrow-right')}</a></div>
    <div class="cat-grid">${CATEGORIES.map((c) => `
      <a class="cat-card" href="#/katalog?cat=${c.id}"><span class="cat-icon" style="background:${c.color}">${icon(c.icon)}</span>${c.name}</a>`).join('')}
    </div>
  </div></section>

  <section class="section-sm"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Penjual terpercaya</span><h2 class="mt-1">Barang Unggulan</h2></div><a class="btn btn-ghost btn-sm" href="#/katalog">Lihat semua ${icon('arrow-right')}</a></div>
    <div class="product-grid">${featured.map(productCard).join('')}</div>
  </div></section>

  <section class="section-sm"><div class="container">
    <div class="section-head"><h2>Baru Diunggah</h2><a class="btn btn-ghost btn-sm" href="#/katalog?sort=new">Lihat semua ${icon('arrow-right')}</a></div>
    <div class="product-grid">${latest.map(productCard).join('')}</div>
  </div></section>

  <section class="section"><div class="container">
    <div style="text-align:center;max-width:640px;margin:0 auto 32px"><span class="eyebrow">Kenapa Prelove Campus</span><h2 class="mt-1" style="font-size:30px">Jual-beli yang terstruktur, transparan, dan terpercaya</h2></div>
    <div class="feature-grid">
      ${[
        ['sparkles', 'var(--ai-50)', 'var(--ai)', 'AI Partner', 'Rekomendasi kisaran harga otomatis sesuai kondisi barang, plus rekomendasi barang sejenis. Penjual tidak bingung, pembeli tidak kemahalan.'],
        ['badge-check', 'var(--primary-50)', 'var(--primary)', 'Verifikasi Email Kampus', 'Hanya mahasiswa aktif yang bisa bergabung. Profil penjual jelas, lengkap dengan rating, ulasan, dan riwayat transaksi.'],
        ['handshake', 'var(--accent-50)', 'var(--accent)', 'COD di Meeting Point', 'Ketemu di titik resmi kampus, cek barang langsung sebelum bayar. Tanpa ongkir, tanpa transfer duluan.'],
        ['layout-grid', '#F1ECFB', '#7B4FC9', 'Katalog Terpusat', 'Tidak perlu scroll di banyak grup dan menfess. Cari, filter kategori, kondisi, harga, dan lokasi dalam satu halaman.'],
        ['clipboard-check', '#FFF8DB', 'var(--warn)', 'Listing Transparan', 'Wajib foto asli, kondisi, kekurangan, ukuran, dan masa pakai. Status stok otomatis — barang terjual tidak terpajang lagi.'],
        ['gift', '#FCEBF0', '#C23B6A', 'Poin Loyalitas', 'Setiap pembelian menghasilkan poin yang bisa ditukar diskon. Makin sering belanja, makin hemat.'],
      ].map(([ic, bg, fg, t, d]) => `<div class="card feature"><span class="ic-box" style="background:${bg};color:${fg}">${icon(ic)}</span><h3>${t}</h3><p class="muted">${d}</p></div>`).join('')}
    </div>
  </div></section>

  <section class="section" id="cara-kerja" style="background:var(--surface);border-top:1px solid var(--border);border-bottom:1px solid var(--border)"><div class="container">
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:40px" id="howGrid">
      <div>
        <div class="row" style="gap:8px"><span class="role-pill role-buyer">${icon('shopping-bag')} Untuk Pembeli</span></div>
        <div class="steps mt-3" style="grid-template-columns:1fr 1fr">
          ${[['Daftar', 'Pakai email kampus, verifikasi kode OTP.'], ['Cari barang', 'Filter kategori, kondisi, harga & meeting point.'], ['Ajukan COD', 'Pilih titik temu dan jadwal yang pas.'], ['Cek & bayar', 'Bayar di tempat, beri ulasan, dapat poin.']]
            .map(([t, d], i) => `<div class="step"><div class="step-num">${i + 1}</div><h4>${t}</h4><p class="muted small">${d}</p></div>`).join('')}
        </div>
      </div>
      <div>
        <div class="row" style="gap:8px"><span class="role-pill role-seller">${icon('store')} Untuk Penjual</span></div>
        <div class="steps mt-3" style="grid-template-columns:1fr 1fr">
          ${[['Foto barang', 'Unggah foto asli & isi kondisi serta kekurangan.'], ['Cek harga AI', 'AI Partner menyarankan kisaran harga wajar.'], ['Tayangkan', 'Biaya listing 5–7% dari harga jual, sekali bayar.'], ['Terima COD', 'Konfirmasi jadwal, serahkan barang, terima uang.']]
            .map(([t, d], i) => `<div class="step"><div class="step-num" style="background:var(--accent)">${i + 1}</div><h4>${t}</h4><p class="muted small">${d}</p></div>`).join('')}
        </div>
      </div>
    </div>
  </div></section>

  <section class="section" id="meeting-point"><div class="container">
    <div class="band">
      <div class="stack">
        <span class="eyebrow" style="color:#BFE3CE">Meeting point resmi</span>
        <h2>Serah terima aman di area kampus</h2>
        <p>Uang dan barang berpindah langsung tanpa menunggu transfer atau pengiriman. Barang bisa dites sebelum dibayar.</p>
        <div><a class="btn btn-lg" style="border-color:#fff" href="#/katalog">Mulai belanja ${icon('arrow-right')}</a></div>
      </div>
      <div class="mp-list">${MEETING_POINTS.map((m) => `<div class="mp-item">${icon('map-pin')} ${m}</div>`).join('')}</div>
    </div>
  </div></section>`;
}

/* ================= Halaman: Auth ================= */
function authSide(title, points) {
  return `<div class="auth-side">
    <a class="logo" href="#/" style="color:#fff"><span class="logo-mark" style="background:#fff;color:var(--primary)">${icon('recycle')}</span><span>Prelove<em style="color:#BFE3CE">Campus</em></span></a>
    <h2>${title}</h2>
    <ul>${points.map(([ic, t, d]) => `<li><span class="ic-circle">${icon(ic)}</span><div><strong style="color:#fff">${t}</strong><div class="small">${d}</div></div></li>`).join('')}</ul>
  </div>`;
}

function roleSelect(current, handler) {
  return `<div class="role-select">
    <button type="button" class="role-opt ${current === 'buyer' ? 'active' : ''}" onclick="${handler}('buyer')">
      <span class="ic-circle" style="color:var(--primary)">${icon('shopping-bag')}</span><strong>Pembeli</strong><span class="small muted">Cari barang preloved murah</span>
    </button>
    <button type="button" class="role-opt seller ${current === 'seller' ? 'active' : ''}" onclick="${handler}('seller')">
      <span class="ic-circle" style="color:var(--accent)">${icon('store')}</span><strong>Penjual</strong><span class="small muted">Jual barang menganggur</span>
    </button>
  </div>`;
}

function renderLogin(parts, query) {
  if (query.get('role')) state.ui.loginRole = query.get('role');
  return `<div class="auth-wrap">
    ${authSide('Selamat datang kembali!', [
      ['badge-check', 'Komunitas terverifikasi', 'Semua pengguna login dengan email kampus.'],
      ['sparkles', 'Dibantu AI Partner', 'Harga wajar untuk penjual & pembeli.'],
      ['handshake', 'COD di kampus', 'Cek barang dulu, baru bayar.'],
    ])}
    <div class="auth-main"><form class="auth-box stack" onsubmit="App.login(event)" novalidate>
      <div><h1>Masuk</h1><p class="muted mt-1">Pilih mau masuk sebagai apa. Anda bisa beralih mode kapan saja.</p></div>
      ${roleSelect(state.ui.loginRole, 'App.setLoginRole')}
      <div class="field"><label for="email">Email kampus</label>
        <input class="input" id="email" name="email" type="email" placeholder="nama@student.${CAMPUS_DOMAIN}" autocomplete="email" />
        <span class="hint" id="emailErr"></span></div>
      <div class="field"><div class="row between"><label for="pw">Kata sandi</label><a class="small" style="color:var(--primary);font-weight:600" href="javascript:App.forgot()">Lupa kata sandi?</a></div>
        <input class="input" id="pw" name="password" type="password" placeholder="••••••••" autocomplete="current-password" /></div>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Masuk sebagai ${state.ui.loginRole === 'seller' ? 'Penjual' : 'Pembeli'}</button>
      <div class="divider">atau coba cepat</div>
      <div class="row"><button type="button" class="btn btn-block" onclick="App.demo('buyer')">${icon('shopping-bag')} Demo Pembeli</button><button type="button" class="btn btn-block" onclick="App.demo('seller')">${icon('store')} Demo Penjual</button></div>
      <p class="small muted" style="text-align:center">Belum punya akun? <a href="#/daftar" style="color:var(--primary);font-weight:700">Daftar sekarang</a></p>
    </form></div>
  </div>`;
}

function renderRegister(parts, query) {
  if (query.get('role')) state.ui.regRole = query.get('role');
  const side = authSide('Gabung komunitas jual-beli mahasiswa', [
    ['mail-check', 'Daftar pakai email kampus', 'Cukup 1 menit, verifikasi lewat kode OTP.'],
    ['shield-check', 'Aman & transparan', 'Rating, ulasan, dan fitur lapor penipuan.'],
    ['gift', 'Dapat poin loyalitas', 'Tukar poin jadi diskon belanja berikutnya.'],
  ]);

  if (state.ui.regStep === 2) {
    const email = state.ui.regData?.email || '';
    return `<div class="auth-wrap">${side}
      <div class="auth-main"><form class="auth-box stack" onsubmit="App.verifyOtp(event)">
        <span class="ic-circle" style="width:56px;height:56px;background:var(--primary-50);color:var(--primary)">${icon('mail-check')}</span>
        <div><h1>Verifikasi email kampus</h1><p class="muted mt-1">Kami mengirim 6 digit kode ke <strong>${esc(email)}</strong>. Masukkan kode tersebut di bawah.</p></div>
        <div class="otp">${Array.from({ length: 6 }, (_, i) => `<input maxlength="1" inputmode="numeric" oninput="App.otpNext(this, ${i})" />`).join('')}</div>
        <p class="small muted">Prototipe: masukkan 6 angka apa saja.</p>
        <button class="btn btn-primary btn-lg btn-block" type="submit">Verifikasi & Buat Akun</button>
        <div class="row between small"><a href="javascript:App.regBack()" class="muted">${icon('arrow-left')} Ubah data</a><a href="javascript:App.toastResend()" style="color:var(--primary);font-weight:600">Kirim ulang kode</a></div>
      </form></div></div>`;
  }

  return `<div class="auth-wrap">${side}
    <div class="auth-main"><form class="auth-box stack" onsubmit="App.register(event)" novalidate>
      <div><h1>Buat akun</h1><p class="muted mt-1">Saya ingin bergabung sebagai:</p></div>
      ${roleSelect(state.ui.regRole, 'App.setRegRole')}
      <div class="field"><label>Nama lengkap</label><input class="input" name="name" placeholder="Nama sesuai KTM" /></div>
      <div class="field"><label>Email kampus</label><input class="input" name="email" type="email" placeholder="nama@student.${CAMPUS_DOMAIN}" /><span class="hint">Hanya email berakhiran ${CAMPUS_DOMAIN} yang diterima.</span></div>
      <div class="form-grid">
        <div class="field"><label>NIM</label><input class="input" name="nim" inputmode="numeric" placeholder="1040xxxxxxxx" /></div>
        <div class="field"><label>Angkatan</label><select class="select" name="angkatan">${[2026, 2025, 2024, 2023, 2022].map((y) => `<option>${y}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Program studi</label><input class="input" name="prodi" placeholder="cth. Teknik Industri" /></div>
      <div class="field"><label>No. WhatsApp</label><div class="input-group"><span>+62</span><input name="wa" inputmode="tel" placeholder="81234567890" /></div><span class="hint">Dipakai untuk koordinasi COD. Tidak ditampilkan publik.</span></div>
      <div class="field"><label>Kata sandi</label><input class="input" name="password" type="password" placeholder="Minimal 8 karakter" /></div>
      <label class="checkbox"><input type="checkbox" name="agree" /> <span>Saya setuju dengan Syarat & Ketentuan serta berkomitmen jujur soal kondisi barang.</span></label>
      <p class="hint" id="regErr" style="color:var(--danger)"></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Lanjut verifikasi email</button>
      <p class="small muted" style="text-align:center">Sudah punya akun? <a href="#/login" style="color:var(--primary);font-weight:700">Masuk</a></p>
    </form></div></div>`;
}

/* ================= Halaman: Katalog ================= */
function renderCatalog(parts, query) {
  const q = (query.get('q') || '').toLowerCase();
  const cat = query.get('cat') || '';
  const conds = query.getAll('cond');
  const mp = query.get('mp') || '';
  const min = Number(query.get('min')) || 0;
  const max = Number(query.get('max')) || 0;
  const sort = query.get('sort') || 'rel';
  const showAll = query.get('all') === '1';
  const fair = query.get('fair') === '1';

  let list = allProducts().filter((p) =>
    (!q || p.title.toLowerCase().includes(q) || catOf(p.cat).name.toLowerCase().includes(q)) &&
    (!cat || p.cat === cat) &&
    (!conds.length || conds.includes(p.cond)) &&
    (!mp || p.mp === mp) &&
    (!min || p.price >= min) &&
    (!max || p.price <= max) &&
    (showAll || p.status !== 'Terjual') &&
    (!fair || (p.price >= p.aiMin && p.price <= p.aiMax)));

  const sorters = {
    rel: (a, b) => (b.ad - a.ad) || (seller(b.seller).rating - seller(a.seller).rating),
    new: () => 0,
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    rating: (a, b) => seller(b.seller).rating - seller(a.seller).rating,
  };
  list = [...list].sort(sorters[sort] || sorters.rel);

  const title = cat ? catOf(cat).name : q ? `Hasil untuk “${esc(query.get('q'))}”` : 'Semua Barang';
  const chk = (name, value, checked, label) => `<label class="filter-opt"><input type="checkbox" ${checked ? 'checked' : ''} onchange="App.setFilter('${name}','${value}',this.checked)" /> ${label}</label>`;

  return `<div class="container page">
    <div class="breadcrumb"><a href="#/">Beranda</a>${icon('chevron-right')}<span>Katalog</span></div>
    <div class="catalog">
      <aside class="filters card ${state.ui.filtersOpen ? 'open' : ''}" id="filters">
        <div class="filter-group"><h4>Kategori</h4>
          <label class="filter-opt"><input type="radio" name="cat" ${!cat ? 'checked' : ''} onchange="App.setParam('cat','')" /> Semua</label>
          ${CATEGORIES.map((c) => `<label class="filter-opt"><input type="radio" name="cat" ${cat === c.id ? 'checked' : ''} onchange="App.setParam('cat','${c.id}')" /> ${c.name}</label>`).join('')}
        </div>
        <div class="filter-group"><h4>Kondisi</h4>${CONDITIONS.map((c) => chk('cond', c, conds.includes(c), c)).join('')}</div>
        <div class="filter-group"><h4>Harga</h4>
          <div class="price-row"><input class="input" placeholder="Min" inputmode="numeric" value="${min || ''}" onchange="App.setParam('min',this.value)" /><input class="input" placeholder="Maks" inputmode="numeric" value="${max || ''}" onchange="App.setParam('max',this.value)" /></div>
          <label class="filter-opt mt-1"><input type="checkbox" ${fair ? 'checked' : ''} onchange="App.setParam('fair',this.checked?'1':'')" /> <span class="row" style="gap:5px">${icon('sparkles')} Harga wajar (AI)</span></label>
        </div>
        <div class="filter-group"><h4>Meeting point</h4>
          <select class="select" onchange="App.setParam('mp',this.value)"><option value="">Semua lokasi</option>${MEETING_POINTS.map((m) => `<option ${mp === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
        </div>
        <div class="filter-group"><h4>Status stok</h4>
          <label class="filter-opt"><input type="checkbox" ${showAll ? 'checked' : ''} onchange="App.setParam('all',this.checked?'1':'')" /> Tampilkan yang sudah terjual</label>
        </div>
        <button class="btn btn-sm" onclick="App.resetFilters()">${icon('rotate-ccw')} Reset filter</button>
      </aside>
      <div>
        <div class="toolbar">
          <div><h2 style="font-size:22px">${title}</h2><span class="muted small">${list.length} barang ditemukan</span></div>
          <div class="row">
            <button class="btn btn-sm filter-toggle" onclick="App.toggleFilters()">${icon('sliders-horizontal')} Filter</button>
            <select class="select" style="width:auto;padding:8px 12px" onchange="App.setParam('sort',this.value)">
              ${[['rel', 'Paling relevan'], ['new', 'Terbaru'], ['low', 'Harga terendah'], ['high', 'Harga tertinggi'], ['rating', 'Rating penjual']].map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="chips" style="margin-bottom:16px">
          <a class="chip ${!cat ? 'active' : ''}" href="javascript:App.setParam('cat','')">Semua</a>
          ${CATEGORIES.map((c) => `<a class="chip ${cat === c.id ? 'active' : ''}" href="javascript:App.setParam('cat','${c.id}')">${c.name}</a>`).join('')}
        </div>
        ${list.length ? `<div class="product-grid">${list.map(productCard).join('')}</div>` : `<div class="card">${emptyState('search-x', 'Barang belum ditemukan', 'Coba kata kunci lain atau longgarkan filter. Barang baru diunggah setiap hari!', '<button class="btn" onclick="App.resetFilters()">Reset filter</button>')}</div>`}
      </div>
    </div>
  </div>`;
}

/* ================= Halaman: Detail produk ================= */
function renderDetail(parts) {
  const p = productById(parts[1]);
  if (!p) return renderNotFound();
  const s = seller(p.seller);
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const mine = isSeller() && p.seller === MY_SELLER_ID;
  const wished = state.wish.includes(p.id);
  const lo = p.aiMin * 0.75, hi = p.aiMax * 1.25;
  const pct = (n) => Math.min(96, Math.max(4, ((n - lo) / (hi - lo)) * 100));
  const similar = allProducts().filter((x) => x.cat === p.cat && x.id !== p.id && x.status !== 'Terjual').slice(0, 4);
  const reviews = REVIEWS.filter((r) => r.seller === p.seller).slice(0, 3);
  const tints = [c.color, '#EFEDE6', '#E9EEF2', '#F4EEE6'];

  let cta;
  if (mine) {
    cta = `<div class="notice notice-warn">${icon('info')} Ini barang Anda. Kelola status dan detailnya dari dashboard.</div>
      <div class="cta-row"><a class="btn btn-accent btn-lg" href="#/seller/listing">${icon('package')} Kelola Listing</a></div>`;
  } else if (p.status === 'Terjual') {
    cta = `<div class="notice notice-warn">${icon('info')} Barang ini sudah terjual. Lihat barang sejenis di bawah.</div>`;
  } else {
    cta = `<div class="cta-row">
        <button class="btn btn-primary btn-lg" onclick="App.requestCod('${p.id}')" ${p.status === 'Dipesan' ? 'disabled style="opacity:.55;cursor:not-allowed"' : ''}>${icon('handshake')} ${p.status === 'Dipesan' ? 'Sedang dipesan' : 'Ajukan COD'}</button>
        <button class="btn btn-lg" onclick="App.chat('${p.id}')">${icon('message-circle')} Chat Penjual</button>
        <button class="icon-btn" style="width:48px;height:48px" onclick="App.toggleWish(event,'${p.id}')" title="Simpan">${icon('heart', wished ? 'filled-heart' : '')}</button>
      </div>
      <div class="notice notice-green">${icon('shield-check')} Bayar di tempat setelah barang dicek. Jangan transfer atau DP sebelum bertemu.</div>`;
  }

  return `<div class="container page">
    <div class="breadcrumb"><a href="#/">Beranda</a>${icon('chevron-right')}<a href="#/katalog">Katalog</a>${icon('chevron-right')}<a href="#/katalog?cat=${c.id}">${c.name}</a>${icon('chevron-right')}<span>${esc(p.title)}</span></div>
    <div class="detail">
      <div class="detail-left">
        <div class="gallery"><div class="gallery-main" id="gMain" style="background:${c.color}">
          ${productVisual(p)}
          <div class="tl" style="position:absolute;top:14px;left:14px;display:flex;gap:6px">${p.ad ? `<span class="badge badge-accent">${icon('zap')} Unggulan</span>` : ''}${statusBadge(p.status)}</div>
          <span class="badge" style="position:absolute;bottom:14px;left:14px;background:rgba(255,255,255,.9)">${icon('camera')} Foto asli penjual</span>
        </div>
        <div class="gallery-thumbs">${p.photo ? `<div class="active">${productVisual(p)}</div>` : tints.map((t, i) => `<div class="${i === 0 ? 'active' : ''}" style="background:${t}" onclick="App.pickThumb(this,'${t}')">${icon(p.icon || c.icon)}</div>`).join('')}</div></div>

        <div class="card mt-3 detail-specs">
          <div class="card-title">${icon('file-text')} Detail barang</div>
          <table class="spec-table mt-1"><tbody>
            <tr><td>Kategori</td><td>${c.name}</td></tr>
            <tr><td>Kondisi</td><td><strong>${esc(p.cond)}</strong></td></tr>
            <tr><td>Kekurangan / minus</td><td>${esc(p.defects)}</td></tr>
            <tr><td>Ukuran</td><td>${esc(p.size)}</td></tr>
            <tr><td>Lama pemakaian</td><td>${esc(p.usage)}</td></tr>
            <tr><td>Alasan dijual</td><td>${esc(p.reason)}</td></tr>
            <tr><td>Diunggah</td><td>${esc(p.posted)} · ${p.views} kali dilihat</td></tr>
          </tbody></table>
        </div>
      </div>

      <div class="stack detail-info" style="gap:18px">
        <div>
          <h1>${esc(p.title)}</h1>
          <div class="row mt-2" style="align-items:baseline"><span class="price-big">${rp(p.price)}</span>${p.newPrice ? `<span class="strike">Harga baru ${rp(p.newPrice)}</span>` : ''}</div>
          ${p.newPrice ? `<span class="badge badge-green mt-1">Hemat ${Math.round((1 - p.price / p.newPrice) * 100)}% dari harga baru</span>` : ''}
        </div>

        <div class="ai-check">
          <div class="row between"><div class="row" style="font-weight:700;color:var(--ai)">${icon('sparkles')} Cek Harga AI Partner</div><span class="badge ${v.cls}">${icon(v.icon)} ${v.label}</span></div>
          <div class="range-bar"><span class="pin" style="left:${pct(p.price)}%">Harga ini</span></div>
          <div class="row between small muted"><span>Murah</span><span>Kisaran wajar <strong style="color:var(--text)">${rp(p.aiMin)} – ${rp(p.aiMax)}</strong></span><span>Mahal</span></div>
          <p class="small muted mt-1">Dihitung dari harga pasar barang sejenis untuk kondisi “${esc(p.cond)}” dan lama pakai ${esc(p.usage)}.</p>
        </div>

        <div class="card" style="padding:16px">
          <div class="row" style="gap:10px"><span class="ic-circle" style="background:var(--primary-50);color:var(--primary)">${icon('map-pin')}</span>
            <div><div class="small muted">Meeting point COD</div><strong>${esc(p.mp)}</strong></div></div>
        </div>

        ${cta}

        <a class="card seller-box" href="#/toko/${s.id}" style="padding:16px">
          <span class="avatar lg ${s.id === MY_SELLER_ID && isSeller() ? 'alt' : ''}">${initials(s.name)}</span>
          <div style="flex:1">
            <div class="row" style="gap:6px"><strong>${esc(s.name)}</strong><span class="verified">${icon('badge-check')}</span></div>
            <div class="small muted">${esc(s.prodi)} · ${s.angkatan}</div>
            <div class="row small mt-1 wrap">${stars(s.rating, s.reviews)}<span class="muted">· ${s.sold} terjual · Balas ${s.response}</span></div>
          </div>
          ${icon('chevron-right')}
        </a>

        ${!mine ? `<button class="btn btn-ghost btn-sm btn-danger" style="align-self:flex-start" onclick="App.report('${p.id}')">${icon('flag')} Laporkan iklan ini</button>` : ''}
      </div>
    </div>

    ${reviews.length ? `<div class="card mt-4"><div class="card-title">${icon('message-square-quote')} Ulasan untuk penjual</div>
      ${reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${r.date}</span></div><div class="mt-1">${stars(r.rating)}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('')}
    </div>` : ''}

    ${similar.length ? `<section class="mt-4"><div class="section-head"><div><span class="eyebrow" style="color:var(--ai)">${icon('sparkles')} Rekomendasi AI</span><h2 class="mt-1">Barang sejenis</h2></div></div>
      <div class="product-grid">${similar.map(productCard).join('')}</div></section>` : ''}
  </div>`;
}

/* ================= Halaman: Toko penjual ================= */
function renderStore(parts) {
  const s = seller(parts[1]);
  if (!s) return renderNotFound();
  const items = allProducts().filter((p) => p.seller === s.id);
  const reviews = REVIEWS.filter((r) => r.seller === s.id);
  const trusted = s.rating >= 4.7;
  return `<div class="container page">
    <div class="card">
      <div class="row wrap" style="gap:18px">
        <span class="avatar lg">${initials(s.name)}</span>
        <div style="flex:1;min-width:220px">
          <div class="row" style="gap:6px"><h2>${esc(s.name)}</h2><span class="verified">${icon('badge-check')}</span></div>
          <div class="muted">${esc(s.prodi)} · Angkatan ${s.angkatan} · Bergabung ${s.joined}</div>
          <div class="row wrap mt-1">
            <span class="badge badge-green">${icon('mail-check')} Email kampus terverifikasi</span>
            ${trusted ? `<span class="badge badge-accent">${icon('award')} Penjual Terpercaya</span>` : ''}
          </div>
        </div>
      </div>
      <div class="stat-grid mt-3">
        <div class="stat"><div class="label">${icon('star')} Rating</div><div class="value">${s.rating.toFixed(1)}</div><div class="small muted">${s.reviews} ulasan</div></div>
        <div class="stat"><div class="label">${icon('package-check')} Terjual</div><div class="value">${s.sold}</div><div class="small muted">riwayat transaksi</div></div>
        <div class="stat"><div class="label">${icon('package')} Listing aktif</div><div class="value">${items.filter((p) => p.status === 'Tersedia').length}</div></div>
        <div class="stat"><div class="label">${icon('timer')} Waktu balas</div><div class="value" style="font-size:20px">${s.response}</div></div>
      </div>
    </div>
    <div class="section-head mt-4"><h2>Barang dari ${esc(s.name.split(' ')[0])}</h2></div>
    <div class="product-grid">${items.map(productCard).join('') || '<p class="muted">Belum ada barang.</p>'}</div>
    <div class="card mt-4"><div class="card-title">${icon('message-square-quote')} Ulasan (${reviews.length})</div>
      ${reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${r.date}</span></div><div class="mt-1">${stars(r.rating)}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('') || '<p class="muted mt-1">Belum ada ulasan.</p>'}
    </div>
  </div>`;
}

/* ================= Halaman akun pembeli ================= */
function buyerShell(active, content) {
  const items = [['pesanan', 'receipt', 'Pesanan COD'], ['wishlist', 'heart', 'Wishlist'], ['poin', 'gift', 'Poin Loyalitas'], ['profil', 'user', 'Profil'], ['pengaduan', 'life-buoy', 'Pengaduan']];
  return `<div class="container page"><div class="dash">
    <nav class="side-nav buyer">${items.map(([p, ic, l]) => `<a href="#/${p}" class="${active === p ? 'active' : ''}">${icon(ic)} ${l}</a>`).join('')}</nav>
    <div class="stack" style="gap:20px">${content}</div>
  </div></div>`;
}

function renderWishlist() {
  const items = allProducts().filter((p) => state.wish.includes(p.id));
  return buyerShell('wishlist', `
    <div><h2>Wishlist</h2><p class="muted">${items.length} barang disimpan. Status stok diperbarui otomatis.</p></div>
    ${items.length ? `<div class="product-grid">${items.map(productCard).join('')}</div>` : `<div class="card">${emptyState('heart', 'Wishlist masih kosong', 'Tekan ikon hati di barang yang Anda suka untuk menyimpannya.', '<a class="btn btn-primary" href="#/katalog">Jelajahi katalog</a>')}</div>`}`);
}

function renderOrders() {
  const orders = state.orders.map((o) => ({ ...o, p: productById(o.product) })).filter((o) => o.p);
  return buyerShell('pesanan', `
    <div><h2>Pesanan COD</h2><p class="muted">Pantau jadwal temu dan beri ulasan setelah transaksi selesai.</p></div>
    <div class="card" style="padding:6px 20px">
      ${orders.length ? orders.map((o) => {
        const s = seller(o.p.seller);
        return `<div class="cod-card">
          <a href="#/produk/${o.p.id}" class="mini-thumb" style="background:${catOf(o.p.cat).color};width:64px;height:64px">${productVisual(o.p)}</a>
          <div style="flex:1;min-width:0">
            <div class="row between wrap"><strong>${esc(o.p.title)}</strong>${statusBadge(o.status)}</div>
            <div class="small muted mt-1">${rp(o.p.price)} · Penjual ${esc(s.name)}</div>
            <div class="row wrap small mt-1" style="gap:14px"><span class="row" style="gap:5px">${icon('map-pin')} ${esc(o.mp)}</span><span class="row" style="gap:5px">${icon('calendar')} ${esc(o.time)}</span></div>
            <div class="row wrap mt-2">
              ${o.status === 'Dijadwalkan' ? `<button class="btn btn-sm btn-primary" onclick="App.finishOrder('${o.id}')">${icon('check')} Barang sudah diterima</button>` : ''}
              ${['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status) ? `<button class="btn btn-sm" onclick="App.chat('${o.p.id}')">${icon('message-circle')} Chat</button><button class="btn btn-sm btn-ghost btn-danger" onclick="App.cancelOrder('${o.id}')">Batalkan</button>` : ''}
              ${o.status === 'Selesai' && !o.reviewed ? `<button class="btn btn-sm btn-accent" onclick="App.reviewOrder('${o.id}')">${icon('star')} Beri ulasan</button>` : ''}
              ${o.status === 'Selesai' && o.reviewed ? `<span class="small muted row" style="gap:5px">${icon('check-circle-2')} Ulasan terkirim</span>` : ''}
            </div>
          </div>
        </div>`;
      }).join('') : emptyState('receipt', 'Belum ada pesanan', 'Ajukan COD dari halaman barang untuk mulai bertransaksi.', '<a class="btn btn-primary" href="#/katalog">Cari barang</a>')}
    </div>`);
}

function renderPoints() {
  const pts = state.user.points ?? 0;
  const tiers = [[50, 5000], [100, 12000], [200, 25000]];
  const next = tiers.find(([t]) => t > pts) || tiers[2];
  const history = [
    ['Pembelian: Buku Kalkulus Purcell', '+60', '3 Nov 2026'],
    ['Bonus pendaftaran akun', '+25', '20 Okt 2026'],
    ['Ulasan transaksi', '+5', '20 Okt 2026'],
  ];
  return buyerShell('poin', `
    <div class="points-hero">
      <div><div class="small" style="opacity:.85">Poin Anda</div><div class="big">${pts}</div>
        <div class="small mt-1" style="opacity:.85">${pts >= next[0] ? 'Bisa ditukar sekarang!' : `${next[0] - pts} poin lagi untuk voucher ${rp(next[1])}`}</div>
        <div class="progress" style="width:240px"><span style="width:${Math.min(100, (pts / next[0]) * 100)}%"></span></div></div>
      <div class="small" style="max-width:280px;opacity:.9">${icon('info')} Dapat <strong>1 poin setiap Rp1.000</strong> pembelian yang selesai, +5 poin tiap ulasan. Semakin sering membeli, semakin besar diskonnya.</div>
    </div>
    <div><h3>Tukar poin</h3></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
      ${tiers.map(([t, v]) => `<div class="voucher"><div><div style="font-weight:800;font-size:18px">Diskon ${rp(v)}</div><div class="small muted">${t} poin · berlaku 30 hari</div></div>
        <button class="btn btn-sm ${pts >= t ? 'btn-primary' : ''}" ${pts >= t ? `onclick="App.redeem(${t},${v})"` : 'disabled style="opacity:.5"'}>Tukar</button></div>`).join('')}
    </div>
    <div class="card"><div class="card-title">${icon('history')} Riwayat poin</div>
      <table class="spec-table mt-1"><tbody>${history.map(([t, p, d]) => `<tr><td style="width:auto;color:var(--text)">${t}<div class="small muted">${d}</div></td><td style="text-align:right;font-weight:700;color:var(--primary)">${p}</td></tr>`).join('')}</tbody></table>
    </div>`);
}

function renderProfile() {
  const u = state.user;
  const content = `
    <div class="card">
      <div class="row wrap" style="gap:16px">
        <span class="avatar lg ${isSeller() ? 'alt' : ''}">${initials(u.name)}</span>
        <div style="flex:1"><h2>${esc(u.name)}</h2><div class="muted">${esc(u.email)}</div>
          <div class="row wrap mt-1"><span class="badge badge-green">${icon('badge-check')} Terverifikasi</span><span class="role-pill ${isSeller() ? 'role-seller' : 'role-buyer'}">Mode ${isSeller() ? 'Penjual' : 'Pembeli'}</span></div></div>
        <button class="btn" onclick="App.switchRole('${isSeller() ? 'buyer' : 'seller'}')">${icon('repeat')} Beralih ke ${isSeller() ? 'Pembeli' : 'Penjual'}</button>
      </div>
    </div>
    <form class="card stack" onsubmit="App.saveProfile(event)">
      <div class="card-title">${icon('user-cog')} Data diri</div>
      <div class="form-grid">
        <div class="field"><label>Nama lengkap</label><input class="input" name="name" value="${esc(u.name)}" /></div>
        <div class="field"><label>Email kampus</label><input class="input" value="${esc(u.email)}" disabled /></div>
        <div class="field"><label>NIM</label><input class="input" name="nim" value="${esc(u.nim || '')}" /></div>
        <div class="field"><label>Program studi</label><input class="input" name="prodi" value="${esc(u.prodi || '')}" /></div>
        <div class="field"><label>No. WhatsApp</label><div class="input-group"><span>+62</span><input name="wa" value="${esc(u.wa || '')}" /></div></div>
        <div class="field"><label>Meeting point favorit</label><select class="select" name="mp">${MEETING_POINTS.map((m) => `<option ${u.mp === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div><button class="btn btn-primary" type="submit">Simpan perubahan</button></div>
    </form>`;
  return isSeller() ? sellerShell('profil', content) : buyerShell('profil', content);
}

function renderComplaint() {
  const content = `
    <div><h2>Pusat Pengaduan</h2><p class="muted">Laporkan kendala transaksi, dugaan penipuan, atau masalah akun. Tim admin menanggapi <strong>maksimal 1×24 jam</strong>.</p></div>
    <form class="card stack" onsubmit="App.submitTicket(event)">
      <div class="field"><label>Jenis pengaduan</label>
        <div class="chips" id="ticketType">${['Transaksi', 'Penipuan', 'Barang tidak sesuai', 'Akun', 'Lainnya'].map((t, i) => `<button type="button" class="chip ${i === 0 ? 'active' : ''}" onclick="App.pickChip(this)">${t}</button>`).join('')}</div></div>
      <div class="field"><label>Terkait barang / pesanan (opsional)</label>
        <select class="select" name="ref"><option value="">— Pilih —</option>${state.orders.map((o) => { const p = productById(o.product); return p ? `<option>${esc(p.title)}</option>` : ''; }).join('')}</select></div>
      <div class="field"><label>Kronologi</label><textarea class="textarea" name="desc" placeholder="Ceritakan apa yang terjadi, kapan, dan dengan siapa…"></textarea></div>
      <div class="field"><label>Bukti (tangkapan layar / foto)</label><label class="upload-box">${icon('upload-cloud')}<span>Klik untuk unggah bukti</span><span class="small">PNG/JPG, maks. 5 MB</span><input type="file" hidden accept="image/*" onchange="App.fileChosen(this)" /></label></div>
      <p class="hint" id="ticketErr" style="color:var(--danger)"></p>
      <div><button class="btn btn-primary" type="submit">${icon('send')} Kirim pengaduan</button></div>
    </form>
    ${state.tickets.length ? `<div class="card"><div class="card-title">${icon('ticket')} Tiket saya</div>
      ${state.tickets.map((t) => `<div class="review"><div class="row between"><strong>#${t.id} · ${esc(t.type)}</strong>${statusBadge('Diproses')}</div><p class="small muted mt-1">${esc(t.desc)}</p><p class="small muted">Dikirim ${t.date}</p></div>`).join('')}</div>` : ''}`;
  return isSeller() ? sellerShell('pengaduan', content) : buyerShell('pengaduan', content);
}

/* ================= Halaman seller ================= */
function sellerShell(active, content) {
  const pending = state.cod.filter((c) => c.status === 'Menunggu').length;
  const items = [['seller', 'layout-dashboard', 'Dashboard'], ['seller/listing', 'package', 'Listing Saya'], ['seller/jual', 'plus-circle', 'Jual Barang'], ['seller/cod', 'handshake', 'Permintaan COD', pending], ['seller/ulasan', 'star', 'Ulasan'], ['profil', 'user', 'Profil'], ['pengaduan', 'life-buoy', 'Pengaduan']];
  return `<div class="container page"><div class="dash">
    <nav class="side-nav">${items.map(([p, ic, l, n]) => `<a href="#/${p}" class="${active === p ? 'active' : ''}">${icon(ic)} ${l}${n ? `<span class="count">${n}</span>` : ''}</a>`).join('')}</nav>
    <div class="stack" style="gap:20px">${content}</div>
  </div></div>`;
}

function myListings() { return allProducts().filter((p) => p.seller === MY_SELLER_ID); }

function renderSellerRoute(parts) {
  const sub = parts[1] || '';
  if (sub === 'listing') return renderMyListings();
  if (sub === 'jual') return renderSellForm();
  if (sub === 'cod') return renderCodRequests();
  if (sub === 'ulasan') return renderSellerReviews();
  return renderSellerDash();
}

function renderSellerDash() {
  const s = seller(MY_SELLER_ID);
  const list = myListings();
  const active = list.filter((p) => p.status === 'Tersedia').length;
  const pending = state.cod.filter((c) => c.status === 'Menunggu');
  const views = [18, 26, 21, 34, 29, 41, 38];
  const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const maxV = Math.max(...views);
  return sellerShell('seller', `
    <div class="row between wrap">
      <div><h2>Halo, ${esc(s.name.split(' ')[0])} 👋</h2><p class="muted">Ringkasan toko Anda minggu ini.</p></div>
      <a class="btn btn-accent" href="#/seller/jual">${icon('plus')} Jual Barang</a>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="label">${icon('package')} Listing aktif</div><div class="value">${active}</div><div class="small muted">${list.length} total</div></div>
      <div class="stat"><div class="label">${icon('eye')} Dilihat (7 hari)</div><div class="value">${views.reduce((a, b) => a + b, 0)}</div><div class="delta">+18% vs minggu lalu</div></div>
      <div class="stat"><div class="label">${icon('handshake')} Permintaan COD</div><div class="value">${pending.length}</div><div class="small muted">menunggu respons</div></div>
      <div class="stat"><div class="label">${icon('star')} Rating</div><div class="value">${s.rating.toFixed(1)}</div><div class="small muted">${s.reviews} ulasan</div></div>
    </div>
    <div class="grid" style="grid-template-columns:1.4fr 1fr" id="dashGrid">
      <div class="card"><div class="card-title">${icon('bar-chart-3')} Kunjungan listing</div>
        <div class="bar-chart">${views.map((v, i) => `<div class="b"><small>${v}</small><span style="height:${(v / maxV) * 100}%"></span><small>${days[i]}</small></div>`).join('')}</div>
      </div>
      <div class="card ai-card stack" style="gap:10px">
        <div class="card-title" style="color:var(--ai)">${icon('sparkles')} Insight AI Partner</div>
        <p class="small">“Keyboard Bluetooth Logitech K380” banyak dilihat tapi belum ada COD. Harga Anda sudah wajar — coba tambah foto tes fungsi agar pembeli lebih yakin.</p>
        <p class="small">Permintaan untuk <strong>perlengkapan kost</strong> naik 30% menjelang awal semester.</p>
        <div class="notice notice-green small">${icon('award')} Rating ≥ 4.7 — listing Anda berhak tampil sebagai <strong>Unggulan</strong>.</div>
      </div>
    </div>
    <div class="card">
      <div class="row between"><div class="card-title">${icon('handshake')} Permintaan COD terbaru</div><a class="btn btn-ghost btn-sm" href="#/seller/cod">Lihat semua ${icon('arrow-right')}</a></div>
      ${pending.length ? pending.map(codRow).join('') : `<p class="muted mt-1">Tidak ada permintaan baru.</p>`}
    </div>`);
}

function codRow(c) {
  const p = productById(c.product);
  if (!p) return '';
  return `<div class="cod-card">
    <span class="mini-thumb" style="background:${catOf(p.cat).color}">${productVisual(p)}</span>
    <div style="flex:1;min-width:0">
      <div class="row between wrap"><strong>${esc(p.title)}</strong>${statusBadge(c.status)}</div>
      <div class="small muted">Dari <strong style="color:var(--text)">${esc(c.buyer)}</strong> · ${rp(p.price)}</div>
      <div class="row wrap small mt-1" style="gap:14px"><span class="row" style="gap:5px">${icon('map-pin')} ${esc(c.mp)}</span><span class="row" style="gap:5px">${icon('calendar')} ${esc(c.time)}</span></div>
      ${c.note ? `<div class="small mt-1" style="background:var(--surface-2);padding:8px 10px;border-radius:8px">“${esc(c.note)}”</div>` : ''}
      <div class="row wrap mt-2">
        ${c.status === 'Menunggu' ? `<button class="btn btn-sm btn-primary" onclick="App.codAction('${c.id}','Dijadwalkan')">${icon('check')} Terima</button><button class="btn btn-sm" onclick="App.codReschedule('${c.id}')">${icon('calendar-clock')} Usulkan waktu lain</button><button class="btn btn-sm btn-ghost btn-danger" onclick="App.codAction('${c.id}','Ditolak')">Tolak</button>` : ''}
        ${c.status === 'Dijadwalkan' ? `<button class="btn btn-sm btn-primary" onclick="App.codAction('${c.id}','Selesai')">${icon('package-check')} Tandai selesai</button><button class="btn btn-sm" onclick="App.chatBuyer('${esc(c.buyer)}')">${icon('message-circle')} Chat pembeli</button>` : ''}
      </div>
    </div>
  </div>`;
}

function renderCodRequests() {
  const tab = parseHash().query.get('tab') || 'Menunggu';
  const tabs = ['Menunggu', 'Dijadwalkan', 'Selesai', 'Ditolak'];
  const list = state.cod.filter((c) => c.status === tab);
  return sellerShell('seller/cod', `
    <div><h2>Permintaan COD</h2><p class="muted">Konfirmasi jadwal temu dengan pembeli di meeting point kampus.</p></div>
    <div class="chips">${tabs.map((t) => `<a class="chip ${t === tab ? 'active' : ''}" href="#/seller/cod?tab=${encodeURIComponent(t)}">${t} (${state.cod.filter((c) => c.status === t).length})</a>`).join('')}</div>
    <div class="card" style="padding:6px 20px">${list.length ? list.map(codRow).join('') : emptyState('inbox', 'Kosong', `Tidak ada permintaan berstatus “${tab}”.`)}</div>`);
}

function renderMyListings() {
  const list = myListings();
  return sellerShell('seller/listing', `
    <div class="row between wrap"><div><h2>Listing Saya</h2><p class="muted">Perbarui status stok agar barang yang terjual tidak terpajang lagi.</p></div><a class="btn btn-accent" href="#/seller/jual">${icon('plus')} Tambah barang</a></div>
    <div class="card" style="padding:8px">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Barang</th><th>Harga</th><th>Kisaran AI</th><th>Status</th><th>Dilihat</th><th></th></tr></thead>
        <tbody>${list.map((p) => {
          const v = priceVerdict(p);
          return `<tr>
            <td><a class="row" href="#/produk/${p.id}"><span class="mini-thumb" style="background:${catOf(p.cat).color}">${productVisual(p)}</span><span><strong>${esc(p.title)}</strong><div class="small muted">${esc(p.posted)} · biaya listing ${Math.round(listingFee(p.price).rate * 100)}%</div></span></a></td>
            <td><strong>${rp(p.price)}</strong></td>
            <td><span class="small">${rp(p.aiMin)}–${rp(p.aiMax)}</span><div><span class="badge ${v.cls}" style="margin-top:4px">${v.label}</span></div></td>
            <td><select class="select" style="padding:6px 10px;width:auto" onchange="App.setStatus('${p.id}',this.value)">${['Tersedia', 'Dipesan', 'Terjual'].map((s) => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
            <td>${p.views}</td>
            <td><div class="row" style="gap:4px"><button class="icon-btn" title="Edit" onclick="App.toastEdit()">${icon('pencil')}</button><button class="icon-btn" title="Hapus" onclick="App.deleteListing('${p.id}')">${icon('trash-2')}</button></div></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
      ${!list.length ? emptyState('package', 'Belum ada listing', 'Mulai jual barang menganggur Anda.', '<a class="btn btn-accent" href="#/seller/jual">Jual barang</a>') : ''}
    </div>`);
}

function renderSellerReviews() {
  const s = seller(MY_SELLER_ID);
  const reviews = REVIEWS.filter((r) => r.seller === MY_SELLER_ID);
  const dist = [5, 4, 3, 2, 1].map((n) => [n, n === 5 ? 26 : n === 4 ? 5 : n === 3 ? 1 : 0]);
  return sellerShell('seller/ulasan', `
    <div><h2>Ulasan</h2><p class="muted">Reputasi Anda di komunitas kampus.</p></div>
    <div class="card row wrap" style="gap:32px">
      <div style="text-align:center"><div style="font-size:44px;font-weight:800">${s.rating.toFixed(1)}</div>${stars(s.rating, s.reviews)}</div>
      <div style="flex:1;min-width:220px;gap:6px" class="stack">${dist.map(([n, c]) => `<div class="row small"><span style="width:12px">${n}</span><div style="flex:1;height:8px;background:var(--surface-2);border-radius:99px;overflow:hidden"><span style="display:block;height:100%;width:${(c / 32) * 100}%;background:var(--star)"></span></div><span class="muted" style="width:20px">${c}</span></div>`).join('')}</div>
    </div>
    <div class="card">${reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${r.date}</span></div><div class="mt-1">${stars(r.rating)}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('')}</div>`);
}

function renderSellForm() {
  const ui = state.ui;
  const ai = ui.aiResult;
  return sellerShell('seller/jual', `
    <div><h2>Jual Barang</h2><p class="muted">Isi informasi dengan jujur. Listing yang lengkap lebih cepat laku.</p></div>
    <form class="sell-layout" id="sellForm" onsubmit="App.submitListing(event)" oninput="App.updateFee()" novalidate>
      <div class="stack" style="gap:18px">
        <div class="card stack">
          <div class="card-title">${icon('camera')} Foto barang <span class="badge badge-warn">Wajib foto asli</span></div>
          <div class="photo-row" id="photoRow">
            ${Array.from({ length: 4 }, (_, i) => ui.photos[i]
              ? `<div class="photo-slot" style="background:url(${ui.photos[i]}) center/cover"></div>`
              : `<label class="photo-slot" style="cursor:pointer">${icon(i === 0 ? 'image-plus' : 'plus')}<input type="file" accept="image/*" multiple hidden onchange="App.addPhotos(this)" /></label>`).join('')}
          </div>
          <p class="hint">Minimal 1 foto, maks. 4. Tampilkan sisi depan, belakang, dan bagian yang minus. Dilarang foto dari katalog internet.</p>
        </div>

        <div class="card stack">
          <div class="card-title">${icon('file-text')} Informasi barang</div>
          <div class="field"><label>Nama barang *</label><input class="input" name="title" placeholder="cth. Meja Belajar Lipat Kayu" /></div>
          <div class="form-grid">
            <div class="field"><label>Kategori *</label><select class="select" name="cat"><option value="">Pilih kategori</option>${CATEGORIES.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
            <div class="field"><label>Ukuran / spesifikasi</label><input class="input" name="size" placeholder="cth. 60 x 40 cm, size L" /></div>
          </div>
          <div class="field"><label>Kondisi *</label>
            <div class="chips" id="condChips">${CONDITIONS.map((c) => `<button type="button" class="chip ${ui.sellCond === c ? 'active' : ''}" onclick="App.pickCond(this,'${c}')">${c}</button>`).join('')}</div></div>
          <div class="form-grid">
            <div class="field"><label>Harga beli baru</label><div class="input-group"><span>Rp</span><input name="newPrice" inputmode="numeric" placeholder="180000" /></div><span class="hint">Membantu AI menghitung harga wajar.</span></div>
            <div class="field"><label>Lama pemakaian (bulan)</label><input class="input" name="months" inputmode="numeric" placeholder="12" /></div>
          </div>
          <div class="field"><label>Kekurangan / minus *</label><textarea class="textarea" name="defects" placeholder="Jelaskan goresan, lecet, fungsi yang kurang, atau kelengkapan yang hilang. Tulis “Tidak ada” jika mulus."></textarea></div>
          <div class="field"><label>Alasan dijual</label><input class="input" name="reason" placeholder="cth. Pindah kost, sudah tidak terpakai" /></div>
        </div>

        <div class="card stack">
          <div class="card-title">${icon('map-pin')} Serah terima</div>
          <div class="form-grid">
            <div class="field"><label>Meeting point *</label><select class="select" name="mp"><option value="">Pilih titik temu</option>${MEETING_POINTS.map((m) => `<option ${state.user.mp === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
            <div class="field"><label>Kontak WhatsApp</label><div class="input-group"><span>+62</span><input name="wa" value="${esc(state.user.wa || '')}" placeholder="81234567890" /></div></div>
          </div>
        </div>
      </div>

      <aside>
        <div class="ai-panel stack" style="gap:12px" id="aiPanel">
          <div class="ai-head"><span class="ic-circle">${icon('sparkles')}</span><div>AI Partner<div class="small muted" style="font-weight:500">Rekomendasi harga otomatis</div></div></div>
          <div id="aiBody">${ai
            ? `<div class="ai-result"><div class="small muted">Kisaran harga wajar</div><div class="range">${rp(ai.min)} – ${rp(ai.max)}</div><p class="small muted mt-1">Berdasarkan ${ai.samples} listing sejenis dan kondisi “${esc(ai.cond)}”.</p>
                <button type="button" class="btn btn-ai btn-sm mt-2" onclick="App.useAiPrice()">Pakai ${rp(ai.mid)}</button></div>`
            : `<p class="small muted">Isi kategori, kondisi, dan harga beli baru, lalu minta AI mencarikan harga pasar.</p>`}</div>
          <button type="button" class="btn btn-ai" onclick="App.runAi()">${icon('wand-2')} ${ai ? 'Hitung ulang' : 'Cek harga pasar'}</button>
        </div>

        <div class="card stack">
          <div class="field"><label>Harga jual *</label><div class="input-group"><span>Rp</span><input name="price" id="priceInput" inputmode="numeric" placeholder="0" /></div><span class="hint" id="priceHint"></span></div>
          <div class="fee-box" id="feeBox"></div>
          <label class="checkbox"><input type="checkbox" name="honest" /> <span>Foto asli dan informasi kondisi barang sudah sesuai.</span></label>
          <p class="hint" id="sellErr" style="color:var(--danger)"></p>
          <button class="btn btn-accent btn-lg btn-block" type="submit">${icon('send')} Tayangkan barang</button>
        </div>
      </aside>
    </form>`);
}

function renderNotFound() {
  return `<div class="container page">${emptyState('map', 'Halaman tidak ditemukan', 'Sepertinya tautan ini salah atau barangnya sudah dihapus.', '<a class="btn btn-primary" href="#/">Kembali ke beranda</a>')}</div>`;
}

/* ================= Logika sell form ================= */
function readSellForm() {
  const f = $('#sellForm');
  if (!f) return null;
  const d = Object.fromEntries(new FormData(f));
  const num = (v) => Number(String(v || '').replace(/\D/g, '')) || 0;
  return { ...d, price: num(d.price), newPrice: num(d.newPrice), months: num(d.months), cond: state.ui.sellCond };
}

function updateFee() {
  const d = readSellForm();
  if (!d) return;
  const box = $('#feeBox');
  const hint = $('#priceHint');
  const { rate, fee } = listingFee(d.price);
  box.innerHTML = `
    <div class="row"><span class="muted">Harga jual</span><strong>${rp(d.price)}</strong></div>
    <div class="row"><span class="muted">Biaya listing (${Math.round(rate * 100)}%)</span><strong>${rp(fee)}</strong></div>
    <div class="row" style="border-top:1px solid var(--border);margin-top:6px;padding-top:8px"><span>Uang diterima saat COD</span><strong style="color:var(--primary)">${rp(d.price)}</strong></div>
    <div class="small muted mt-1">Biaya 5% (&lt; Rp100rb), 6% (Rp100–500rb), 7% (&gt; Rp500rb). Dibayar sekali saat barang ditayangkan.</div>`;
  const ai = state.ui.aiResult;
  if (ai && d.price) {
    hint.innerHTML = d.price < ai.min ? '⚠️ Di bawah kisaran wajar — Anda bisa pasang lebih tinggi.' : d.price > ai.max ? '⚠️ Di atas kisaran wajar — barang mungkin lebih lama laku.' : '✅ Harga Anda dalam kisaran wajar.';
  } else hint.textContent = '';
}

/* ================= Aksi (dipanggil dari HTML) ================= */
const App = {
  updateFee,

  search(e) {
    e.preventDefault();
    const q = new FormData(e.target).get('q').trim();
    go('/katalog' + (q ? '?q=' + encodeURIComponent(q) : ''));
  },

  toggleMenu(e) {
    e.stopPropagation();
    const dd = $('#userDropdown');
    dd.hidden = !dd.hidden;
  },

  setLoginRole(r) { state.ui.loginRole = r; render(); },
  setRegRole(r) { state.ui.regRole = r; render(); },

  login(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const err = $('#emailErr');
    if (!d.email || !d.email.toLowerCase().endsWith(CAMPUS_DOMAIN)) {
      err.textContent = `Gunakan email kampus (…@student.${CAMPUS_DOMAIN}).`;
      err.style.color = 'var(--danger)';
      return;
    }
    if (!d.password) { err.textContent = 'Kata sandi wajib diisi.'; err.style.color = 'var(--danger)'; return; }
    const name = d.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    App.signIn({ name, email: d.email, role: state.ui.loginRole, points: 90, prodi: 'Teknik Industri', mp: MEETING_POINTS[1] });
  },

  demo(role) {
    App.signIn(role === 'seller'
      ? { name: 'Alif Maulana', email: `alifmaulana@student.${CAMPUS_DOMAIN}`, role, points: 40, prodi: 'Teknik Telekomunikasi', nim: '104012400101', wa: '81234567890', mp: 'Kantin Asrama Putra' }
      : { name: 'Raditya Kemal', email: `raditya@student.${CAMPUS_DOMAIN}`, role, points: 90, prodi: 'Teknik Industri', nim: '104012600213', wa: '81298765432', mp: 'Gedung Kuliah Umum (GKU)' });
  },

  signIn(user) {
    state.user = user;
    save();
    toast(`Masuk sebagai ${user.role === 'seller' ? 'Penjual' : 'Pembeli'}`);
    go(user.role === 'seller' ? '/seller' : '/');
    render();
  },

  logout() {
    state.user = null;
    save();
    toast('Anda telah keluar', 'log-out');
    go('/');
  },

  switchRole(role, stay) {
    state.user.role = role;
    save();
    toast(`Beralih ke mode ${role === 'seller' ? 'Penjual' : 'Pembeli'}`, 'repeat');
    if (stay) render();
    else go(role === 'seller' ? '/seller' : '/');
    if (!stay) render();
  },

  forgot() {
    openModal(`<div class="modal-head"><h3>Reset kata sandi</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Masukkan email kampus. Kami akan mengirim tautan untuk membuat kata sandi baru.</p>
      <input class="input" placeholder="nama@student.${CAMPUS_DOMAIN}" />
      <button class="btn btn-primary" onclick="App.close();App.t('Tautan reset dikirim ke email Anda','mail')">Kirim tautan</button></div>`);
  },

  register(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const err = $('#regErr');
    if (!d.name || !d.email || !d.nim || !d.password) return (err.textContent = 'Lengkapi nama, email, NIM, dan kata sandi.');
    if (!d.email.toLowerCase().endsWith(CAMPUS_DOMAIN)) return (err.textContent = `Email harus berakhiran ${CAMPUS_DOMAIN}.`);
    if (d.password.length < 8) return (err.textContent = 'Kata sandi minimal 8 karakter.');
    if (!d.agree) return (err.textContent = 'Centang persetujuan syarat & ketentuan.');
    state.ui.regData = d;
    state.ui.regStep = 2;
    render();
  },

  otpNext(el, i) {
    el.value = el.value.replace(/\D/g, '');
    if (el.value && el.nextElementSibling) el.nextElementSibling.focus();
  },

  verifyOtp(e) {
    e.preventDefault();
    const code = [...e.target.querySelectorAll('.otp input')].map((i) => i.value).join('');
    if (code.length < 6) return toast('Masukkan 6 digit kode', 'alert-circle');
    const d = state.ui.regData;
    state.ui.regStep = 1;
    App.signIn({ name: d.name, email: d.email, nim: d.nim, prodi: d.prodi, angkatan: d.angkatan, wa: d.wa, role: state.ui.regRole, points: 25, mp: MEETING_POINTS[1] });
    setTimeout(() => toast('Akun terverifikasi! +25 poin bonus pendaftaran', 'party-popper'), 2700);
  },

  regBack() { state.ui.regStep = 1; render(); },
  toastResend() { toast('Kode baru dikirim', 'mail'); },

  toggleWish(e, id) {
    e.preventDefault();
    e.stopPropagation();
    if (!state.user) return go('/login');
    const on = state.wish.includes(id);
    state.wish = on ? state.wish.filter((x) => x !== id) : [...state.wish, id];
    save();
    toast(on ? 'Dihapus dari wishlist' : 'Disimpan ke wishlist', 'heart');
    render();
  },

  setParam(key, value) {
    const { parts, query } = parseHash();
    if (value) query.set(key, value); else query.delete(key);
    location.hash = '/' + (parts[0] || 'katalog') + '?' + query.toString();
  },

  setFilter(key, value, checked) {
    const { query } = parseHash();
    const vals = query.getAll(key).filter((v) => v !== value);
    if (checked) vals.push(value);
    query.delete(key);
    vals.forEach((v) => query.append(key, v));
    location.hash = '/katalog?' + query.toString();
  },

  resetFilters() { go('/katalog'); },
  toggleFilters() { state.ui.filtersOpen = !state.ui.filtersOpen; $('#filters').classList.toggle('open'); },

  pickThumb(el, color) {
    el.parentElement.querySelectorAll('div').forEach((d) => d.classList.remove('active'));
    el.classList.add('active');
    $('#gMain').style.background = color;
  },

  requestCod(id) {
    if (!state.user) return go('/login');
    if (isSeller()) return toast('Beralih ke mode Pembeli untuk mengajukan COD', 'repeat');
    const p = productById(id);
    const today = new Date();
    const dates = Array.from({ length: 5 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() + i + 1);
      return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    });
    openModal(`<div class="modal-head"><h3>Ajukan COD</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitCod(event,'${id}')">
        <div class="row" style="background:var(--surface-2);padding:10px;border-radius:12px"><span class="mini-thumb" style="background:${catOf(p.cat).color}">${productVisual(p)}</span><div><strong>${esc(p.title)}</strong><div class="small">${rp(p.price)}</div></div></div>
        <div class="field"><label>Meeting point</label><select class="select" name="mp">${MEETING_POINTS.map((m) => `<option ${m === p.mp ? 'selected' : ''}>${m}</option>`).join('')}</select><span class="hint">Penjual menyarankan: ${esc(p.mp)}</span></div>
        <div class="form-grid">
          <div class="field"><label>Tanggal</label><select class="select" name="date">${dates.map((d) => `<option>${d}</option>`).join('')}</select></div>
          <div class="field"><label>Jam</label><select class="select" name="hour">${['08.00', '10.00', '12.00', '13.00', '15.00', '16.30', '19.00'].map((h) => `<option>${h}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Catatan untuk penjual</label><textarea class="textarea" name="note" placeholder="cth. Boleh dites dulu? Saya bawa uang pas."></textarea></div>
        <div class="notice notice-green">${icon('shield-check')} Pembayaran dilakukan langsung saat bertemu, setelah barang dicek.</div>
        <button class="btn btn-primary btn-lg" type="submit">Kirim permintaan</button>
      </form>`);
  },

  submitCod(e, id) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    state.orders.unshift({ id: 'o' + Date.now(), product: id, mp: d.mp, time: `${d.date} · ${d.hour}`, note: d.note, status: 'Menunggu konfirmasi', reviewed: false });
    save();
    closeModal();
    toast('Permintaan COD terkirim ke penjual');
    go('/pesanan');
  },

  chat(id) {
    if (!state.user) return go('/login');
    const p = productById(id);
    const s = seller(p.seller);
    openModal(`<div class="modal-head"><h3 class="row">${icon('message-circle')} Hubungi penjual</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Anda akan diarahkan ke WhatsApp <strong>${esc(s.name)}</strong> dengan pesan otomatis:</p>
      <div style="background:#E7F7EE;padding:12px;border-radius:12px;font-size:14px">Halo kak, saya lihat <strong>${esc(p.title)}</strong> (${rp(p.price)}) di Prelove Campus. Masih tersedia?</div>
      <p class="small muted">Nomor penjual hanya terlihat setelah Anda menekan tombol di bawah.</p>
      <button class="btn btn-primary" onclick="App.close();App.t('Membuka WhatsApp… (simulasi)','external-link')">${icon('external-link')} Buka WhatsApp</button></div>`);
  },

  chatBuyer(name) { toast(`Membuka chat dengan ${name}… (simulasi)`, 'message-circle'); },

  report(id) {
    if (!state.user) return go('/login');
    openModal(`<div class="modal-head"><h3 class="row">${icon('flag')} Laporkan iklan</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="event.preventDefault();App.close();App.t('Laporan diterima. Admin meninjau maks. 1×24 jam','shield-check')">
        ${['Indikasi penipuan', 'Foto bukan foto asli', 'Barang sudah terjual tapi masih tayang', 'Harga tidak masuk akal', 'Barang terlarang', 'Lainnya'].map((r, i) => `<label class="filter-opt"><input type="radio" name="r" ${i === 0 ? 'checked' : ''} /> ${r}</label>`).join('')}
        <textarea class="textarea" placeholder="Detail tambahan (opsional)"></textarea>
        <button class="btn btn-primary" type="submit">Kirim laporan</button>
      </form>`);
  },

  finishOrder(id) {
    const o = state.orders.find((x) => x.id === id);
    const p = productById(o.product);
    o.status = 'Selesai';
    const earned = Math.floor(p.price / 1000);
    state.user.points = (state.user.points || 0) + earned;
    save();
    toast(`Transaksi selesai · +${earned} poin`, 'gift');
    render();
  },

  cancelOrder(id) {
    openModal(`<div class="modal-head"><h3>Batalkan pesanan?</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Penjual akan diberi tahu. Pembatalan berulang dapat menurunkan reputasi Anda.</p>
      <div class="row"><button class="btn btn-block" onclick="App.close()">Tidak</button><button class="btn btn-primary btn-block" style="background:var(--danger);border-color:var(--danger)" onclick="App.doCancel('${id}')">Ya, batalkan</button></div></div>`);
  },

  doCancel(id) {
    state.orders.find((x) => x.id === id).status = 'Dibatalkan';
    save(); closeModal(); toast('Pesanan dibatalkan', 'x-circle'); render();
  },

  reviewOrder(id) {
    state.ui.reviewStars = 5;
    openModal(`<div class="modal-head"><h3>Beri ulasan</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitReview(event,'${id}')">
        <div class="row" id="starPick" style="gap:6px">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="btn btn-ghost" style="padding:4px" onclick="App.pickStar(${n})">${icon('star')}</button>`).join('')}</div>
        <textarea class="textarea" name="text" placeholder="Bagaimana kondisi barang dan pengalaman COD-nya?"></textarea>
        <button class="btn btn-primary" type="submit">Kirim ulasan (+5 poin)</button>
      </form>`);
    App.pickStar(5);
  },

  pickStar(n) {
    state.ui.reviewStars = n;
    document.querySelectorAll('#starPick svg').forEach((s, i) => {
      s.style.color = i < n ? 'var(--star)' : 'var(--border)';
      s.style.fill = i < n ? 'var(--star)' : 'none';
      s.style.width = s.style.height = '28px';
    });
  },

  submitReview(e, id) {
    e.preventDefault();
    state.orders.find((x) => x.id === id).reviewed = true;
    state.user.points = (state.user.points || 0) + 5;
    save(); closeModal(); toast('Terima kasih! Ulasan terkirim · +5 poin', 'star'); render();
  },

  redeem(cost, value) {
    state.user.points -= cost;
    save();
    const code = 'PC' + Math.random().toString(36).slice(2, 8).toUpperCase();
    openModal(`<div class="modal-head"><h3>Voucher berhasil ditukar 🎉</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack" style="text-align:center"><p class="muted">Tunjukkan kode ini saat COD. Diskon ${rp(value)} ditanggung Prelove Campus.</p>
      <div style="font-size:28px;font-weight:800;letter-spacing:.12em;border:2px dashed var(--primary);border-radius:12px;padding:14px;color:var(--primary)">${code}</div>
      <button class="btn btn-primary" onclick="App.close()">Oke</button></div>`);
    render();
  },

  saveProfile(e) {
    e.preventDefault();
    Object.assign(state.user, Object.fromEntries(new FormData(e.target)));
    save(); toast('Profil disimpan'); render();
  },

  pickChip(el) {
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    el.classList.add('active');
  },

  fileChosen(input) {
    if (input.files[0]) input.parentElement.querySelector('span').textContent = input.files[0].name;
  },

  submitTicket(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (!d.desc || d.desc.trim().length < 10) return ($('#ticketErr').textContent = 'Ceritakan kronologi minimal 10 karakter.');
    const type = $('#ticketType .chip.active').textContent;
    const id = String(Math.floor(10000 + Math.random() * 89999));
    state.tickets.unshift({ id, type, desc: d.desc, date: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) });
    save();
    toast(`Tiket #${id} dibuat. Admin merespons maks. 1×24 jam`, 'ticket');
    render();
  },

  notifications() {
    const items = isSeller()
      ? [['handshake', 'Raditya K. mengajukan COD untuk Meja Belajar Lipat', '5 menit lalu'], ['star', 'Anda menerima ulasan bintang 5', '1 jam lalu'], ['sparkles', 'AI Partner: harga pasar keyboard naik 5%', 'Kemarin']]
      : [['calendar-check', 'COD Kalkulator Casio dijadwalkan Kamis 11.00', '10 menit lalu'], ['tag', 'Barang di wishlist turun harga: Jaket Varsity', '2 jam lalu'], ['gift', 'Anda mendapat 60 poin dari transaksi terakhir', '3 Nov']];
    openModal(`<div class="modal-head"><h3>Notifikasi</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      ${items.map(([ic, t, d]) => `<div class="row review" style="align-items:flex-start"><span class="ic-circle" style="background:var(--surface-2)">${icon(ic)}</span><div><div>${t}</div><div class="small muted">${d}</div></div></div>`).join('')}`);
  },

  // ---- seller ----
  codAction(id, status) {
    state.cod.find((c) => c.id === id).status = status;
    save();
    toast({ Dijadwalkan: 'COD diterima & dijadwalkan', Ditolak: 'Permintaan ditolak', Selesai: 'Transaksi selesai 🎉' }[status], status === 'Ditolak' ? 'x-circle' : 'check-circle-2');
    render();
  },

  codReschedule(id) {
    openModal(`<div class="modal-head"><h3>Usulkan waktu lain</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack">
        <div class="field"><label>Meeting point</label><select class="select">${MEETING_POINTS.map((m) => `<option>${m}</option>`).join('')}</select></div>
        <div class="form-grid"><div class="field"><label>Tanggal</label><input class="input" type="date" /></div><div class="field"><label>Jam</label><input class="input" type="time" value="13:00" /></div></div>
        <button class="btn btn-primary" onclick="App.close();App.t('Usulan jadwal dikirim ke pembeli','send')">Kirim usulan</button>
      </div>`);
  },

  setStatus(id, status) {
    state.statusOverride[id] = status;
    save();
    toast(`Status diperbarui: ${status}`);
  },

  deleteListing(id) {
    openModal(`<div class="modal-head"><h3>Hapus listing?</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Listing akan dihapus dari katalog. Biaya listing yang sudah dibayar tidak dapat dikembalikan.</p>
      <div class="row"><button class="btn btn-block" onclick="App.close()">Batal</button><button class="btn btn-primary btn-block" style="background:var(--danger);border-color:var(--danger)" onclick="App.doDelete('${id}')">Hapus</button></div></div>`);
  },

  doDelete(id) {
    state.removed.push(id);
    state.added = state.added.filter((p) => p.id !== id);
    save(); closeModal(); toast('Listing dihapus', 'trash-2'); render();
  },

  toastEdit() { toast('Form edit akan memakai tampilan yang sama dengan Jual Barang', 'pencil'); },

  addPhotos(input) {
    const files = [...input.files].slice(0, 4 - state.ui.photos.length);
    let pending = files.length;
    files.forEach((f) => {
      const r = new FileReader();
      r.onload = () => {
        state.ui.photos.push(r.result);
        if (--pending === 0) App.rerenderSellKeepingValues();
      };
      r.readAsDataURL(f);
    });
  },

  pickCond(el, c) {
    state.ui.sellCond = c;
    App.pickChip(el);
    updateFee();
  },

  rerenderSellKeepingValues() {
    const f = $('#sellForm');
    const vals = f ? Object.fromEntries(new FormData(f)) : {};
    render();
    const nf = $('#sellForm');
    Object.entries(vals).forEach(([k, v]) => {
      const el = nf.elements[k];
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    updateFee();
  },

  runAi() {
    const d = readSellForm();
    if (!d.cat || !d.cond || !d.newPrice) return toast('Isi kategori, kondisi, dan harga beli baru dulu', 'alert-circle');
    $('#aiBody').innerHTML = `<div class="row small" style="color:var(--ai);font-weight:600"><span class="loader"><i></i><i></i><i></i></span> Mencari harga pasar barang sejenis…</div>`;
    setTimeout(() => {
      const est = aiEstimate({ newPrice: d.newPrice, cond: d.cond, months: d.months || 6 });
      state.ui.aiResult = { ...est, cond: d.cond, samples: 12 + Math.floor(Math.random() * 30) };
      App.rerenderSellKeepingValues();
    }, 1300);
  },

  useAiPrice() {
    $('#priceInput').value = state.ui.aiResult.mid;
    updateFee();
  },

  submitListing(e) {
    e.preventDefault();
    const d = readSellForm();
    const err = $('#sellErr');
    const missing = [];
    if (!state.ui.photos.length) missing.push('foto');
    if (!d.title) missing.push('nama barang');
    if (!d.cat) missing.push('kategori');
    if (!d.cond) missing.push('kondisi');
    if (!d.defects) missing.push('kekurangan');
    if (!d.mp) missing.push('meeting point');
    if (!d.price) missing.push('harga jual');
    if (missing.length) return (err.textContent = 'Lengkapi: ' + missing.join(', ') + '.');
    if (!d.honest) return (err.textContent = 'Centang pernyataan kesesuaian foto & kondisi.');
    err.textContent = '';
    const { rate, fee } = listingFee(d.price);
    state.ui.pendingListing = d;
    openModal(`<div class="modal-head"><h3>Bayar biaya listing</h3><button class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack">
        <div class="fee-box">
          <div class="row"><span class="muted">${esc(d.title)}</span><strong>${rp(d.price)}</strong></div>
          <div class="row"><span class="muted">Biaya listing ${Math.round(rate * 100)}%</span><strong>${rp(fee)}</strong></div>
        </div>
        <div class="field"><label>Metode pembayaran</label>
          ${['QRIS', 'GoPay', 'OVO', 'DANA', 'Transfer Virtual Account'].map((m, i) => `<label class="filter-opt" style="border:1px solid var(--border);border-radius:10px;padding:10px 12px"><input type="radio" name="pay" ${i === 0 ? 'checked' : ''} /> ${m}</label>`).join('')}
        </div>
        <button class="btn btn-accent btn-lg" onclick="App.publishListing()">Bayar ${rp(fee)} & Tayangkan</button>
        <p class="small muted" style="text-align:center">Prototipe: tidak ada pembayaran sungguhan.</p>
      </div>`);
  },

  publishListing() {
    const d = state.ui.pendingListing;
    const ai = state.ui.aiResult || aiEstimate({ newPrice: d.newPrice || d.price * 2, cond: d.cond, months: d.months || 6 });
    const c = catOf(d.cat);
    state.added.unshift({
      id: 'n' + Date.now(), title: d.title, cat: d.cat, price: d.price, newPrice: d.newPrice || null,
      aiMin: ai.min, aiMax: ai.max, cond: d.cond, defects: d.defects, size: d.size || '-', usage: d.months ? `${d.months} bulan` : '-',
      reason: d.reason || '-', mp: d.mp, seller: MY_SELLER_ID, status: 'Tersedia', posted: 'Baru saja', ad: false, icon: c.icon, views: 0,
      photo: state.ui.photos[0] || null,
    });
    try { save(); } catch { /* foto besar bisa melebihi kuota localStorage */ }
    state.ui.photos = []; state.ui.sellCond = ''; state.ui.aiResult = null; state.ui.pendingListing = null;
    closeModal();
    toast('Barang berhasil ditayangkan! 🎉');
    go('/seller/listing');
  },

  scrollTo(id) {
    if (parseHash().parts.length) go('/');
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 80);
  },

  close: closeModal,
  t: toast,
};
window.App = App;

/* ================= Boot ================= */
window.addEventListener('hashchange', render);
document.addEventListener('click', (e) => {
  const dd = $('#userDropdown');
  if (dd && !dd.hidden && !e.target.closest('.user-menu')) dd.hidden = true;
});
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
render();
