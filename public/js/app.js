// Prelove Campus — Frontend terhubung penuh ke REST API backend (Express + SQLite).

const ANGKATAN_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];
const OTP_STORAGE_KEY = 'pc_pending_otp';

const state = {
  user: null,
  wishIds: [],
  unreadNotifs: 0,
  ui: {
    filtersOpen: false,
    regStep: 1,
    regRole: 'buyer',
    regData: null,
    devOtpHint: '',
    loginRole: 'buyer',
    photoFiles: [],     // { file, previewUrl } untuk unggahan baru
    existingPhotos: [], // URL foto lama saat mode edit
    sellCond: '',
    aiResult: null,
    editingId: null,
    editingOrigPrice: 0,
    pendingListing: null,
    pendingEditFd: null,
    reviewStars: 5,
    ticketProofName: '',
    lightboxPhotos: [],
    lightboxIdx: 0,
    lastCounterSync: 0,
  },
  booted: false,
  renderSeq: 0,
  lastRouteKey: null,
  lastFocusedEl: null,
};

const viewCache = {
  products: {},
  orders: {},
};

/* ================= Helpers ================= */
const $ = (sel) => document.querySelector(sel);
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;
const initials = (name) => String(name || 'PC').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
const isSeller = () => state.user?.role === 'seller';
const isBuyer = () => state.user?.role === 'buyer';

function productVisual(p) {
  const src = p.photo || (p.photos && p.photos[0]);
  return src ? `<img src="${esc(src)}" alt="${esc(p.title)}" loading="lazy">` : icon(p.icon || catOf(p.cat).icon);
}

function statusBadge(status) {
  const map = {
    'Tersedia': 'badge-green', 'Dipesan': 'badge-warn', 'Terjual': 'badge-danger',
    'Menunggu': 'badge-warn', 'Menunggu konfirmasi': 'badge-warn', 'Dijadwalkan': 'badge-ai',
    'Selesai': 'badge-green', 'Dibatalkan': 'badge-danger', 'Ditolak': 'badge-danger',
    'Diproses': 'badge-ai', 'Aktif': 'badge-green', 'Direservasi': 'badge-warn', 'Terpakai': 'badge-danger',
    'Kedaluwarsa': 'badge-warn', 'Ditindak': 'badge-green', 'Ditinjau': 'badge-warn',
  };
  return `<span class="badge ${map[status] || ''}">${esc(status)}</span>`;
}

function stars(rating, count) {
  const r = Number(rating || 0);
  const label = r > 0 ? r.toFixed(1) : 'Baru';
  return `<span class="stars">${icon('star')} ${label}</span>${count != null ? ` <span class="muted">(${count})</span>` : ''}`;
}

function toast(msg, ic = 'check-circle-2') {
  const t = $('#toast');
  t.innerHTML = icon(ic) + `<span>${esc(msg)}</span>`;
  t.hidden = false;
  refreshIcons();
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2800);
}

function openModal(html) {
  state.lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  refreshIcons();
  const focusEl = $('#modalBody')?.querySelector('input:not([type=hidden]), select, textarea, button[type=submit]');
  if (focusEl) setTimeout(() => focusEl.focus(), 10);
}
function closeModal() {
  const modal = $('#modal');
  if (modal && !modal.hidden) {
    modal.hidden = true;
    if (state.lastFocusedEl?.isConnected) {
      state.lastFocusedEl.focus();
    }
    state.lastFocusedEl = null;
  }
}
function refreshIcons() { if (window.lucide) lucide.createIcons(); }
function go(path) { location.hash = path; }

function pwFieldHtml({ name, id = '', label = '', extraLabelHtml = '', placeholder = '••••••••', autocomplete = 'off', minlength = 0, required = false }) {
  const inputId = id || `pw_${name}_${Math.random().toString(36).slice(2, 6)}`;
  const reqAttr = required ? ' required' : '';
  const minAttr = minlength ? ` minlength="${minlength}"` : '';
  return `<div class="field">
    ${label || extraLabelHtml ? `<div class="row between"><label for="${esc(inputId)}">${esc(label)}</label>${extraLabelHtml}</div>` : ''}
    <div class="pw-wrap">
      <input class="input" id="${esc(inputId)}" name="${esc(name)}" type="password" placeholder="${esc(placeholder)}" autocomplete="${esc(autocomplete)}"${minAttr}${reqAttr} />
      <button type="button" class="pw-toggle" aria-label="Tampilkan atau sembunyikan kata sandi" onclick="App.togglePw(this)">${icon('eye')}</button>
    </div>
  </div>`;
}

async function withBusy(triggerOrEvent, busyText, fn) {
  let btn = null;
  if (triggerOrEvent?.submitter instanceof HTMLElement) {
    btn = triggerOrEvent.submitter;
  } else if (triggerOrEvent?.target instanceof HTMLFormElement) {
    btn = triggerOrEvent.target.querySelector('button[type="submit"], button:not([type])');
  } else if (triggerOrEvent?.currentTarget instanceof HTMLElement) {
    btn = triggerOrEvent.currentTarget;
  } else if (triggerOrEvent instanceof HTMLElement) {
    btn = triggerOrEvent;
  } else if (typeof window !== 'undefined' && window.event?.target?.closest) {
    btn = window.event.target.closest('button');
  }
  if (btn?.dataset?.busy === '1') return;
  const prevHtml = btn ? btn.innerHTML : '';
  const prevDisabled = btn ? btn.disabled : false;
  if (btn) {
    btn.dataset.busy = '1';
    btn.disabled = true;
    if (busyText) btn.textContent = busyText;
  }
  try {
    return await fn();
  } finally {
    if (btn) {
      delete btn.dataset.busy;
      if (btn.isConnected) {
        btn.disabled = prevDisabled;
        btn.innerHTML = prevHtml;
        refreshIcons();
      }
    }
  }
}

function savePendingOtp() {
  try {
    sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify({
      regRole: state.ui.regRole,
      regData: state.ui.regData,
      devOtpHint: state.ui.devOtpHint,
    }));
  } catch { /* abaikan quota sessionStorage */ }
}

function loadPendingOtp() {
  try {
    const raw = sessionStorage.getItem(OTP_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed?.regData?.email) {
      state.ui.regRole = parsed.regRole || 'buyer';
      state.ui.regData = parsed.regData;
      state.ui.devOtpHint = parsed.devOtpHint || '';
      state.ui.regStep = 2;
      return true;
    }
  } catch { /* abaikan */ }
  return false;
}

function clearPendingOtp() {
  try { sessionStorage.removeItem(OTP_STORAGE_KEY); } catch { /* abaikan */ }
}

function waLink(waDigits, text) {
  const clean = String(waDigits || '').replace(/\D/g, '').replace(/^0/, '');
  if (!clean) return '';
  const full = clean.startsWith('62') ? clean : '62' + clean;
  return `https://wa.me/${full}?text=${encodeURIComponent(text || '')}`;
}

/* ================= Router & Data Loader ================= */
function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs || '') };
}

async function syncSession() {
  if (!Api.getToken()) {
    state.user = null;
    state.wishIds = [];
    state.unreadNotifs = 0;
    return;
  }
  try {
    const [{ user }, wishRes, notifRes] = await Promise.all([
      Api.me(),
      Api.getWishlist().catch(() => ({ ids: [] })),
      Api.getNotifications().catch(() => ({ unreadCount: 0 })),
    ]);
    state.user = user;
    state.wishIds = wishRes.ids || [];
    state.unreadNotifs = notifRes.unreadCount || 0;
  } catch {
    state.user = null;
    state.wishIds = [];
    state.unreadNotifs = 0;
    Api.setToken('');
  }
}

async function refreshCounters() {
  if (!state.user) return;
  try {
    const [wishRes, notifRes] = await Promise.all([
      Api.getWishlist().catch(() => ({ ids: state.wishIds })),
      Api.getNotifications().catch(() => ({ unreadCount: state.unreadNotifs })),
    ]);
    state.wishIds = wishRes.ids || [];
    state.unreadNotifs = notifRes.unreadCount || 0;
  } catch { /* abaikan */ }
}

function guardView(role, contentPromise) {
  if (!state.user) {
    return Promise.resolve(`<div class="container page"><div class="card empty">
      <div class="ic-circle">${icon('lock')}</div>
      <h3>Masuk dulu, yuk</h3><p class="mt-1">Halaman ini khusus mahasiswa yang sudah masuk dengan email kampus.</p>
      <div class="row mt-3" style="justify-content:center"><a class="btn btn-primary" href="#/login">Masuk</a><a class="btn" href="#/daftar">Daftar</a></div>
    </div></div>`);
  }
  if (role && state.user.role !== role) {
    const label = role === 'seller' ? 'Penjual' : 'Pembeli';
    return Promise.resolve(`<div class="container page"><div class="card empty">
      <div class="ic-circle">${icon('repeat')}</div>
      <h3>Halaman ini untuk mode ${label}</h3><p class="mt-1">Anda sedang di mode ${isSeller() ? 'Penjual' : 'Pembeli'}. Satu akun bisa beralih kapan saja.</p>
      <div class="row mt-3" style="justify-content:center"><button type="button" class="btn btn-primary" onclick="App.switchRole('${role}', true)">Beralih ke mode ${label}</button></div>
    </div></div>`);
  }
  return contentPromise();
}

async function resolveRoute(parts, query) {
  const root = parts[0] || '';
  if (state.user && (root === 'login' || root === 'daftar')) {
    const target = state.user.isAdmin ? '/admin' : (isSeller() ? '/seller' : '/');
    go(target);
    return `<div class="container page"><div class="card empty"><div class="loader"><i></i><i></i><i></i></div></div></div>`;
  }
  if (root === '') return renderHome();
  if (root === 'login') return renderLogin(parts, query);
  if (root === 'daftar') return renderRegister(parts, query);
  if (root === 'katalog') return renderCatalog(parts, query);
  if (root === 'produk') return renderDetail(parts);
  if (root === 'toko') return renderStore(parts);
  if (root === 'wishlist') return guardView('buyer', renderWishlist);
  if (root === 'pesanan') return guardView('buyer', renderOrders);
  if (root === 'poin') return guardView('buyer', renderPoints);
  if (root === 'profil') return guardView(null, renderProfile);
  if (root === 'pengaduan') return guardView(null, renderComplaint);
  if (root === 'seller') return guardView('seller', () => renderSellerRoute(parts, query));
  if (root === 'admin') return guardView(null, () => renderAdmin(query));
  return renderNotFound();
}

async function render() {
  const seq = ++state.renderSeq;
  if (!state.booted) {
    state.booted = true;
    await syncSession();
  } else if (state.user && Date.now() - (state.ui.lastCounterSync || 0) > 15_000) {
    state.ui.lastCounterSync = Date.now();
    refreshCounters().then(() => {
      if (seq === state.renderSeq) {
        $('#topbar').innerHTML = renderTopbar(parseHash().parts);
        refreshIcons();
      }
    });
  }
  if (seq !== state.renderSeq) return;

  const { parts, query } = parseHash();
  const isAuth = parts[0] === 'login' || parts[0] === 'daftar';

  $('#topbar').innerHTML = renderTopbar(parts);
  $('#footer').innerHTML = isAuth ? '' : renderFooter();
  $('#footer').hidden = isAuth;
  $('#bottomNav').innerHTML = renderBottomNav(parts);
  refreshIcons();

  if (seq === state.renderSeq && !$('#app').innerHTML) {
    $('#app').innerHTML = `<div class="container page"><div class="card empty"><div class="loader"><i></i><i></i><i></i></div><p class="mt-2">Memuat halaman…</p></div></div>`;
  }

  let html;
  try {
    html = await resolveRoute(parts, query);
  } catch (err) {
    html = `<div class="container page"><div class="card empty">
      <div class="ic-circle">${icon('alert-triangle')}</div>
      <h3>Terjadi kendala</h3><p class="mt-1">${esc(err.message || 'Gagal memuat data.')}</p>
      <div class="mt-3"><button type="button" class="btn btn-primary" onclick="App.reload()">Muat ulang</button></div>
    </div></div>`;
  }

  const routeKey = parts.join('/');
  const routeChanged = state.lastRouteKey !== routeKey;
  state.lastRouteKey = routeKey;

  if (seq !== state.renderSeq) return;
  $('#topbar').innerHTML = renderTopbar(parts);
  $('#app').innerHTML = html;
  $('#footer').innerHTML = isAuth ? '' : renderFooter();
  $('#footer').hidden = isAuth;
  $('#bottomNav').innerHTML = renderBottomNav(parts);
  refreshIcons();
  if (routeChanged) window.scrollTo(0, 0);
  afterRender(parts);
}

function afterRender(parts) {
  if (parts[0] === 'seller' && (parts[1] === 'jual' || parts[1] === 'edit')) {
    updateFee();
  }
}

/* ================= Layout ================= */
function navLinksFor(parts) {
  const cur = parts.join('/');
  let links;
  if (!state.user) {
    links = [
      ['', 'Beranda', '#/'],
      ['katalog', 'Katalog', '#/katalog'],
      ['cara-kerja', 'Cara Kerja', null, "App.scrollTo('cara-kerja')"],
    ];
  } else if (isSeller()) {
    links = [
      ['seller', 'Dashboard', '#/seller'],
      ['seller/listing', 'Listing Saya', '#/seller/listing'],
      ['seller/cod', 'Permintaan COD', '#/seller/cod'],
      ['katalog', 'Katalog', '#/katalog'],
    ];
  } else {
    links = [
      ['', 'Beranda', '#/'],
      ['katalog', 'Katalog', '#/katalog'],
      ['pesanan', 'Pesanan', '#/pesanan'],
      ['poin', 'Poin', '#/poin'],
    ];
  }
  return links.map(([p, label, href, onClick]) => {
    if (onClick) return `<button type="button" class="link-btn" style="padding:8px 12px;border-radius:8px;font-weight:500;color:var(--muted)" onclick="${onClick}">${label}</button>`;
    return `<a href="${href}" class="${cur === p ? 'active' : ''}">${label}</a>`;
  }).join('');
}

function renderTopbar(parts) {
  const u = state.user;
  const q = parts[0] === 'katalog' ? parseHash().query.get('q') || '' : '';
  const right = u
    ? `${isSeller()
        ? `<a class="btn btn-accent btn-sm hide-sm" href="#/seller/jual">${icon('plus')} Jual Barang</a>`
        : `<a class="icon-btn hide-sm" href="#/wishlist" title="Wishlist">${icon('heart')}</a>`}
       <button type="button" class="icon-btn notif-btn" title="Notifikasi" onclick="App.notifications()">${icon('bell')}${state.unreadNotifs > 0 ? '<span class="dot"></span>' : ''}</button>
       <div class="user-menu">
         <button type="button" class="user-menu-btn" onclick="App.toggleMenu(event)">
           <span class="avatar ${isSeller() ? 'alt' : ''}">${initials(u.name)}</span>
         </button>
         <div class="dropdown" id="userDropdown" hidden>
           <div class="dropdown-head">
             <div class="row"><strong>${esc(u.name)}</strong><span class="verified">${icon('badge-check')}</span></div>
             <div class="small muted">${esc(u.email)}</div>
             <span class="role-pill ${isSeller() ? 'role-seller' : 'role-buyer'} mt-1">${icon(isSeller() ? 'store' : 'shopping-bag')} Mode ${isSeller() ? 'Penjual' : 'Pembeli'}</span>
           </div>
           <button type="button" class="dd-item" onclick="App.switchRole('${isSeller() ? 'buyer' : 'seller'}')">${icon('repeat')} Beralih ke mode ${isSeller() ? 'Pembeli' : 'Penjual'}</button>
           <button type="button" class="dd-item" onclick="App.notifications()">${icon('bell')} Notifikasi ${state.unreadNotifs > 0 ? `<span class="badge badge-accent">${state.unreadNotifs}</span>` : ''}</button>
           <a href="#/profil">${icon('user')} Profil Saya</a>
           ${u.isAdmin ? `<a href="#/admin">${icon('shield')} Panel Admin</a>` : ''}
           ${isSeller() ? `<a href="#/toko/${esc(u.id)}">${icon('store')} Lihat Toko Saya</a>` : `<a href="#/poin">${icon('gift')} Poin Loyalitas</a>`}
           <a href="#/pengaduan">${icon('life-buoy')} Pusat Pengaduan</a>
           <button type="button" class="dd-item btn-danger" onclick="App.logout()">${icon('log-out')} Keluar</button>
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
      <div><h5>Bantuan</h5><ul><li><a href="#/pengaduan">Pusat Pengaduan</a></li><li><button type="button" class="link-btn" onclick="App.scrollTo('cara-kerja')">Cara Kerja</button></li><li><button type="button" class="link-btn" onclick="App.scrollTo('meeting-point')">Meeting Point</button></li></ul></div>
      <div><h5>Kontak</h5><ul><li class="muted">admin@prelovecampus.id</li><li class="muted">Respons maks. 1×24 jam</li></ul></div>
    </div>
    <div class="footer-bottom"><span>© 2026 Prelove Campus · Kelompok 7</span><span>Full-stack Edition (Express + SQLite) · <a href="img/CREDITS.md" target="_blank" rel="noopener" style="text-decoration:underline">Kredit foto</a></span></div>
  </div>`;
}

/* ================= Komponen ================= */
function productCard(p) {
  const s = p.sellerInfo || { name: 'Penjual', rating: 0 };
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const wished = state.wishIds.includes(p.id);
  return `<a class="p-card" href="#/produk/${esc(p.id)}">
    <div class="p-thumb ${p.status === 'Terjual' ? 'sold' : ''}" style="background:${c.color}">
      ${productVisual(p)}
      <div class="tl">
        ${p.ad ? `<span class="badge badge-accent">${icon('zap')} Unggulan</span>` : ''}
        ${p.status !== 'Tersedia' ? statusBadge(p.status) : ''}
      </div>
      ${!(state.user && p.seller === state.user.id) ? `<button type="button" class="wish ${wished ? 'on' : ''}" onclick="App.toggleWish(event,'${esc(p.id)}')" aria-label="Simpan">${icon('heart')}</button>` : ''}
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
  return `<div class="empty"><div class="ic-circle">${icon(ic)}</div><h3>${esc(title)}</h3><p class="mt-1">${esc(text)}</p>${action ? `<div class="mt-3">${action}</div>` : ''}</div>`;
}

/* ================= Halaman: Beranda ================= */
async function renderHome() {
  const [{ products: all }, statsRes] = await Promise.all([
    Api.listProducts(),
    Api.getStats().catch(() => null),
  ]);
  const products = all.filter((p) => p.status === 'Tersedia');
  const featured = products.filter((p) => p.ad).slice(0, 4);
  const latest = products.filter((p) => !p.ad).slice(0, 8);
  const hp = featured[0] || products[0] || all[0];
  const hpSeller = hp?.sellerInfo || { rating: 4.9, reviews: 32 };
  const stats = statsRes || { registeredStudents: 0, completedDeals: 0, avgRating: 4.8 };

  return `
  <section class="hero"><div class="container hero-grid">
    <div>
      <span class="badge badge-green">${icon('badge-check')} Khusus mahasiswa terverifikasi email kampus</span>
      <h1 class="mt-2">Barang kampus <span class="hl">layak pakai</span>, harga ramah uang saku.</h1>
      <p class="lead">Satu tempat jual-beli barang preloved antar mahasiswa. Harga wajar dibantu AI Partner, penjual terverifikasi, dan serah terima lewat COD di meeting point kampus.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="#/katalog">${icon('search')} Cari Barang</a>
        ${state.user
          ? (isSeller()
              ? `<a class="btn btn-lg" href="#/seller/jual">${icon('tag')} Mulai Jualan</a>`
              : `<button type="button" class="btn btn-lg" onclick="App.startSelling(this)">${icon('tag')} Mulai Jualan</button>`)
          : `<a class="btn btn-lg" href="#/daftar?role=seller">${icon('tag')} Mulai Jualan</a>`}
      </div>
      <div class="hero-stats">
        <div><strong>${stats.registeredStudents.toLocaleString('id-ID')}</strong><span class="muted small">Mahasiswa terdaftar</span></div>
        <div><strong>${stats.completedDeals.toLocaleString('id-ID')}</strong><span class="muted small">Transaksi selesai</span></div>
        <div><strong>${Number(stats.avgRating || 4.8).toFixed(1)}</strong><span class="muted small">Rata-rata rating</span></div>
      </div>
    </div>
    ${hp ? `<div class="hero-visual">
      <a class="hero-card" href="#/produk/${esc(hp.id)}">
        <div class="p-thumb" style="background:${catOf(hp.cat).color};border-radius:12px">${productVisual(hp)}
          <div class="tl">${hp.ad ? `<span class="badge badge-accent">${icon('zap')} Unggulan</span>` : `<span class="badge badge-green">Tersedia</span>`}</div></div>
        <div class="mt-2 row between"><strong>${esc(hp.title)}</strong><span class="p-price">${rp(hp.price)}</span></div>
        <div class="ai-check mt-2">
          <div class="row small" style="font-weight:700;color:var(--ai)">${icon('sparkles')} AI Partner: ${priceVerdict(hp).label}</div>
          <div class="small muted mt-1">Kisaran pasar ${rp(hp.aiMin)} – ${rp(hp.aiMax)} untuk kondisi “${esc(hp.cond)}”.</div>
        </div>
      </a>
      <div class="hero-float f1"><span class="ic-circle" style="background:var(--primary-50);color:var(--primary)">${icon('map-pin')}</span>COD di ${esc(hp.mp)}</div>
      <div class="hero-float f2"><span class="ic-circle" style="background:#FFF6DC;color:var(--star)">${icon('star')}</span>${hpSeller.rating > 0 ? hpSeller.rating.toFixed(1) : 'Baru'} · ${hpSeller.reviews} ulasan</div>
    </div>` : ''}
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
        ['sparkles', 'var(--ai-50)', 'var(--ai)', 'AI Partner', 'Rekomendasi kisaran harga otomatis berbasis kondisi & data pasar, plus rekomendasi barang sejenis.'],
        ['badge-check', 'var(--primary-50)', 'var(--primary)', 'Verifikasi Email Kampus', 'Hanya mahasiswa aktif dengan email kampus terverifikasi OTP. Profil penjual lengkap dengan rating & ulasan nyata.'],
        ['handshake', 'var(--accent-50)', 'var(--accent)', 'COD di Meeting Point', 'Ketemu di titik resmi kampus, cek barang langsung sebelum bayar. Tanpa ongkir, tanpa transfer duluan.'],
        ['layout-grid', '#F1ECFB', '#7B4FC9', 'Katalog Terpusat', 'Tidak perlu scroll di banyak grup dan menfess. Cari, filter kategori, kondisi, harga, dan lokasi dalam satu halaman.'],
        ['clipboard-check', '#FFF8DB', 'var(--warn)', 'Listing Transparan', 'Wajib foto asli, kondisi, kekurangan, ukuran, dan masa pakai. Status stok otomatis diperbarui saat COD selesai.'],
        ['gift', '#FCEBF0', '#C23B6A', 'Poin Loyalitas & Voucher', 'Setiap transaksi COD selesai & ulasan menghasilkan poin yang bisa ditukar voucher diskon saat COD.'],
      ].map(([ic, bg, fg, t, d]) => `<div class="card feature"><span class="ic-box" style="background:${bg};color:${fg}">${icon(ic)}</span><h3>${t}</h3><p class="muted">${d}</p></div>`).join('')}
    </div>
  </div></section>

  <section class="section" id="cara-kerja" style="background:var(--surface);border-top:1px solid var(--border);border-bottom:1px solid var(--border)"><div class="container">
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:40px" id="howGrid">
      <div>
        <div class="row" style="gap:8px"><span class="role-pill role-buyer">${icon('shopping-bag')} Untuk Pembeli</span></div>
        <div class="steps mt-3" style="grid-template-columns:1fr 1fr">
          ${[['Daftar', 'Pakai email kampus, verifikasi kode OTP.'], ['Cari barang', 'Filter kategori, kondisi, harga & meeting point.'], ['Ajukan COD', 'Pilih titik temu, jadwal, dan voucher diskon.'], ['Cek & bayar', 'Bayar di tempat, beri ulasan, dapat poin.']]
            .map(([t, d], i) => `<div class="step"><div class="step-num">${i + 1}</div><h4>${t}</h4><p class="muted small">${d}</p></div>`).join('')}
        </div>
      </div>
      <div>
        <div class="row" style="gap:8px"><span class="role-pill role-seller">${icon('store')} Untuk Penjual</span></div>
        <div class="steps mt-3" style="grid-template-columns:1fr 1fr">
          ${[['Foto barang', 'Unggah hingga 4 foto asli & isi kondisi serta minus.'], ['Cek harga AI', 'AI Partner menyarankan kisaran harga wajar.'], ['Tayangkan', 'Biaya listing 5–7% dari harga jual, sekali bayar.'], ['Terima COD', 'Konfirmasi jadwal, serahkan barang, terima uang.']]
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
      ${pwFieldHtml({
        name: 'password',
        id: 'pw',
        label: 'Kata sandi',
        extraLabelHtml: `<button type="button" class="link-btn small" style="color:var(--primary);font-weight:600" onclick="App.forgot()">Lupa kata sandi?</button>`,
        autocomplete: 'current-password',
      })}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Masuk sebagai ${state.ui.loginRole === 'seller' ? 'Penjual' : 'Pembeli'}</button>
      <div class="divider">atau coba cepat (akun demo)</div>
      <div class="row"><button type="button" class="btn btn-block" onclick="App.demo('buyer', this)">${icon('shopping-bag')} Demo Pembeli</button><button type="button" class="btn btn-block" onclick="App.demo('seller', this)">${icon('store')} Demo Penjual</button></div>
      <div class="row"><button type="button" class="btn btn-sm btn-block" onclick="App.demo('admin', this)">${icon('shield')} Demo Admin Moderasi</button></div>
      <p class="small muted" style="text-align:center">Belum punya akun? <a href="#/daftar" style="color:var(--primary);font-weight:700">Daftar sekarang</a></p>
    </form></div>
  </div>`;
}

function renderRegister(parts, query) {
  if (query.get('role')) state.ui.regRole = query.get('role');
  if (state.ui.regStep === 1 && !state.ui.regData) loadPendingOtp();
  const side = authSide('Gabung komunitas jual-beli mahasiswa', [
    ['mail-check', 'Daftar pakai email kampus', 'Verifikasi resmi lewat kode OTP 6 digit.'],
    ['shield-check', 'Aman & transparan', 'Rating, ulasan, dan fitur lapor penipuan.'],
    ['gift', 'Dapat poin loyalitas', 'Tukar poin jadi voucher diskon COD.'],
  ]);

  if (state.ui.regStep === 2) {
    const email = state.ui.regData?.email || '';
    return `<div class="auth-wrap">${side}
      <div class="auth-main"><form class="auth-box stack" onsubmit="App.verifyOtp(event)">
        <span class="ic-circle" style="width:56px;height:56px;background:var(--primary-50);color:var(--primary)">${icon('mail-check')}</span>
        <div><h1>Verifikasi email kampus</h1><p class="muted mt-1">Kami mengirim 6 digit kode ke <strong>${esc(email)}</strong>. Anda juga dapat langsung tempel (paste) 6 digit kode.</p></div>
        <div class="otp">${Array.from({ length: 6 }, (_, i) => `<input maxlength="1" inputmode="numeric" aria-label="Digit OTP ${i + 1}" oninput="App.otpNext(this, ${i})" onkeydown="App.otpKey(event, this, ${i})" onpaste="App.otpPaste(event)" />`).join('')}</div>
        ${state.ui.devOtpHint ? `<div class="notice notice-green small">${icon('terminal')} Mode lokal (tanpa SMTP): kode OTP Anda adalah <strong id="devOtpCode">${esc(state.ui.devOtpHint)}</strong></div>` : '<p class="small muted">Periksa kotak masuk email kampus Anda.</p>'}
        <p class="hint" id="otpErr" style="color:var(--danger)"></p>
        <button class="btn btn-primary btn-lg btn-block" type="submit">Verifikasi & Buat Akun</button>
        <div class="row between small"><button type="button" class="link-btn muted" onclick="App.regBack()">${icon('arrow-left')} Ubah data</button><button type="button" class="link-btn" style="color:var(--primary);font-weight:600" onclick="App.resendRegOtp(this)">Kirim ulang kode</button></div>
      </form></div></div>`;
  }

  return `<div class="auth-wrap">${side}
    <div class="auth-main"><form class="auth-box stack" onsubmit="App.register(event)" novalidate>
      <div><h1>Buat akun</h1><p class="muted mt-1">Saya ingin bergabung sebagai:</p></div>
      ${roleSelect(state.ui.regRole, 'App.setRegRole')}
      <div class="field"><label>Nama lengkap</label><input class="input" name="name" placeholder="Nama sesuai KTM" /></div>
      <div class="field"><label>Email kampus</label><input class="input" name="email" type="email" placeholder="nama@student.${CAMPUS_DOMAIN}" /><span class="hint">Hanya email resmi berakhiran @${CAMPUS_DOMAIN} / @student.${CAMPUS_DOMAIN}.</span></div>
      <div class="form-grid">
        <div class="field"><label>NIM</label><input class="input" name="nim" inputmode="numeric" placeholder="1040xxxxxxxx" /></div>
        <div class="field"><label>Angkatan</label><select class="select" name="angkatan">${ANGKATAN_YEARS.map((y) => `<option>${y}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Program studi</label><input class="input" name="prodi" placeholder="cth. Teknik Industri" /></div>
      <div class="field"><label>No. WhatsApp</label><div class="input-group"><span>+62</span><input name="wa" inputmode="tel" placeholder="81234567890" /></div><span class="hint">Dipakai untuk koordinasi COD setelah pengajuan dibuat.</span></div>
      ${pwFieldHtml({ name: 'password', label: 'Kata sandi', placeholder: 'Minimal 8 karakter', autocomplete: 'new-password' })}
      <label class="checkbox"><input type="checkbox" name="agree" /> <span>Saya setuju dengan Syarat & Ketentuan serta berkomitmen jujur soal kondisi barang.</span></label>
      <p class="hint" id="regErr" style="color:var(--danger)"></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Lanjut verifikasi email</button>
      <p class="small muted" style="text-align:center">Sudah punya akun? <a href="#/login" style="color:var(--primary);font-weight:700">Masuk</a></p>
    </form></div></div>`;
}

/* ================= Halaman: Katalog ================= */
async function renderCatalog(parts, query) {
  const apiParams = new URLSearchParams(query.toString());
  const page = Math.max(1, parseInt(apiParams.get('page'), 10) || 1);
  apiParams.set('page', String(page));
  apiParams.set('limit', '12');

  const { products: list, total, totalPages, priceRangeInvalid } = await Api.listProducts(apiParams.toString());
  const q = query.get('q') || '';
  const cat = query.get('cat') || '';
  const conds = query.getAll('cond');
  const mp = query.get('mp') || '';
  const min = Number(String(query.get('min') || '').replace(/\D/g, '')) || 0;
  const max = Number(String(query.get('max') || '').replace(/\D/g, '')) || 0;
  const sort = query.get('sort') || 'rel';
  const showAll = query.get('all') === '1';
  const fair = query.get('fair') === '1';

  const title = cat ? catOf(cat).name : q ? `Hasil untuk “${esc(q)}”` : 'Semua Barang';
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
          <div class="price-row"><input class="input" placeholder="Min" inputmode="numeric" value="${min || ''}" onchange="App.setPriceParam('min',this.value)" /><input class="input" placeholder="Maks" inputmode="numeric" value="${max || ''}" onchange="App.setPriceParam('max',this.value)" /></div>
          <label class="filter-opt mt-1"><input type="checkbox" ${fair ? 'checked' : ''} onchange="App.setParam('fair',this.checked?'1':'')" /> <span class="row" style="gap:5px">${icon('sparkles')} Harga wajar (AI)</span></label>
        </div>
        <div class="filter-group"><h4>Meeting point</h4>
          <select class="select" onchange="App.setParam('mp',this.value)"><option value="">Semua lokasi</option>${MEETING_POINTS.map((m) => `<option ${mp === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
        </div>
        <div class="filter-group"><h4>Status stok</h4>
          <label class="filter-opt"><input type="checkbox" ${showAll ? 'checked' : ''} onchange="App.setParam('all',this.checked?'1':'')" /> Tampilkan yang sudah terjual</label>
        </div>
        <button type="button" class="btn btn-sm" onclick="App.resetFilters()">${icon('rotate-ccw')} Reset filter</button>
      </aside>
      <div>
        <div class="toolbar">
          <div><h2 style="font-size:22px">${title}</h2><span class="muted small">${total ?? list.length} barang ditemukan</span></div>
          <div class="row">
            <button type="button" class="btn btn-sm filter-toggle" onclick="App.toggleFilters()">${icon('sliders-horizontal')} Filter</button>
            <select class="select" style="width:auto;padding:8px 12px" onchange="App.setParam('sort',this.value)">
              ${[['rel', 'Paling relevan'], ['new', 'Terbaru'], ['low', 'Harga terendah'], ['high', 'Harga tertinggi'], ['rating', 'Rating penjual']].map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="chips" style="margin-bottom:16px">
          <button type="button" class="chip ${!cat ? 'active' : ''}" onclick="App.setParam('cat','')">Semua</button>
          ${CATEGORIES.map((c) => `<button type="button" class="chip ${cat === c.id ? 'active' : ''}" onclick="App.setParam('cat','${c.id}')">${c.name}</button>`).join('')}
        </div>
        ${priceRangeInvalid
          ? `<div class="card">${emptyState('alert-circle', 'Rentang harga terbalik', `Harga minimum (${rp(min)}) lebih besar dari maksimum (${rp(max)}).`, `<button type="button" class="btn btn-primary" onclick="App.swapPriceRange(${min},${max})">Tukar Min ↔ Maks</button>`)}</div>`
          : (list.length
              ? `<div class="product-grid">${list.map(productCard).join('')}</div>`
              : `<div class="card">${emptyState('search-x', 'Barang belum ditemukan', 'Coba kata kunci lain atau longgarkan filter. Barang baru diunggah setiap hari!', '<button type="button" class="btn" onclick="App.resetFilters()">Reset filter</button>')}</div>`)}
        ${totalPages > 1 ? `<div class="row between mt-4">
          <button type="button" class="btn btn-sm" ${page <= 1 ? 'disabled style="opacity:.5"' : `onclick="App.setParam('page', ${page - 1})"`}>${icon('chevron-left')} Sebelumnya</button>
          <span class="small muted">Halaman <strong>${page}</strong> dari <strong>${totalPages}</strong></span>
          <button type="button" class="btn btn-sm" ${page >= totalPages ? 'disabled style="opacity:.5"' : `onclick="App.setParam('page', ${page + 1})"`}>Berikutnya ${icon('chevron-right')}</button>
        </div>` : ''}
      </div>
    </div>
  </div>`;
}

/* ================= Halaman: Detail produk ================= */
async function renderDetail(parts) {
  let data;
  try {
    data = await Api.getProduct(parts[1]);
  } catch (err) {
    if (err.status === 404) return renderNotFound();
    throw err;
  }

  const { product: p, reviews, similar, comments = [] } = data;
  viewCache.products[p.id] = p;
  const s = p.sellerInfo;
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const mine = state.user && p.seller === state.user.id;
  const wished = state.wishIds.includes(p.id);
  const lo = p.aiMin * 0.75, hi = p.aiMax * 1.25;
  const pct = (n) => Math.min(96, Math.max(4, ((n - lo) / (hi - lo)) * 100));
  const photos = p.photos?.length ? p.photos : (p.photo ? [p.photo] : []);
  state.ui.lightboxPhotos = photos;
  state.ui.lightboxIdx = 0;
  const hasSavings = Boolean(p.newPrice && p.price < p.newPrice);
  const savingsPct = hasSavings ? Math.round((1 - p.price / p.newPrice) * 100) : 0;

  let cta;
  if (mine) {
    cta = `<div class="notice notice-warn">${icon('info')} Ini barang Anda. Kelola status dan detailnya dari dashboard.</div>
      <div class="cta-row">
        <a class="btn btn-accent btn-lg" href="#/seller/edit/${esc(p.id)}">${icon('pencil')} Edit Listing</a>
        <a class="btn btn-lg" href="#/seller/listing">${icon('package')} Kelola Listing</a>
      </div>`;
  } else if (p.status === 'Terjual') {
    cta = `<div class="notice notice-warn">${icon('info')} Barang ini sudah terjual. Lihat barang sejenis di bawah.</div>`;
  } else {
    cta = `<div class="cta-row">
        <button type="button" class="btn btn-primary btn-lg" onclick="App.requestCod('${esc(p.id)}')" ${p.status === 'Dipesan' ? 'disabled style="opacity:.55;cursor:not-allowed"' : ''}>${icon('handshake')} ${p.status === 'Dipesan' ? 'Sedang dipesan' : 'Ajukan COD'}</button>
        <button type="button" class="btn btn-lg" onclick="App.chat('${esc(p.id)}')">${icon('message-circle')} Chat Penjual</button>
        <button type="button" class="icon-btn" style="width:48px;height:48px" onclick="App.toggleWish(event,'${esc(p.id)}')" title="Simpan">${icon('heart', wished ? 'filled-heart' : '')}</button>
      </div>
      <div class="notice notice-green">${icon('shield-check')} Bayar di tempat setelah barang dicek. Jangan transfer atau DP sebelum bertemu.</div>`;
  }

  return `<div class="container page">
    <div class="breadcrumb"><a href="#/">Beranda</a>${icon('chevron-right')}<a href="#/katalog">Katalog</a>${icon('chevron-right')}<a href="#/katalog?cat=${c.id}">${c.name}</a>${icon('chevron-right')}<span>${esc(p.title)}</span></div>
    <div class="detail">
      <div class="detail-left">
        <div class="gallery"><div class="gallery-main ${photos.length ? 'zoomable' : ''}" id="gMain" style="background:${c.color}" ${photos.length ? 'onclick="App.openLightbox()"' : ''}>
          ${photos.length ? `<img id="gMainImg" src="${esc(photos[0])}" alt="${esc(p.title)}">` : icon(p.icon || c.icon)}
          <div class="tl" style="position:absolute;top:14px;left:14px;display:flex;gap:6px">${p.ad ? `<span class="badge badge-accent">${icon('zap')} Unggulan</span>` : ''}${statusBadge(p.status)}</div>
          <span class="badge" style="position:absolute;bottom:14px;left:14px;background:rgba(255,255,255,.9)">${icon('camera')} Foto asli penjual</span>
          ${photos.length ? `<span class="gallery-zoom-hint">${icon('zoom-in')} Perbesar</span>` : ''}
        </div>
        <div class="gallery-thumbs">${photos.map((url, i) => `<div class="${i === 0 ? 'active' : ''}" onclick="App.pickPhoto(this,'${esc(url)}',${i})"><img src="${esc(url)}" alt="Foto ${i + 1}"></div>`).join('')}</div></div>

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
          ${hasSavings ? `<span class="badge badge-green mt-1">Hemat ${savingsPct}% dari harga baru</span>` : ''}
        </div>

        <div class="ai-check">
          <div class="row between"><div class="row" style="font-weight:700;color:var(--ai)">${icon('sparkles')} Cek Harga AI Partner</div><span class="badge ${v.cls}">${icon(v.icon)} ${v.label}</span></div>
          <div class="range-bar"><span class="pin" style="left:${pct(p.price)}%">Harga ini</span></div>
          <div class="row between small muted"><span>Murah</span><span>Kisaran wajar <strong style="color:var(--text)">${rp(p.aiMin)} – ${rp(p.aiMax)}</strong></span><span>Mahal</span></div>
          <p class="small muted mt-1">Dihitung dari data pasar barang sejenis untuk kondisi “${esc(p.cond)}” dan lama pakai ${esc(p.usage)}.</p>
        </div>

        <div class="card" style="padding:16px">
          <div class="row" style="gap:10px"><span class="ic-circle" style="background:var(--primary-50);color:var(--primary)">${icon('map-pin')}</span>
            <div><div class="small muted">Meeting point COD</div><strong>${esc(p.mp)}</strong></div></div>
        </div>

        ${cta}

        <a class="card seller-box" href="#/toko/${esc(s.id)}" style="padding:16px">
          <span class="avatar lg ${state.user && s.id === state.user.id && isSeller() ? 'alt' : ''}">${initials(s.name)}</span>
          <div style="flex:1">
            <div class="row" style="gap:6px"><strong>${esc(s.name)}</strong><span class="verified">${icon('badge-check')}</span></div>
            <div class="small muted">${esc(s.prodi)} · ${s.angkatan}</div>
            <div class="row small mt-1 wrap">${stars(s.rating, s.reviews)}<span class="muted">· ${s.sold} terjual · Balas ${esc(s.response)}</span></div>
          </div>
          ${icon('chevron-right')}
        </a>

        ${!mine ? `<button type="button" class="btn btn-ghost btn-sm btn-danger" style="align-self:flex-start" onclick="App.report('${esc(p.id)}')">${icon('flag')} Laporkan iklan ini</button>` : ''}
      </div>
    </div>

    ${reviews.length ? `<div class="card mt-4"><div class="row between"><div class="card-title">${icon('message-square-quote')} Ulasan untuk penjual</div>${s.reviews > reviews.length ? `<a href="#/toko/${esc(s.id)}" class="small" style="color:var(--primary);font-weight:600">Lihat semua (${s.reviews})</a>` : ''}</div>
      ${reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${esc(r.date)}</span></div><div class="row wrap mt-1" style="gap:8px">${stars(r.rating)}${r.productTitle ? `<span class="small muted">· Membeli: ${esc(r.productTitle)}</span>` : ''}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('')}
    </div>` : ''}

    <div class="card mt-4 stack" id="productQaCard">
      <div class="row between"><div class="card-title">${icon('messages-square')} Diskusi &amp; Tanya Penjual (${comments.length})</div></div>
      ${comments.length
        ? `<div class="stack" id="commentList" style="gap:10px">${comments.map((cm) => `
          <div class="comment-item">
            <div class="row between wrap">
              <div class="row" style="gap:6px"><strong>${esc(cm.authorName)}</strong>${cm.isSeller ? `<span class="badge badge-accent">Penjual</span>` : `<span class="small muted">${esc(cm.authorProdi)}</span>`}</div>
              <span class="small muted">${esc(cm.time)}</span>
            </div>
            <p class="mt-1">${esc(cm.body)}</p>
          </div>`).join('')}</div>`
        : `<p class="muted small">Belum ada pertanyaan. Tanya kondisi barang, kelengkapan, atau jadwal COD langsung di sini.</p>`}
      ${state.user
        ? `<form class="stack" style="gap:10px" onsubmit="App.submitComment(event,'${esc(p.id)}')">
            <div class="field"><textarea class="textarea" name="body" minlength="2" maxlength="500" required placeholder="${mine ? 'Balas pertanyaan calon pembeli di sini…' : 'Tanya penjual soal minus, kelengkapan, atau lokasi COD…'}"></textarea></div>
            <div><button class="btn btn-primary btn-sm" type="submit">${icon('send')} Kirim ${mine ? 'balasan' : 'pertanyaan'}</button></div>
          </form>`
        : `<div class="row"><a class="btn btn-sm btn-primary" href="#/login">${icon('log-in')} Masuk untuk bertanya</a></div>`}
    </div>

    ${similar.length ? `<section class="mt-4"><div class="section-head"><div><span class="eyebrow" style="color:var(--ai)">${icon('sparkles')} Rekomendasi AI</span><h2 class="mt-1">Barang sejenis</h2></div></div>
      <div class="product-grid">${similar.map(productCard).join('')}</div></section>` : ''}
  </div>`;
}

/* ================= Halaman: Toko penjual ================= */
async function renderStore(parts) {
  let data;
  try {
    data = await Api.getStore(parts[1]);
  } catch (err) {
    if (err.status === 404) return renderNotFound();
    throw err;
  }

  const { seller: s, items, reviews } = data;
  const trusted = s.rating >= 4.7;
  return `<div class="container page">
    <div class="card">
      <div class="row wrap" style="gap:18px">
        <span class="avatar lg">${initials(s.name)}</span>
        <div style="flex:1;min-width:220px">
          <div class="row" style="gap:6px"><h2>${esc(s.name)}</h2><span class="verified">${icon('badge-check')}</span></div>
          <div class="muted">${esc(s.prodi)} · Angkatan ${s.angkatan} · Bergabung ${esc(s.joined)}</div>
          <div class="row wrap mt-1">
            <span class="badge badge-green">${icon('mail-check')} Email kampus terverifikasi</span>
            ${trusted ? `<span class="badge badge-accent">${icon('award')} Penjual Terpercaya</span>` : ''}
          </div>
        </div>
      </div>
      <div class="stat-grid mt-3">
        <div class="stat"><div class="label">${icon('star')} Rating</div><div class="value">${s.rating > 0 ? s.rating.toFixed(1) : 'Baru'}</div><div class="small muted">${s.reviews} ulasan</div></div>
        <div class="stat"><div class="label">${icon('package-check')} Terjual</div><div class="value">${s.sold}</div><div class="small muted">barang terjual</div></div>
        <div class="stat"><div class="label">${icon('package')} Listing aktif</div><div class="value">${s.activeListings}</div></div>
        <div class="stat"><div class="label">${icon('timer')} Waktu balas</div><div class="value" style="font-size:20px">${esc(s.response)}</div></div>
      </div>
    </div>
    <div class="section-head mt-4"><h2>Barang dari ${esc(s.name.split(' ')[0])}</h2></div>
    <div class="product-grid">${items.map(productCard).join('') || '<p class="muted">Belum ada barang.</p>'}</div>
    <div class="card mt-4"><div class="card-title">${icon('message-square-quote')} Ulasan (${reviews.length})</div>
      ${reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${esc(r.date)}</span></div><div class="row wrap mt-1" style="gap:8px">${stars(r.rating)}${r.productTitle ? `<span class="small muted">· Membeli: ${esc(r.productTitle)}</span>` : ''}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('') || '<p class="muted mt-1">Belum ada ulasan.</p>'}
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

async function renderWishlist() {
  const { items, ids } = await Api.getWishlist();
  state.wishIds = ids;
  return buyerShell('wishlist', `
    <div><h2>Wishlist</h2><p class="muted">${items.length} barang disimpan. Status stok diperbarui langsung dari database.</p></div>
    ${items.length ? `<div class="product-grid">${items.map(productCard).join('')}</div>` : `<div class="card">${emptyState('heart', 'Wishlist masih kosong', 'Tekan ikon hati di barang yang Anda suka untuk menyimpannya.', '<a class="btn btn-primary" href="#/katalog">Jelajahi katalog</a>')}</div>`}`);
}

async function renderOrders() {
  const { orders } = await Api.getBuyerOrders();
  return buyerShell('pesanan', `
    <div><h2>Pesanan COD</h2><p class="muted">Pantau jadwal temu, gunakan voucher, dan beri ulasan setelah transaksi selesai.</p></div>
    <div class="card" style="padding:6px 20px">
      ${orders.length ? orders.map((o) => {
        viewCache.orders[o.id] = o;
        const cashDue = o.finalPrice ?? Math.max(0, o.productPrice - (o.discountAmount || 0));
        return `
        <div class="cod-card">
          <a href="#/produk/${esc(o.product)}" class="mini-thumb" style="background:${catOf(o.productCat).color};width:64px;height:64px">${o.productPhoto ? `<img src="${esc(o.productPhoto)}" alt="">` : icon(catOf(o.productCat).icon)}</a>
          <div style="flex:1;min-width:0">
            <div class="row between wrap"><strong>${esc(o.productTitle)}</strong>${statusBadge(o.status)}</div>
            <div class="small muted mt-1">Harga: ${rp(o.productPrice)}${o.discountAmount ? ` · <span style="color:var(--primary);font-weight:600">Diskon ${rp(o.discountAmount)} (${esc(o.voucherCode)})</span>` : ''} · Penjual ${esc(o.sellerName)}</div>
            <div class="small mt-1">Bayar tunai saat COD: <strong style="color:var(--primary)">${rp(cashDue)}</strong></div>
            <div class="row wrap small mt-1" style="gap:14px"><span class="row" style="gap:5px">${icon('map-pin')} ${esc(o.mp)}</span><span class="row" style="gap:5px">${icon('calendar')} ${esc(o.time)}</span></div>
            ${o.note ? `<div class="small mt-1" style="background:var(--surface-2);padding:8px 10px;border-radius:8px"><strong>Catatan Anda:</strong> “${esc(o.note)}”</div>` : ''}
            ${o.sellerNote ? `<div class="small mt-1" style="background:var(--ai-50);padding:8px 10px;border-radius:8px"><strong>Usulan penjual:</strong> “${esc(o.sellerNote)}”</div>` : ''}
            ${o.cancelReason ? `<div class="small mt-1" style="background:var(--danger-50);color:var(--danger);padding:8px 10px;border-radius:8px"><strong>Alasan pembatalan:</strong> ${esc(o.cancelReason)}</div>` : ''}
            ${o.status === 'Dijadwalkan' && o.handoverCode ? `<div class="notice notice-green small mt-2" style="padding:10px 12px">${icon('key-round')} <div><strong>Kode Serah Terima COD: <span style="font-size:16px;letter-spacing:.12em">${esc(o.handoverCode)}</span></strong><div class="small muted">Berikan kode ini ke penjual hanya setelah barang dicek &amp; dibayar.</div></div></div>` : ''}
            ${o.rescheduleStatus === 'pending_buyer' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status) ? `<div class="notice notice-warn small mt-2">${icon('calendar-clock')} Penjual mengusulkan jadwal baru. Setujui atau ajukan waktu lain.</div>` : ''}
            ${o.rescheduleStatus === 'pending_seller' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status) ? `<div class="small muted mt-1">${icon('clock')} Menunggu persetujuan jadwal baru dari penjual…</div>` : ''}
            ${o.rescheduleStatus === 'accepted' ? `<div class="small mt-1" style="color:var(--primary);font-weight:600">${icon('check-circle-2')} Jadwal COD telah disepakati bersama</div>` : ''}
            <div class="row wrap mt-2">
              ${o.rescheduleStatus === 'pending_buyer' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status) ? `<button type="button" class="btn btn-sm btn-accent" onclick="App.confirmSchedule('${esc(o.id)}')">${icon('check')} Setujui Jadwal</button>` : ''}
              ${o.status === 'Dijadwalkan' ? `<button type="button" class="btn btn-sm btn-primary" onclick="App.finishOrder('${esc(o.id)}')">${icon('check')} Barang sudah diterima</button>` : ''}
              ${['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status) ? `<button type="button" class="btn btn-sm" onclick="App.codReschedule('${esc(o.id)}')">${icon('calendar-clock')} Ubah jadwal</button><button type="button" class="btn btn-sm" onclick="App.chatFromOrder('${esc(o.id)}')">${icon('message-circle')} Chat</button><button type="button" class="btn btn-sm btn-ghost btn-danger" onclick="App.cancelOrder('${esc(o.id)}', false)">Batalkan</button>` : ''}
              ${o.status === 'Selesai' && !o.reviewed ? `<button type="button" class="btn btn-sm btn-accent" onclick="App.reviewOrder('${esc(o.id)}')">${icon('star')} Beri ulasan</button>` : ''}
              ${o.status === 'Selesai' && o.reviewed ? `<span class="small muted row" style="gap:5px">${icon('check-circle-2')} Ulasan terkirim</span>` : ''}
            </div>
          </div>
        </div>`;
      }).join('') : emptyState('receipt', 'Belum ada pesanan', 'Ajukan COD dari halaman barang untuk mulai bertransaksi.', '<a class="btn btn-primary" href="#/katalog">Cari barang</a>')}
    </div>`);
}

async function renderPoints() {
  const { balance, history, vouchers } = await Api.getPoints();
  state.user.points = balance;
  const tiers = [[50, 5000], [100, 12000], [200, 25000]];
  const next = tiers.find(([t]) => t > balance) || tiers[2];

  return buyerShell('poin', `
    <div class="points-hero">
      <div><div class="small" style="opacity:.85">Poin Anda</div><div class="big">${balance}</div>
        <div class="small mt-1" style="opacity:.85">${balance >= next[0] ? 'Bisa ditukar sekarang!' : `${next[0] - balance} poin lagi untuk voucher ${rp(next[1])}`}</div>
        <div class="progress" style="width:240px"><span style="width:${Math.min(100, (balance / next[0]) * 100)}%"></span></div></div>
      <div class="small" style="max-width:280px;opacity:.9">${icon('info')} Dapat <strong>1 poin setiap Rp1.000</strong> pembelian yang selesai, +5 poin tiap ulasan. Tukarkan menjadi voucher COD.</div>
    </div>
    <div><h3>Tukar poin</h3></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
      ${tiers.map(([t, v]) => `<div class="voucher"><div><div style="font-weight:800;font-size:18px">Diskon ${rp(v)}</div><div class="small muted">${t} poin · berlaku 30 hari</div></div>
        <button type="button" class="btn btn-sm ${balance >= t ? 'btn-primary' : ''}" ${balance >= t ? `onclick="App.redeem(${t},${v})"` : 'disabled style="opacity:.5"'}>Tukar</button></div>`).join('')}
    </div>
    ${vouchers.length ? `<div class="card"><div class="card-title">${icon('ticket')} Voucher Saya</div>
      <div class="stack mt-2">${vouchers.map((v) => `<div class="voucher"><div><div style="font-weight:800;letter-spacing:.08em;color:var(--primary)">${esc(v.code)}</div><div class="small muted">Diskon ${rp(v.value)} · Berlaku s.d. ${esc(v.expiresLabel)}</div></div>${statusBadge(v.status)}</div>`).join('')}</div>
    </div>` : ''}
    <div class="card"><div class="card-title">${icon('history')} Riwayat poin</div>
      ${history.length ? `<table class="spec-table mt-1"><tbody>${history.map((h) => `<tr><td style="width:auto;color:var(--text)">${esc(h.title)}<div class="small muted">${esc(h.date)}</div></td><td style="text-align:right;font-weight:700;color:${h.delta >= 0 ? 'var(--primary)' : 'var(--danger)'}">${h.delta >= 0 ? '+' + h.delta : h.delta}</td></tr>`).join('')}</tbody></table>` : '<p class="muted mt-2">Belum ada riwayat poin.</p>'}
    </div>`);
}

async function renderProfile() {
  const u = state.user;
  const content = `
    <div class="card">
      <div class="row wrap" style="gap:16px">
        <span class="avatar lg ${isSeller() ? 'alt' : ''}">${initials(u.name)}</span>
        <div style="flex:1"><h2>${esc(u.name)}</h2><div class="muted">${esc(u.email)}</div>
          <div class="row wrap mt-1"><span class="badge badge-green">${icon('badge-check')} Terverifikasi</span><span class="role-pill ${isSeller() ? 'role-seller' : 'role-buyer'}">Mode ${isSeller() ? 'Penjual' : 'Pembeli'}</span></div></div>
        <button type="button" class="btn" onclick="App.switchRole('${isSeller() ? 'buyer' : 'seller'}')">${icon('repeat')} Beralih ke ${isSeller() ? 'Pembeli' : 'Penjual'}</button>
      </div>
    </div>
    <form class="card stack" onsubmit="App.saveProfile(event)">
      <div class="card-title">${icon('user-cog')} Data diri</div>
      <div class="form-grid">
        <div class="field"><label>Nama lengkap</label><input class="input" name="name" value="${esc(u.name)}" /></div>
        <div class="field"><label>Email kampus</label><input class="input" value="${esc(u.email)}" disabled /></div>
        <div class="field"><label>NIM</label><input class="input" name="nim" value="${esc(u.nim || '')}" /></div>
        <div class="field"><label>Program studi</label><input class="input" name="prodi" value="${esc(u.prodi || '')}" /></div>
        <div class="field"><label>Angkatan</label><select class="select" name="angkatan">${ANGKATAN_YEARS.map((y) => `<option value="${y}" ${Number(u.angkatan) === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
        <div class="field"><label>No. WhatsApp</label><div class="input-group"><span>+62</span><input name="wa" value="${esc(u.wa || '')}" /></div></div>
        <div class="field"><label>Meeting point favorit</label><select class="select" name="mp">${MEETING_POINTS.map((m) => `<option ${u.mp === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div><button class="btn btn-primary" type="submit">Simpan perubahan</button></div>
    </form>
    <form class="card stack" onsubmit="App.changePassword(event)">
      <div class="card-title">${icon('lock')} Ubah Kata Sandi</div>
      <div class="form-grid">
        ${pwFieldHtml({ name: 'currentPassword', label: 'Kata sandi saat ini', autocomplete: 'current-password', required: true })}
        ${pwFieldHtml({ name: 'newPassword', label: 'Kata sandi baru', placeholder: 'Minimal 8 karakter', autocomplete: 'new-password', minlength: 8, required: true })}
      </div>
      ${pwFieldHtml({ name: 'confirmPassword', label: 'Konfirmasi kata sandi baru', placeholder: 'Ulangi kata sandi baru', autocomplete: 'new-password', minlength: 8, required: true })}
      <p class="hint" id="pwChangeErr" style="color:var(--danger)"></p>
      <div><button class="btn btn-primary" type="submit">${icon('key-round')} Perbarui kata sandi</button></div>
    </form>`;
  return isSeller() ? sellerShell('profil', content) : buyerShell('profil', content);
}

async function renderComplaint() {
  const [{ tickets }, ordersRes] = await Promise.all([
    Api.getTickets(),
    (isBuyer() ? Api.getBuyerOrders() : Api.getSellerOrders()).catch(() => ({ orders: [] })),
  ]);
  const orders = ordersRes.orders || [];
  const content = `
    <div><h2>Pusat Pengaduan</h2><p class="muted">Laporkan kendala transaksi, dugaan penipuan, atau masalah akun. Tim admin menanggapi <strong>maksimal 1×24 jam</strong>.</p></div>
    <form class="card stack" onsubmit="App.submitTicket(event)">
      <div class="field"><label>Jenis pengaduan</label>
        <div class="chips" id="ticketType">${['Transaksi', 'Penipuan', 'Barang tidak sesuai', 'Akun', 'Lainnya'].map((t, i) => `<button type="button" class="chip ${i === 0 ? 'active' : ''}" onclick="App.pickChip(this)">${t}</button>`).join('')}</div></div>
      <div class="field"><label>Terkait barang / pesanan (opsional)</label>
        <select class="select" name="ref"><option value="">— Pilih —</option>${orders.map((o) => `<option value="${esc(o.productTitle)}">${esc(o.productTitle)} (${esc(o.status)})</option>`).join('')}</select></div>
      <div class="field"><label>Kronologi</label><textarea class="textarea" name="desc" placeholder="Ceritakan apa yang terjadi, kapan, dan dengan siapa…"></textarea></div>
      <div class="field"><label>Bukti (tangkapan layar / foto)</label><label class="upload-box">${icon('upload-cloud')}<span id="ticketFileLabel">Klik untuk unggah bukti</span><span class="small">PNG/JPG, maks. 5 MB</span><input type="file" name="proof" hidden accept="image/*" onchange="App.fileChosen(this)" /></label></div>
      <p class="hint" id="ticketErr" style="color:var(--danger)"></p>
      <div><button class="btn btn-primary" type="submit">${icon('send')} Kirim pengaduan</button></div>
    </form>
    ${tickets.length ? `<div class="card"><div class="card-title">${icon('ticket')} Tiket saya</div>
      ${tickets.map((t) => `<div class="review"><div class="row between"><strong>#${esc(t.ticketNo)} · ${esc(t.type)}</strong>${statusBadge(t.status)}</div>${t.refTitle ? `<div class="small muted">Terkait: ${esc(t.refTitle)}</div>` : ''}<p class="small muted mt-1">${esc(t.desc)}</p>${t.proofUrl ? `<div class="mt-1"><a href="${esc(t.proofUrl)}" target="_blank" rel="noopener" class="small" style="color:var(--primary);text-decoration:underline">Lihat lampiran bukti</a></div>` : ''}${t.adminReply ? `<div class="notice notice-green small mt-2">${icon('shield-check')} <div><strong>Tanggapan Admin:</strong> ${esc(t.adminReply)}</div></div>` : ''}<p class="small muted mt-1">Dikirim ${esc(t.date)}</p></div>`).join('')}</div>` : ''}`;
  return isSeller() ? sellerShell('pengaduan', content) : buyerShell('pengaduan', content);
}

/* ================= Halaman seller ================= */
function sellerShell(active, content, pendingCount = null) {
  const items = [
    ['seller', 'layout-dashboard', 'Dashboard'],
    ['seller/listing', 'package', 'Listing Saya'],
    ['seller/jual', 'plus-circle', 'Jual Barang'],
    ['seller/cod', 'handshake', 'Permintaan COD', pendingCount],
    ['seller/ulasan', 'star', 'Ulasan'],
    ['profil', 'user', 'Profil'],
    ['pengaduan', 'life-buoy', 'Pengaduan'],
  ];
  return `<div class="container page"><div class="dash">
    <nav class="side-nav">${items.map(([p, ic, l, n]) => `<a href="#/${p}" class="${active === p ? 'active' : ''}">${icon(ic)} ${l}${n ? `<span class="count">${n}</span>` : ''}</a>`).join('')}</nav>
    <div class="stack" style="gap:20px">${content}</div>
  </div></div>`;
}

async function renderSellerRoute(parts, query) {
  const sub = parts[1] || '';
  if (sub === 'listing') return renderMyListings();
  if (sub === 'jual') return renderSellForm(null);
  if (sub === 'edit' && parts[2]) return renderEditListing(parts[2]);
  if (sub === 'cod') return renderCodRequests(query);
  if (sub === 'ulasan') return renderSellerReviews();
  return renderSellerDash();
}

async function renderSellerDash() {
  const data = await Api.getSellerDashboard();
  const { seller: s, stats, listings, pendingCod, insights } = data;
  const barItems = listings.slice(0, 7);
  const maxV = Math.max(10, ...barItems.map((p) => p.views || 0));

  return sellerShell('seller', `
    <div class="row between wrap">
      <div><h2>Halo, ${esc(s.name.split(' ')[0])} 👋</h2><p class="muted">Ringkasan toko Anda saat ini.</p></div>
      <a class="btn btn-accent" href="#/seller/jual">${icon('plus')} Jual Barang</a>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="label">${icon('package')} Listing aktif</div><div class="value">${stats.activeListings}</div><div class="small muted">${stats.totalListings} total</div></div>
      <div class="stat"><div class="label">${icon('eye')} Total dilihat</div><div class="value">${stats.totalViews}</div><div class="small muted">akumulasi listing</div></div>
      <div class="stat"><div class="label">${icon('handshake')} Permintaan COD</div><div class="value">${stats.pendingCodCount}</div><div class="small muted">menunggu respons</div></div>
      <div class="stat"><div class="label">${icon('star')} Rating</div><div class="value">${stats.rating > 0 ? stats.rating.toFixed(1) : 'Baru'}</div><div class="small muted">${stats.reviewCount} ulasan</div></div>
    </div>
    <div class="grid" style="grid-template-columns:1.4fr 1fr" id="dashGrid">
      <div class="card"><div class="card-title">${icon('bar-chart-3')} Kunjungan per listing</div>
        ${barItems.length
          ? `<div class="bar-chart">${barItems.map((p) => `<div class="b" title="${esc(p.title)}"><small>${p.views}</small><span style="height:${Math.max(8, (p.views / maxV) * 100)}%"></span><small>${esc(p.title.slice(0, 6))}</small></div>`).join('')}</div>`
          : '<p class="muted small mt-2">Belum ada listing untuk ditampilkan.</p>'}
      </div>
      <div class="card ai-card stack" style="gap:10px">
        <div class="card-title" style="color:var(--ai)">${icon('sparkles')} Insight AI Partner</div>
        ${insights.map((ins) => `<p class="small">${esc(ins.text)}</p>`).join('')}
      </div>
    </div>
    <div class="card">
      <div class="row between"><div class="card-title">${icon('handshake')} Permintaan COD terbaru</div><a class="btn btn-ghost btn-sm" href="#/seller/cod">Lihat semua ${icon('arrow-right')}</a></div>
      ${pendingCod.length ? pendingCod.map(codRow).join('') : `<p class="muted mt-1">Tidak ada permintaan baru.</p>`}
    </div>`, stats.pendingCodCount);
}

function codRow(c) {
  viewCache.orders[c.id] = c;
  const cat = c.productCat || 'hobi';
  const title = c.productTitle || 'Barang';
  const price = c.productPrice || 0;
  const cashDue = c.finalPrice ?? Math.max(0, price - (c.discountAmount || 0));
  const buyer = c.buyerName || c.buyer || 'Pembeli';
  return `<div class="cod-card">
    <a href="#/produk/${esc(c.product)}" class="mini-thumb" style="background:${catOf(cat).color}">${c.productPhoto ? `<img src="${esc(c.productPhoto)}" alt="">` : icon(catOf(cat).icon)}</a>
    <div style="flex:1;min-width:0">
      <div class="row between wrap"><strong>${esc(title)}</strong>${statusBadge(c.status)}</div>
      <div class="small muted">Dari <strong style="color:var(--text)">${esc(buyer)}</strong> · Harga: ${rp(price)}${c.discountAmount ? ` · Terima tunai: <strong style="color:var(--primary)">${rp(cashDue)}</strong> (+${rp(c.discountAmount)} subsidi voucher)` : ''}</div>
      <div class="row wrap small mt-1" style="gap:14px"><span class="row" style="gap:5px">${icon('map-pin')} ${esc(c.mp)}</span><span class="row" style="gap:5px">${icon('calendar')} ${esc(c.time)}</span></div>
      ${c.note ? `<div class="small mt-1" style="background:var(--surface-2);padding:8px 10px;border-radius:8px"><strong>Catatan pembeli:</strong> “${esc(c.note)}”</div>` : ''}
      ${c.sellerNote ? `<div class="small mt-1" style="background:var(--ai-50);padding:8px 10px;border-radius:8px"><strong>Usulan Anda:</strong> “${esc(c.sellerNote)}”</div>` : ''}
      ${c.cancelReason ? `<div class="small mt-1" style="background:var(--danger-50);color:var(--danger);padding:8px 10px;border-radius:8px"><strong>Alasan pembatalan:</strong> ${esc(c.cancelReason)}</div>` : ''}
      ${c.rescheduleStatus === 'pending_seller' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(c.status) ? `<div class="notice notice-warn small mt-2">${icon('calendar-clock')} Pembeli mengusulkan jadwal baru. Setujui atau usulkan waktu lain.</div>` : ''}
      ${c.rescheduleStatus === 'pending_buyer' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(c.status) ? `<div class="small muted mt-1">${icon('clock')} Menunggu konfirmasi jadwal baru dari pembeli…</div>` : ''}
      ${c.rescheduleStatus === 'accepted' ? `<div class="small mt-1" style="color:var(--primary);font-weight:600">${icon('check-circle-2')} Jadwal COD disepakati bersama</div>` : ''}
      <div class="row wrap mt-2">
        ${c.rescheduleStatus === 'pending_seller' && ['Menunggu konfirmasi', 'Dijadwalkan'].includes(c.status) ? `<button type="button" class="btn btn-sm btn-accent" onclick="App.confirmSchedule('${esc(c.id)}')">${icon('check')} Setujui Jadwal</button>` : ''}
        ${c.status === 'Menunggu konfirmasi' ? `<button type="button" class="btn btn-sm btn-primary" onclick="App.codAction('${esc(c.id)}','Dijadwalkan')">${icon('check')} Terima</button><button type="button" class="btn btn-sm" onclick="App.codReschedule('${esc(c.id)}')">${icon('calendar-clock')} Usulkan waktu lain</button><button type="button" class="btn btn-sm btn-ghost btn-danger" onclick="App.codAction('${esc(c.id)}','Ditolak')">Tolak</button>` : ''}
        ${c.status === 'Dijadwalkan' ? `<button type="button" class="btn btn-sm btn-primary" onclick="App.sellerFinishOrder('${esc(c.id)}')">${icon('package-check')} Tandai selesai</button><button type="button" class="btn btn-sm" onclick="App.codReschedule('${esc(c.id)}')">${icon('calendar-clock')} Ubah jadwal</button><button type="button" class="btn btn-sm" onclick="App.chatBuyer('${esc(c.id)}')">${icon('message-circle')} Chat pembeli</button><button type="button" class="btn btn-sm btn-ghost btn-danger" onclick="App.cancelOrder('${esc(c.id)}', true)">Batalkan COD</button>` : ''}
      </div>
    </div>
  </div>`;
}

async function renderCodRequests(query) {
  const { orders } = await Api.getSellerOrders();
  const tab = query.get('tab') || 'Menunggu konfirmasi';
  const tabs = [
    ['Menunggu konfirmasi', 'Menunggu'],
    ['Dijadwalkan', 'Dijadwalkan'],
    ['Selesai', 'Selesai'],
    ['Ditolak', 'Ditolak'],
    ['Dibatalkan', 'Dibatalkan'],
  ];
  const pendingCount = orders.filter((c) => c.status === 'Menunggu konfirmasi').length;
  const list = orders.filter((c) => c.status === tab);

  return sellerShell('seller/cod', `
    <div><h2>Permintaan COD</h2><p class="muted">Konfirmasi jadwal temu dengan pembeli di meeting point kampus.</p></div>
    <div class="chips">${tabs.map(([val, lbl]) => `<a class="chip ${val === tab ? 'active' : ''}" href="#/seller/cod?tab=${encodeURIComponent(val)}">${lbl} (${orders.filter((c) => c.status === val).length})</a>`).join('')}</div>
    <div class="card" style="padding:6px 20px">${list.length ? list.map(codRow).join('') : emptyState('inbox', 'Kosong', `Tidak ada permintaan berstatus “${tabs.find((t) => t[0] === tab)?.[1] || tab}”.`)}</div>`, pendingCount);
}

async function renderMyListings() {
  const [{ listings }, { payments }] = await Promise.all([
    Api.getSellerListings(),
    Api.getSellerPayments().catch(() => ({ payments: [] })),
  ]);
  return sellerShell('seller/listing', `
    <div class="row between wrap"><div><h2>Listing Saya</h2><p class="muted">Perbarui status stok atau edit detail barang Anda.</p></div><a class="btn btn-accent" href="#/seller/jual">${icon('plus')} Tambah barang</a></div>
    <div class="card" style="padding:8px">
      ${listings.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Barang</th><th>Harga</th><th>Kisaran AI</th><th>Status</th><th>Dilihat</th><th></th></tr></thead>
        <tbody>${listings.map((p) => {
          const v = priceVerdict(p);
          const locked = p.status === 'Terjual';
          return `<tr>
            <td><a class="row" href="#/produk/${esc(p.id)}"><span class="mini-thumb" style="background:${catOf(p.cat).color}">${productVisual(p)}</span><span><strong>${esc(p.title)}</strong><div class="small muted">${esc(p.posted)} · biaya listing ${Math.round(listingFee(p.price).rate * 100)}%</div></span></a></td>
            <td><strong>${rp(p.price)}</strong></td>
            <td><span class="small">${rp(p.aiMin)}–${rp(p.aiMax)}</span><div><span class="badge ${v.cls}" style="margin-top:4px">${v.label}</span></div></td>
            <td><select class="select" style="padding:6px 10px;width:auto" ${locked ? 'disabled title="Barang sudah terjual"' : ''} onchange="App.setStatus('${esc(p.id)}',this.value)">${['Tersedia', 'Dipesan', 'Terjual'].map((s) => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
            <td>${p.views}</td>
            <td><div class="row" style="gap:4px">${!locked ? `<a class="icon-btn" title="Edit" href="#/seller/edit/${esc(p.id)}">${icon('pencil')}</a>` : ''}<button type="button" class="icon-btn" title="Hapus" onclick="App.deleteListing('${esc(p.id)}')">${icon('trash-2')}</button></div></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : emptyState('package', 'Belum ada listing', 'Mulai jual barang menganggur Anda.', '<a class="btn btn-accent" href="#/seller/jual">Jual barang</a>')}
    </div>
    ${payments.length ? `<div class="card"><div class="card-title">${icon('receipt')} Riwayat Pembayaran Biaya Listing</div>
      <div class="table-wrap mt-2"><table class="table">
        <thead><tr><th>Barang</th><th>Metode</th><th>Referensi</th><th>Nominal</th><th>Tanggal</th><th>Status</th></tr></thead>
        <tbody>${payments.map((pay) => `<tr>
          <td><strong>${esc(pay.productTitle || 'Listing dihapus')}</strong><div class="small muted">${esc(pay.note || 'Biaya listing')} (${Math.round((pay.rate || 0) * 100)}%)</div></td>
          <td>${esc(pay.method)}</td>
          <td><code>${esc(pay.paymentRef || pay.id)}</code></td>
          <td><strong>${rp(pay.amount)}</strong></td>
          <td class="small muted">${esc(pay.dateLabel)}</td>
          <td>${statusBadge(pay.status)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>` : ''}`);
}

async function renderSellerReviews() {
  const { seller: s, reviews, distribution } = await Api.getSellerDashboard();
  const total = Math.max(1, reviews.length);
  return sellerShell('seller/ulasan', `
    <div><h2>Ulasan</h2><p class="muted">Reputasi Anda di komunitas kampus.</p></div>
    <div class="card row wrap" style="gap:32px">
      <div style="text-align:center"><div style="font-size:44px;font-weight:800">${s.rating > 0 ? s.rating.toFixed(1) : 'Baru'}</div>${stars(s.rating, s.reviews)}</div>
      <div style="flex:1;min-width:220px;gap:6px" class="stack">${distribution.map(({ stars: n, count: c }) => `<div class="row small"><span style="width:12px">${n}</span><div style="flex:1;height:8px;background:var(--surface-2);border-radius:99px;overflow:hidden"><span style="display:block;height:100%;width:${(c / total) * 100}%;background:var(--star)"></span></div><span class="muted" style="width:20px">${c}</span></div>`).join('')}</div>
    </div>
    <div class="card">${reviews.length ? reviews.map((r) => `<div class="review"><div class="row between"><strong>${esc(r.from)}</strong><span class="small muted">${esc(r.date)}</span></div><div class="row wrap mt-1" style="gap:8px">${stars(r.rating)}${r.productTitle ? `<span class="small muted">· Barang: ${esc(r.productTitle)}</span>` : ''}</div><p class="mt-1">${esc(r.text)}</p></div>`).join('') : '<p class="muted">Belum ada ulasan dari pembeli.</p>'}</div>`);
}

async function renderEditListing(productId) {
  let product;
  try {
    const res = await Api.getProduct(productId, { track: false });
    product = res.product;
  } catch (err) {
    if (err.status === 404) return renderNotFound();
    throw err;
  }
  if (product.seller !== state.user.id) {
    return sellerShell('seller/listing', `<div class="card">${emptyState('lock', 'Akses ditolak', 'Anda hanya bisa mengedit listing milik Anda sendiri.', '<a class="btn" href="#/seller/listing">Kembali</a>')}</div>`);
  }
  if (state.ui.editingId !== productId) {
    state.ui.editingId = productId;
    state.ui.editingOrigPrice = product.price;
    state.ui.existingPhotos = [...(product.photos || [])];
    state.ui.photoFiles = [];
    state.ui.sellCond = product.cond;
    state.ui.aiResult = { min: product.aiMin, max: product.aiMax, mid: Math.round((product.aiMin + product.aiMax) / 2), cond: product.cond, samples: 1 };
  }
  return renderSellForm(product);
}

function renderSellForm(editProduct) {
  const isEdit = Boolean(editProduct);
  if (!isEdit && state.ui.editingId) {
    state.ui.editingId = null;
    state.ui.editingOrigPrice = 0;
    state.ui.existingPhotos = [];
    state.ui.photoFiles = [];
    state.ui.sellCond = '';
    state.ui.aiResult = null;
  }

  const ui = state.ui;
  const ai = ui.aiResult;
  const allPreviews = [
    ...ui.existingPhotos.map((url, idx) => ({ type: 'existing', idx, url })),
    ...ui.photoFiles.map((pf, idx) => ({ type: 'new', idx, url: pf.previewUrl })),
  ];

  return sellerShell(isEdit ? 'seller/listing' : 'seller/jual', `
    <div><h2>${isEdit ? 'Edit Listing' : 'Jual Barang'}</h2><p class="muted">${isEdit ? 'Perbarui detail, foto, atau harga barang Anda.' : 'Isi informasi dengan jujur. Listing yang lengkap lebih cepat laku.'}</p></div>
    <form class="sell-layout" id="sellForm" onsubmit="App.submitListing(event, ${isEdit ? `'${esc(editProduct.id)}'` : 'null'})" oninput="App.updateFee()" novalidate>
      <div class="stack" style="gap:18px">
        <div class="card stack">
          <div class="card-title">${icon('camera')} Foto barang <span class="badge badge-warn">Wajib foto asli (maks. 4)</span></div>
          <div class="photo-row" id="photoRow">
            ${Array.from({ length: 4 }, (_, i) => {
              const item = allPreviews[i];
              if (item) {
                return `<div class="photo-slot" style="background:url(${esc(item.url)}) center/cover">
                  <button type="button" class="photo-del" title="Hapus foto" onclick="App.removePhoto('${item.type}', ${item.idx})">×</button>
                </div>`;
              }
              return `<label class="photo-slot" style="cursor:pointer">${icon(i === 0 ? 'image-plus' : 'plus')}<input type="file" accept="image/*" multiple hidden onchange="App.addPhotos(this)" /></label>`;
            }).join('')}
          </div>
          <p class="hint">Minimal 1 foto, maks. 4 (JPG/PNG/WebP, maks. 5 MB/foto). Tampilkan sisi depan, belakang, dan bagian yang minus.</p>
        </div>

        <div class="card stack">
          <div class="card-title">${icon('file-text')} Informasi barang</div>
          <div class="field"><label>Nama barang *</label><input class="input" name="title" value="${esc(editProduct?.title || '')}" placeholder="cth. Meja Belajar Lipat Kayu" /></div>
          <div class="form-grid">
            <div class="field"><label>Kategori *</label><select class="select" name="cat"><option value="">Pilih kategori</option>${CATEGORIES.map((c) => `<option value="${c.id}" ${editProduct?.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
            <div class="field"><label>Ukuran / spesifikasi</label><input class="input" name="size" value="${esc(editProduct?.size && editProduct.size !== '-' ? editProduct.size : '')}" placeholder="cth. 60 x 40 cm, size L" /></div>
          </div>
          <div class="field"><label>Kondisi *</label>
            <div class="chips" id="condChips">${CONDITIONS.map((c) => `<button type="button" class="chip ${ui.sellCond === c ? 'active' : ''}" onclick="App.pickCond(this,'${c}')">${c}</button>`).join('')}</div></div>
          <div class="form-grid">
            <div class="field"><label>Harga beli baru</label><div class="input-group"><span>Rp</span><input name="newPrice" inputmode="numeric" value="${editProduct?.newPrice || ''}" placeholder="180000" /></div><span class="hint">Membantu AI menghitung harga wajar.</span></div>
            <div class="field"><label>Lama pemakaian (bulan)</label><input class="input" name="months" inputmode="numeric" value="${editProduct?.months || ''}" placeholder="12" /></div>
          </div>
          <div class="field"><label>Kekurangan / minus *</label><textarea class="textarea" name="defects" placeholder="Jelaskan goresan, lecet, fungsi yang kurang, atau kelengkapan yang hilang. Tulis “Tidak ada” jika mulus.">${esc(editProduct?.defects || '')}</textarea></div>
          <div class="field"><label>Alasan dijual</label><input class="input" name="reason" value="${esc(editProduct?.reason && editProduct.reason !== '-' ? editProduct.reason : '')}" placeholder="cth. Pindah kost, sudah tidak terpakai" /></div>
        </div>

        <div class="card stack">
          <div class="card-title">${icon('map-pin')} Serah terima</div>
          <div class="form-grid">
            <div class="field"><label>Meeting point *</label><select class="select" name="mp"><option value="">Pilih titik temu</option>${MEETING_POINTS.map((m) => `<option ${(editProduct?.mp || state.user.mp) === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
            <div class="field"><label>Kontak WhatsApp *</label><div class="input-group"><span>+62</span><input name="wa" value="${esc(state.user.wa || '')}" placeholder="81234567890" /></div><span class="hint">Wajib diisi untuk koordinasi COD dengan pembeli.</span></div>
          </div>
        </div>
      </div>

      <aside>
        <div class="ai-panel stack" style="gap:12px" id="aiPanel">
          <div class="ai-head"><span class="ic-circle">${icon('sparkles')}</span><div>AI Partner<div class="small muted" style="font-weight:500">Rekomendasi harga pasar</div></div></div>
          <div id="aiBody">${ai
            ? `<div class="ai-result"><div class="small muted">Kisaran harga wajar</div><div class="range">${rp(ai.min)} – ${rp(ai.max)}</div><p class="small muted mt-1">Berdasarkan ${ai.samples} data pasar sejenis & kondisi “${esc(ai.cond)}”.</p>
                <button type="button" class="btn btn-ai btn-sm mt-2" onclick="App.useAiPrice()">Pakai ${rp(ai.mid)}</button></div>`
            : `<p class="small muted">Isi kategori, kondisi, dan harga beli baru, lalu minta AI mencarikan harga pasar.</p>`}</div>
          <button type="button" class="btn btn-ai" onclick="App.runAi()">${icon('wand-2')} ${ai ? 'Hitung ulang' : 'Cek harga pasar'}</button>
        </div>

        <div class="card stack">
          <div class="field"><label>Harga jual *</label><div class="input-group"><span>Rp</span><input name="price" id="priceInput" inputmode="numeric" value="${editProduct?.price || ''}" placeholder="0" /></div><span class="hint" id="priceHint"></span></div>
          <div class="fee-box" id="feeBox"></div>
          ${!isEdit ? `<label class="checkbox"><input type="checkbox" name="honest" /> <span>Foto asli dan informasi kondisi barang sudah sesuai.</span></label>` : ''}
          <p class="hint" id="sellErr" style="color:var(--danger)"></p>
          <button class="btn btn-accent btn-lg btn-block" type="submit">${icon(isEdit ? 'save' : 'send')} ${isEdit ? 'Simpan perubahan' : 'Tayangkan barang'}</button>
        </div>
      </aside>
    </form>`);
}

async function renderAdmin(query) {
  if (!state.user?.isAdmin) {
    return `<div class="container page"><div class="card">${emptyState('shield-alert', 'Akses Ditolak', 'Halaman ini hanya dapat diakses oleh administrator Prelove Campus.', '<a class="btn btn-primary" href="#/">Kembali ke Beranda</a>')}</div></div>`;
  }

  const { stats, reports, tickets } = await Api.getAdminOverview();
  const tab = query.get('tab') === 'tickets' ? 'tickets' : 'reports';

  return `<div class="container page stack" style="gap:20px">
    <div class="row between wrap">
      <div><h2>Panel Moderasi Admin</h2><p class="muted">Pantau laporan iklan, tiket pengaduan mahasiswa, dan kesehatan marketplace.</p></div>
      <span class="role-pill role-buyer">${icon('shield')} Administrator</span>
    </div>

    <div class="stat-grid">
      <div class="stat"><div class="label">${icon('users')} Mahasiswa</div><div class="value">${stats.totalUsers}</div></div>
      <div class="stat"><div class="label">${icon('package')} Listing Aktif</div><div class="value">${stats.activeProducts}</div></div>
      <div class="stat"><div class="label">${icon('flag')} Laporan Terbuka</div><div class="value" style="color:${stats.openReports ? 'var(--danger)' : 'inherit'}">${stats.openReports}</div></div>
      <div class="stat"><div class="label">${icon('life-buoy')} Tiket Terbuka</div><div class="value" style="color:${stats.openTickets ? 'var(--accent)' : 'inherit'}">${stats.openTickets}</div></div>
    </div>

    <div class="chips">
      <a class="chip ${tab === 'reports' ? 'active' : ''}" href="#/admin?tab=reports">Laporan Iklan (${reports.length})</a>
      <a class="chip ${tab === 'tickets' ? 'active' : ''}" href="#/admin?tab=tickets">Tiket Pengaduan (${tickets.length})</a>
    </div>

    ${tab === 'reports' ? `
      <div class="card" style="padding:6px 20px">
        ${reports.length ? reports.map((r) => `
          <div class="cod-card">
            <div style="flex:1;min-width:0">
              <div class="row between wrap"><strong>${esc(r.productTitle)} (${rp(r.productPrice)})</strong>${statusBadge(r.status)}</div>
              <div class="small muted mt-1">Alasan: <strong style="color:var(--danger)">${esc(r.reason)}</strong> · Pelapor: ${esc(r.reporterName)} · Penjual: ${esc(r.sellerName)}</div>
              ${r.detail ? `<p class="small mt-1">“${esc(r.detail)}”</p>` : ''}
              ${r.adminNote ? `<div class="small muted mt-1"><strong>Catatan Admin:</strong> ${esc(r.adminNote)}</div>` : ''}
              <div class="small muted mt-1">${esc(r.dateLabel)}</div>
              <div class="row wrap mt-2">
                ${!r.productDeleted ? `<a class="btn btn-sm" href="#/produk/${esc(r.productId)}">Lihat Iklan</a>` : `<span class="badge badge-danger">Iklan Sudah Diturunkan</span>`}
                ${r.status === 'Ditinjau' ? `<button type="button" class="btn btn-sm btn-primary" style="background:var(--danger);border-color:var(--danger)" onclick="App.moderateReport('${esc(r.id)}','takedown')">${icon('trash-2')} Turunkan Iklan</button><button type="button" class="btn btn-sm" onclick="App.moderateReport('${esc(r.id)}','dismiss')">Tolak Laporan</button>` : ''}
              </div>
            </div>
          </div>`).join('') : emptyState('shield-check', 'Tidak ada laporan iklan', 'Semua listing saat ini aman.')}
      </div>` : `
      <div class="card" style="padding:6px 20px">
        ${tickets.length ? tickets.map((t) => `
          <div class="cod-card">
            <div style="flex:1;min-width:0">
              <div class="row between wrap"><strong>#${esc(t.ticketNo)} · ${esc(t.type)}</strong>${statusBadge(t.status)}</div>
              <div class="small muted mt-1">Dari: ${esc(t.userName)} (${esc(t.userEmail)})${t.refTitle ? ` · Terkait: ${esc(t.refTitle)}` : ''}</div>
              <p class="small mt-1">${esc(t.desc)}</p>
              ${t.proofUrl ? `<div class="mt-1"><a href="${esc(t.proofUrl)}" target="_blank" rel="noopener" class="small" style="color:var(--primary);text-decoration:underline">Lihat lampiran bukti</a></div>` : ''}
              ${t.adminReply ? `<div class="notice notice-green small mt-2">${icon('check-circle-2')} <div><strong>Balasan Admin:</strong> ${esc(t.adminReply)}</div></div>` : ''}
              <div class="small muted mt-1">${esc(t.dateLabel)}</div>
              <div class="row wrap mt-2">
                <button type="button" class="btn btn-sm btn-primary" onclick="App.openTicketReply('${esc(t.id)}','${esc(t.ticketNo)}')">${icon('reply')} ${t.adminReply ? 'Ubah Tanggapan' : 'Balas & Tindaklanjuti'}</button>
              </div>
            </div>
          </div>`).join('') : emptyState('inbox', 'Belum ada tiket pengaduan', 'Belum ada keluhan yang dikirim mahasiswa.')}
      </div>`}
  </div>`;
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
    hint.textContent = d.price < ai.min ? '⚠️ Di bawah kisaran wajar — Anda bisa pasang lebih tinggi.' : d.price > ai.max ? '⚠️ Di atas kisaran wajar — barang mungkin lebih lama laku.' : '✅ Harga Anda dalam kisaran wajar.';
  } else hint.textContent = '';
}

/* ================= Aksi (dipanggil dari HTML) ================= */
const App = {
  updateFee,
  reload: () => render(),

  search(e) {
    e.preventDefault();
    const q = new FormData(e.target).get('q').trim();
    go('/katalog' + (q ? '?q=' + encodeURIComponent(q) : ''));
  },

  toggleMenu(e) {
    e.stopPropagation();
    const dd = $('#userDropdown');
    if (dd) dd.hidden = !dd.hidden;
  },

  setLoginRole(r) { state.ui.loginRole = r; render(); },
  setRegRole(r) { state.ui.regRole = r; render(); },

  togglePw(btn) {
    const input = btn.parentElement?.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.innerHTML = icon(show ? 'eye-off' : 'eye');
    refreshIcons();
  },

  async startSelling(btn) {
    return withBusy(btn, 'Mengalihkan…', async () => {
      try {
        const { user } = await Api.switchRole('seller');
        state.user = user;
        toast('Beralih ke mode Penjual', 'store');
        go('/seller/jual');
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async login(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const err = $('#emailErr');
    if (!d.email || !CAMPUS_EMAIL_RE.test(d.email.trim())) {
      err.textContent = `Gunakan email kampus resmi (…@student.${CAMPUS_DOMAIN}).`;
      err.style.color = 'var(--danger)';
      return;
    }
    if (!d.password) { err.textContent = 'Kata sandi wajib diisi.'; err.style.color = 'var(--danger)'; return; }
    return withBusy(e, 'Memeriksa…', async () => {
      try {
        const { token, user } = await Api.login({ email: d.email.trim(), password: d.password, role: state.ui.loginRole });
        Api.setToken(token);
        state.user = user;
        await refreshCounters();
        toast(user.isAdmin ? 'Masuk sebagai Admin Moderasi' : `Masuk sebagai ${user.role === 'seller' ? 'Penjual' : 'Pembeli'}`);
        go(user.isAdmin ? '/admin' : (user.role === 'seller' ? '/seller' : '/'));
      } catch (ex) {
        err.textContent = ex.message;
        err.style.color = 'var(--danger)';
      }
    });
  },

  async demo(role, btn) {
    return withBusy(btn, 'Memasukkan…', async () => {
      try {
        const { token, user } = await Api.demo(role);
        Api.setToken(token);
        state.user = user;
        await refreshCounters();
        toast(role === 'admin' ? 'Masuk sebagai Admin (Demo)' : `Masuk sebagai ${user.role === 'seller' ? 'Penjual' : 'Pembeli'} (Demo)`);
        go(role === 'admin' ? '/admin' : (user.role === 'seller' ? '/seller' : '/'));
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  logout() {
    Api.setToken('');
    state.user = null;
    state.wishIds = [];
    state.unreadNotifs = 0;
    toast('Anda telah keluar', 'log-out');
    go('/');
  },

  async switchRole(role, stay) {
    try {
      const { user } = await Api.switchRole(role);
      state.user = user;
      toast(`Beralih ke mode ${role === 'seller' ? 'Penjual' : 'Pembeli'}`, 'repeat');
      if (stay) render();
      else go(role === 'seller' ? '/seller' : '/');
    } catch (ex) {
      toast(ex.message, 'alert-circle');
    }
  },

  forgot() {
    openModal(`<div class="modal-head"><h3>Reset kata sandi</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitForgot(event)">
        <p class="muted">Masukkan email kampus Anda untuk menerima kode OTP reset kata sandi.</p>
        <input class="input" name="email" type="email" required placeholder="nama@student.${CAMPUS_DOMAIN}" />
        <p class="hint" id="forgotErr" style="color:var(--danger)"></p>
        <button class="btn btn-primary" type="submit">Kirim kode OTP</button>
      </form>`);
  },

  async submitForgot(e) {
    e.preventDefault();
    const email = new FormData(e.target).get('email').trim();
    const err = $('#forgotErr');
    return withBusy(e, 'Mengirim OTP…', async () => {
      try {
        const res = await Api.forgotPassword(email);
        openModal(`<div class="modal-head"><h3>Buat kata sandi baru</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
          <form class="stack" onsubmit="App.submitResetPassword(event, '${esc(email)}')">
            <p class="muted small">Masukkan 6 digit kode OTP yang dikirim ke <strong>${esc(email)}</strong> dan kata sandi baru Anda.</p>
            ${res.devOtp ? `<div class="notice notice-green small">${icon('terminal')} Mode lokal: OTP reset adalah <strong>${esc(res.devOtp)}</strong></div>` : ''}
            <div class="field"><label>Kode OTP (6 digit)</label><input class="input" name="code" inputmode="numeric" maxlength="6" required placeholder="123456" /></div>
            ${pwFieldHtml({ name: 'newPassword', label: 'Kata sandi baru', placeholder: 'Minimal 8 karakter', autocomplete: 'new-password', minlength: 8, required: true })}
            <p class="hint" id="resetErr" style="color:var(--danger)"></p>
            <button class="btn btn-primary" type="submit">Simpan kata sandi baru</button>
          </form>`);
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  },

  async submitResetPassword(e, email) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const err = $('#resetErr');
    return withBusy(e, 'Menyimpan…', async () => {
      try {
        const res = await Api.resetPassword({ email, code: d.code, newPassword: d.newPassword });
        closeModal();
        toast(res.message);
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  },

  async register(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const err = $('#regErr');
    if (!d.name || !d.email || !d.nim || !d.password) return (err.textContent = 'Lengkapi nama, email, NIM, dan kata sandi.');
    if (!CAMPUS_EMAIL_RE.test(d.email.trim())) return (err.textContent = `Email harus berakhiran resmi @${CAMPUS_DOMAIN}.`);
    if (d.password.length < 8) return (err.textContent = 'Kata sandi minimal 8 karakter.');
    if (!d.agree) return (err.textContent = 'Centang persetujuan syarat & ketentuan.');

    err.textContent = '';
    return withBusy(e, 'Mengirim OTP…', async () => {
      try {
        const res = await Api.register({ ...d, role: state.ui.regRole });
        state.ui.regData = { ...d, email: res.email };
        state.ui.devOtpHint = res.devOtp || '';
        state.ui.regStep = 2;
        savePendingOtp();
        render();
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  },

  otpNext(el) {
    el.value = el.value.replace(/\D/g, '');
    if (el.value && el.nextElementSibling) el.nextElementSibling.focus();
  },

  otpKey(e, el) {
    if (e.key === 'Backspace' && !el.value && el.previousElementSibling) {
      el.previousElementSibling.focus();
    } else if (e.key === 'ArrowLeft' && el.previousElementSibling) {
      e.preventDefault();
      el.previousElementSibling.focus();
    } else if (e.key === 'ArrowRight' && el.nextElementSibling) {
      e.preventDefault();
      el.nextElementSibling.focus();
    }
  },

  otpPaste(e) {
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    e.preventDefault();
    const inputs = [...e.target.closest('.otp').querySelectorAll('input')];
    digits.split('').forEach((ch, idx) => {
      if (inputs[idx]) inputs[idx].value = ch;
    });
    const focusIdx = Math.min(digits.length, inputs.length - 1);
    inputs[focusIdx]?.focus();
  },

  async verifyOtp(e) {
    e.preventDefault();
    const code = [...e.target.querySelectorAll('.otp input')].map((i) => i.value).join('');
    const err = $('#otpErr');
    if (code.length < 6) {
      if (err) err.textContent = 'Masukkan 6 digit kode OTP.';
      return toast('Masukkan 6 digit kode', 'alert-circle');
    }
    return withBusy(e, 'Memverifikasi…', async () => {
      try {
        const { token, user } = await Api.verifyOtp({ email: state.ui.regData.email, code });
        Api.setToken(token);
        state.user = user;
        state.ui.regStep = 1;
        state.ui.regData = null;
        state.ui.devOtpHint = '';
        clearPendingOtp();
        await refreshCounters();
        toast('Akun terverifikasi! +25 poin bonus pendaftaran', 'party-popper');
        go(user.role === 'seller' ? '/seller' : '/');
      } catch (ex) {
        if (err) err.textContent = ex.message;
        toast(ex.message, 'alert-circle');
      }
    });
  },

  regBack() {
    state.ui.regStep = 1;
    state.ui.regData = null;
    state.ui.devOtpHint = '';
    clearPendingOtp();
    render();
  },

  async resendRegOtp(btn) {
    return withBusy(btn, 'Mengirim…', async () => {
      try {
        const res = await Api.resendOtp({ email: state.ui.regData?.email, purpose: 'register' });
        state.ui.devOtpHint = res.devOtp || '';
        savePendingOtp();
        toast('Kode OTP baru telah dikirim', 'mail');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async toggleWish(e, id) {
    e.preventDefault();
    e.stopPropagation();
    if (!state.user) return go('/login');
    const on = state.wishIds.includes(id);
    try {
      const res = on ? await Api.removeWish(id) : await Api.addWish(id);
      state.wishIds = res.ids || [];
      toast(on ? 'Dihapus dari wishlist' : 'Disimpan ke wishlist', 'heart');
      render();
    } catch (ex) {
      toast(ex.message, 'alert-circle');
    }
  },

  setParam(key, value) {
    const { parts, query } = parseHash();
    if (value) query.set(key, value); else query.delete(key);
    if (key !== 'page') query.delete('page');
    location.hash = '/' + (parts[0] || 'katalog') + '?' + query.toString();
  },

  setPriceParam(key, value) {
    const digits = String(value || '').replace(/\D/g, '');
    App.setParam(key, digits);
  },

  swapPriceRange(min, max) {
    const { query } = parseHash();
    query.set('min', String(max));
    query.set('max', String(min));
    query.delete('page');
    location.hash = '/katalog?' + query.toString();
  },

  setFilter(key, value, checked) {
    const { query } = parseHash();
    const vals = query.getAll(key).filter((v) => v !== value);
    if (checked) vals.push(value);
    query.delete(key);
    query.delete('page');
    vals.forEach((v) => query.append(key, v));
    location.hash = '/katalog?' + query.toString();
  },

  async moderateReport(id, action) {
    const label = action === 'takedown' ? 'Turunkan Iklan' : 'Tolak Laporan';
    openModal(`<div class="modal-head"><h3>${esc(label)}</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitReportModeration(event,'${esc(id)}','${esc(action)}')">
        <p class="small muted">${action === 'takedown' ? 'Iklan akan disembunyikan dari katalog dan pesanan COD yang belum selesai akan dibatalkan.' : 'Laporan akan ditandai aman dan ditutup.'}</p>
        <div class="field"><label>Catatan admin (opsional)</label><textarea class="textarea" name="adminNote" placeholder="Alasan keputusan moderasi…"></textarea></div>
        <button class="btn btn-primary" type="submit">${esc(label)}</button>
      </form>`);
  },

  async submitReportModeration(e, id, action) {
    e.preventDefault();
    const adminNote = new FormData(e.target).get('adminNote') || '';
    return withBusy(e, 'Memproses…', async () => {
      try {
        await Api.resolveAdminReport(id, { action, adminNote });
        closeModal();
        toast(action === 'takedown' ? 'Iklan diturunkan' : 'Laporan ditolak', 'shield-check');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  openTicketReply(id, ticketNo) {
    openModal(`<div class="modal-head"><h3>Tanggapi Tiket #${esc(ticketNo)}</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitTicketReply(event,'${esc(id)}')">
        <div class="field"><label>Status tiket</label>
          <select class="select" name="status"><option value="Selesai">Selesai</option><option value="Diproses">Diproses</option><option value="Ditolak">Ditolak</option></select>
        </div>
        <div class="field"><label>Tanggapan untuk mahasiswa</label><textarea class="textarea" name="adminReply" required minlength="5" placeholder="Tulis penjelasan atau solusi untuk pelapor…"></textarea></div>
        <button class="btn btn-primary" type="submit">Kirim tanggapan</button>
      </form>`);
  },

  async submitTicketReply(e, id) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    return withBusy(e, 'Mengirim…', async () => {
      try {
        await Api.replyAdminTicket(id, d);
        closeModal();
        toast('Tanggapan tiket tersimpan', 'check-circle-2');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  resetFilters() { go('/katalog'); },
  toggleFilters() { state.ui.filtersOpen = !state.ui.filtersOpen; $('#filters')?.classList.toggle('open'); },

  pickPhoto(el, url, idx = 0) {
    el.parentElement.querySelectorAll('div').forEach((d) => d.classList.remove('active'));
    el.classList.add('active');
    state.ui.lightboxIdx = idx;
    const img = $('#gMainImg');
    if (img) img.src = url;
  },

  openLightbox(startIdx = state.ui.lightboxIdx) {
    const photos = state.ui.lightboxPhotos || [];
    if (!photos.length) return;
    let lb = $('#lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'lightbox';
      lb.className = 'lightbox';
      lb.hidden = true;
      lb.addEventListener('click', (ev) => {
        if (ev.target.id === 'lightbox') App.closeLightbox();
      });
      document.body.appendChild(lb);
    }
    const idx = ((startIdx % photos.length) + photos.length) % photos.length;
    state.ui.lightboxIdx = idx;
    lb.innerHTML = `
      <button type="button" class="lightbox-btn lightbox-close" onclick="App.closeLightbox()" aria-label="Tutup pratinjau">${icon('x')} Tutup</button>
      <div class="lightbox-inner">
        <img class="lightbox-img" src="${esc(photos[idx])}" alt="Pratinjau foto ${idx + 1}" />
        <div class="lightbox-bar">
          ${photos.length > 1 ? `<button type="button" class="lightbox-btn" onclick="App.stepLightbox(-1)">${icon('chevron-left')} Sebelumnya</button>` : ''}
          <span>Foto ${idx + 1} / ${photos.length}</span>
          ${photos.length > 1 ? `<button type="button" class="lightbox-btn" onclick="App.stepLightbox(1)">Berikutnya ${icon('chevron-right')}</button>` : ''}
        </div>
      </div>`;
    lb.hidden = false;
    refreshIcons();
  },

  stepLightbox(delta) {
    App.openLightbox((state.ui.lightboxIdx || 0) + delta);
  },

  closeLightbox() {
    const lb = $('#lightbox');
    if (lb) lb.hidden = true;
  },

  async submitComment(e, productId) {
    e.preventDefault();
    const form = e.target;
    const body = String(new FormData(form).get('body') || '').trim();
    if (body.length < 2) return toast('Pertanyaan minimal 2 karakter', 'alert-circle');
    return withBusy(e, 'Mengirim…', async () => {
      try {
        await Api.addProductComment(productId, { body });
        toast('Diskusi ditambahkan', 'message-circle');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async switchToBuyerAndCod(id, btn) {
    return withBusy(btn, 'Beralih mode…', async () => {
      try {
        const { user } = await Api.switchRole('buyer');
        state.user = user;
        closeModal();
        toast('Beralih ke mode Pembeli', 'repeat');
        await render();
        App.requestCod(id);
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async requestCod(id) {
    if (!state.user) return go('/login');
    if (isSeller()) {
      return openModal(`<div class="modal-head"><h3>Beralih ke mode Pembeli?</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
        <div class="stack">
          <p class="muted">Anda saat ini berada di mode Penjual. Beralih ke mode Pembeli dalam satu klik untuk melanjutkan pengajuan COD.</p>
          <div class="row">
            <button type="button" class="btn btn-block" onclick="App.close()">Batal</button>
            <button type="button" class="btn btn-primary btn-block" onclick="App.switchToBuyerAndCod('${esc(id)}', this)">${icon('repeat')} Beralih &amp; Ajukan COD</button>
          </div>
        </div>`);
    }

    const [{ product: p }, ptsRes] = await Promise.all([
      Api.getProduct(id, { track: false }),
      Api.getPoints().catch(() => ({ vouchers: [] })),
    ]);
    const activeVouchers = (ptsRes.vouchers || []).filter((v) => v.status === 'Aktif');

    const today = new Date();
    const dates = Array.from({ length: 5 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() + i + 1);
      return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    });

    state.ui.codProductPrice = p.price;
    state.ui.codVouchers = activeVouchers;

    openModal(`<div class="modal-head"><h3>Ajukan COD</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitCod(event,'${esc(id)}')">
        <div class="row" style="background:var(--surface-2);padding:10px;border-radius:12px"><span class="mini-thumb" style="background:${catOf(p.cat).color}">${productVisual(p)}</span><div><strong>${esc(p.title)}</strong><div class="small">${rp(p.price)}</div></div></div>
        <div class="field"><label>Meeting point</label><select class="select" name="mp">${MEETING_POINTS.map((m) => `<option ${m === p.mp ? 'selected' : ''}>${m}</option>`).join('')}</select><span class="hint">Penjual menyarankan: ${esc(p.mp)}</span></div>
        <div class="form-grid">
          <div class="field"><label>Tanggal</label><select class="select" name="date">${dates.map((d) => `<option>${d}</option>`).join('')}</select></div>
          <div class="field"><label>Jam</label><select class="select" name="hour">${['08.00', '10.00', '12.00', '13.00', '15.00', '16.30', '19.00'].map((h) => `<option>${h}</option>`).join('')}</select></div>
        </div>
        ${activeVouchers.length ? `<div class="field"><label>Pakai voucher diskon (opsional)</label><select class="select" name="voucherCode" onchange="App.updateCodSummary(this.value)"><option value="">— Tanpa voucher —</option>${activeVouchers.map((v) => `<option value="${esc(v.code)}">${esc(v.code)} · Diskon ${rp(v.value)}</option>`).join('')}</select></div>` : ''}
        <div class="fee-box" id="codPriceSummary"></div>
        <div class="field"><label>Catatan untuk penjual</label><textarea class="textarea" name="note" placeholder="cth. Boleh dites dulu? Saya bawa uang pas."></textarea></div>
        <div class="notice notice-green">${icon('shield-check')} Pembayaran dilakukan langsung saat bertemu, setelah barang dicek.</div>
        <button class="btn btn-primary btn-lg" type="submit">Kirim permintaan</button>
      </form>`);
    App.updateCodSummary('');
  },

  updateCodSummary(voucherCode) {
    const box = $('#codPriceSummary');
    if (!box) return;
    const price = state.ui.codProductPrice || 0;
    const v = (state.ui.codVouchers || []).find((x) => x.code === voucherCode);
    const disc = v ? Math.min(price, v.value) : 0;
    const cashDue = Math.max(0, price - disc);
    box.innerHTML = `
      <div class="row"><span class="muted">Harga disepakati</span><strong>${rp(price)}</strong></div>
      ${disc ? `<div class="row"><span class="muted">Diskon voucher (${esc(v.code)})</span><strong style="color:var(--primary)">-${rp(disc)}</strong></div>` : ''}
      <div class="row" style="border-top:1px solid var(--border);margin-top:6px;padding-top:8px"><span>Total bayar tunai saat COD</span><strong style="color:var(--primary)">${rp(cashDue)}</strong></div>`;
  },

  async submitCod(e, productId) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    return withBusy(e, 'Mengirim…', async () => {
      try {
        await Api.createOrder({ productId, mp: d.mp, date: d.date, hour: d.hour, note: d.note, voucherCode: d.voucherCode || undefined });
        closeModal();
        toast('Permintaan COD terkirim ke penjual');
        go('/pesanan');
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  chat(id) {
    if (!state.user) return go('/login');
    const p = viewCache.products[id];
    if (!p) return;
    const s = p.sellerInfo || {};
    App._openChatModal(p.title, p.price, s.name, s.wa || '');
  },

  chatFromOrder(orderId) {
    const o = viewCache.orders[orderId];
    if (!o) return;
    App._openChatModal(o.productTitle, o.productPrice, o.sellerName, o.sellerWa || '');
  },

  _openChatModal(title, price, sellerName, sellerWa) {
    const msg = `Halo kak ${sellerName}, saya lihat ${title} (${rp(price)}) di Prelove Campus. Masih tersedia?`;
    const url = waLink(sellerWa, msg);
    openModal(`<div class="modal-head"><h3 class="row">${icon('message-circle')} Hubungi penjual</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Anda akan diarahkan ke WhatsApp <strong>${esc(sellerName)}</strong> dengan pesan otomatis:</p>
      <div style="background:#E7F7EE;padding:12px;border-radius:12px;font-size:14px">${esc(msg)}</div>
      ${url
        ? `<a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener" onclick="App.close()">${icon('external-link')} Buka WhatsApp (+62${esc(sellerWa)})</a>`
        : `<p class="small muted">Penjual belum mencantumkan nomor WhatsApp di profilnya. Gunakan catatan COD untuk berkoordinasi.</p>`}
      </div>`);
  },

  chatBuyer(orderId) {
    const c = viewCache.orders[orderId];
    if (!c) return;
    const buyerName = c.buyerName || c.buyer || 'Pembeli';
    const msg = `Halo ${buyerName}, terkait jadwal COD untuk "${c.productTitle}" di Prelove Campus...`;
    const url = waLink(c.buyerWa || '', msg);
    if (!url) return toast(`${buyerName} belum mengisi nomor WhatsApp`, 'alert-circle');
    window.open(url, '_blank', 'noopener');
  },

  report(id) {
    if (!state.user) return go('/login');
    openModal(`<div class="modal-head"><h3 class="row">${icon('flag')} Laporkan iklan</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitReport(event,'${esc(id)}')">
        ${['Indikasi penipuan', 'Foto bukan foto asli', 'Barang sudah terjual tapi masih tayang', 'Harga tidak masuk akal', 'Barang terlarang', 'Lainnya'].map((r, i) => `<label class="filter-opt"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? 'checked' : ''} /> ${r}</label>`).join('')}
        <textarea class="textarea" name="detail" placeholder="Detail tambahan (opsional)"></textarea>
        <button class="btn btn-primary" type="submit">Kirim laporan</button>
      </form>`);
  },

  async submitReport(e, productId) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    return withBusy(e, 'Mengirim…', async () => {
      try {
        await Api.reportProduct(productId, { reason: d.reason, detail: d.detail });
        closeModal();
        toast('Laporan diterima. Admin meninjau maks. 1×24 jam', 'shield-check');
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async finishOrder(id) {
    return withBusy(null, 'Menyelesaikan…', async () => {
      try {
        const res = await Api.updateOrderStatus(id, 'Selesai');
        state.user.points = res.buyerPoints;
        toast(`Transaksi selesai · +${res.earnedPoints} poin`, 'gift');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  cancelOrder(id, asSeller = false) {
    const reasons = asSeller
      ? ['Pembeli tidak hadir di meeting point', 'Jadwal tidak cocok lagi', 'Kendala mendadak', 'Lainnya']
      : ['Sudah dapat barang lain', 'Jadwal berubah', 'Salah pilih barang', 'Lainnya'];
    openModal(`<div class="modal-head"><h3>Batalkan jadwal COD?</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.doCancel(event,'${esc(id)}')">
        <p class="muted small">${asSeller ? 'Barang akan kembali tersedia di katalog dan voucher pembeli (jika ada) akan dikembalikan.' : 'Penjual akan diberi tahu.'}</p>
        <div class="field"><label>Alasan pembatalan</label>
          <select class="select" name="reason">${reasons.map((r) => `<option>${esc(r)}</option>`).join('')}</select>
        </div>
        <div class="row"><button type="button" class="btn btn-block" onclick="App.close()">Tutup</button><button class="btn btn-primary btn-block" style="background:var(--danger);border-color:var(--danger)" type="submit">Ya, batalkan</button></div>
      </form>`);
  },

  async doCancel(e, id) {
    e.preventDefault();
    const reason = new FormData(e.target).get('reason') || '';
    return withBusy(e, 'Membatalkan…', async () => {
      try {
        await Api.updateOrderStatus(id, 'Dibatalkan', { cancelReason: reason });
        closeModal();
        toast('Pesanan dibatalkan', 'x-circle');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  sellerFinishOrder(id) {
    openModal(`<div class="modal-head"><h3>Konfirmasi Serah Terima COD</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitSellerFinish(event,'${esc(id)}')">
        <p class="muted small">Minta <strong>4 digit kode serah terima</strong> dari halaman Pesanan pembeli setelah barang diserahkan dan dibayar.</p>
        <div class="field"><label>Kode serah terima (4 digit)</label>
          <input class="input" name="handoverCode" inputmode="numeric" maxlength="4" pattern="\\d{4}" required placeholder="cth. 4821" style="font-size:20px;font-weight:700;letter-spacing:.2em;text-align:center" />
        </div>
        <p class="hint" id="pinErr" style="color:var(--danger)"></p>
        <button class="btn btn-primary btn-lg" type="submit">${icon('package-check')} Selesaikan Transaksi</button>
      </form>`);
  },

  async submitSellerFinish(e, id) {
    e.preventDefault();
    const handoverCode = String(new FormData(e.target).get('handoverCode') || '').trim();
    const err = $('#pinErr');
    return withBusy(e, 'Memeriksa PIN…', async () => {
      try {
        await Api.updateOrderStatus(id, 'Selesai', { handoverCode });
        closeModal();
        toast('Transaksi COD selesai 🎉', 'check-circle-2');
        render();
      } catch (ex) {
        if (err) err.textContent = ex.message;
        toast(ex.message, 'alert-circle');
      }
    });
  },

  reviewOrder(id) {
    state.ui.reviewStars = 5;
    openModal(`<div class="modal-head"><h3>Beri ulasan</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitReview(event,'${esc(id)}')">
        <div class="row" id="starPick" style="gap:6px">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="btn btn-ghost" style="padding:4px" onclick="App.pickStar(${n})">${icon('star')}</button>`).join('')}</div>
        <textarea class="textarea" name="text" required minlength="3" placeholder="Bagaimana kondisi barang dan pengalaman COD-nya?"></textarea>
        <p class="hint" id="revErr" style="color:var(--danger)"></p>
        <button class="btn btn-primary" type="submit">Kirim ulasan (+5 poin)</button>
      </form>`);
    refreshIcons();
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

  async submitReview(e, id) {
    e.preventDefault();
    const text = new FormData(e.target).get('text').trim();
    return withBusy(e, 'Mengirim…', async () => {
      try {
        const res = await Api.reviewOrder(id, { rating: state.ui.reviewStars, text });
        state.user.points = res.points;
        closeModal();
        toast('Terima kasih! Ulasan terkirim · +5 poin', 'star');
        render();
      } catch (ex) {
        const err = $('#revErr');
        if (err) err.textContent = ex.message;
      }
    });
  },

  async redeem(cost, value) {
    return withBusy(null, 'Menukar…', async () => {
      try {
        const { voucher, balance } = await Api.redeemPoints(cost);
        state.user.points = balance;
        openModal(`<div class="modal-head"><h3>Voucher berhasil ditukar 🎉</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
          <div class="stack" style="text-align:center"><p class="muted">Pilih kode ini saat mengajukan COD. Diskon ${rp(value)} ditanggung Prelove Campus.</p>
          <div style="font-size:28px;font-weight:800;letter-spacing:.12em;border:2px dashed var(--primary);border-radius:12px;padding:14px;color:var(--primary)">${esc(voucher.code)}</div>
          <button type="button" class="btn btn-primary" onclick="App.close()">Oke</button></div>`);
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async saveProfile(e) {
    e.preventDefault();
    return withBusy(e, 'Menyimpan…', async () => {
      try {
        const { user } = await Api.saveProfile(Object.fromEntries(new FormData(e.target)));
        state.user = user;
        toast('Profil disimpan');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async changePassword(e) {
    e.preventDefault();
    const form = e.target;
    const d = Object.fromEntries(new FormData(form));
    const err = $('#pwChangeErr');
    if (!d.currentPassword || !d.newPassword) {
      if (err) err.textContent = 'Lengkapi kata sandi saat ini dan kata sandi baru.';
      return;
    }
    if (d.newPassword.length < 8) {
      if (err) err.textContent = 'Kata sandi baru minimal 8 karakter.';
      return;
    }
    if (d.newPassword !== d.confirmPassword) {
      if (err) err.textContent = 'Konfirmasi kata sandi baru tidak cocok.';
      return;
    }
    if (err) err.textContent = '';
    return withBusy(e, 'Memperbarui…', async () => {
      try {
        const res = await Api.changePassword({ currentPassword: d.currentPassword, newPassword: d.newPassword });
        form.reset();
        toast(res.message || 'Kata sandi berhasil diperbarui', 'shield-check');
      } catch (ex) {
        if (err) err.textContent = ex.message;
        toast(ex.message, 'alert-circle');
      }
    });
  },

  pickChip(el) {
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    el.classList.add('active');
  },

  fileChosen(input) {
    if (input.files[0]) {
      const lbl = $('#ticketFileLabel');
      if (lbl) lbl.textContent = input.files[0].name;
    }
  },

  async submitTicket(e) {
    e.preventDefault();
    const form = e.target;
    const desc = form.desc.value.trim();
    const err = $('#ticketErr');
    if (desc.length < 10) return (err.textContent = 'Ceritakan kronologi minimal 10 karakter.');
    err.textContent = '';

    const fd = new FormData();
    fd.append('type', $('#ticketType .chip.active').textContent);
    fd.append('ref', form.ref.value);
    fd.append('desc', desc);
    if (form.proof?.files?.[0]) fd.append('proof', form.proof.files[0]);

    return withBusy(e, 'Mengirim…', async () => {
      try {
        const { ticket } = await Api.createTicket(fd);
        toast(`Tiket #${ticket.ticketNo} dibuat. Admin merespons maks. 1×24 jam`, 'ticket');
        render();
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  },

  async notifications() {
    try {
      const { notifications } = await Api.getNotifications();
      openModal(`<div class="modal-head"><h3>Notifikasi</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
        <div class="stack" style="gap:8px">
        ${notifications.length
          ? notifications.map((n) => {
              const inner = `<span class="ic-circle" style="background:var(--surface-2)">${icon(n.icon || 'bell')}</span>
                <div style="flex:1;min-width:0"><div>${esc(n.message)}</div><div class="small muted">${esc(n.timeLabel)}</div></div>
                ${n.link ? icon('chevron-right') : ''}`;
              return n.link
                ? `<a class="notif-item ${n.read ? '' : 'unread'}" href="${esc(n.link)}" onclick="App.close()">${inner}</a>`
                : `<div class="notif-item ${n.read ? '' : 'unread'}">${inner}</div>`;
            }).join('')
          : '<p class="muted">Belum ada notifikasi.</p>'}
        </div>`);
      if (state.unreadNotifs > 0) {
        state.unreadNotifs = 0;
        await Api.markNotificationsRead().catch(() => {});
        $('#topbar').innerHTML = renderTopbar(parseHash().parts);
        refreshIcons();
      }
    } catch (ex) {
      toast(ex.message, 'alert-circle');
    }
  },

  // ---- seller ----
  async codAction(id, status) {
    return withBusy(null, 'Memproses…', async () => {
      try {
        await Api.updateOrderStatus(id, status);
        toast({ Dijadwalkan: 'COD diterima & dijadwalkan', Ditolak: 'Permintaan ditolak', Selesai: 'Transaksi selesai 🎉' }[status], status === 'Ditolak' ? 'x-circle' : 'check-circle-2');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  codReschedule(id) {
    const c = viewCache.orders[id];
    const currentMp = c?.mp || MEETING_POINTS[0];
    const today = new Date();
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() + i + 1);
      return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    });
    openModal(`<div class="modal-head"><h3>Usulkan waktu lain</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <form class="stack" onsubmit="App.submitReschedule(event,'${esc(id)}')">
        <div class="field"><label>Meeting point</label><select class="select" name="mp">${MEETING_POINTS.map((m) => `<option ${m === currentMp ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="form-grid">
          <div class="field"><label>Tanggal</label><select class="select" name="date">${dates.map((d) => `<option>${d}</option>`).join('')}</select></div>
          <div class="field"><label>Jam</label><select class="select" name="hour">${['08.00', '10.00', '12.00', '13.00', '15.00', '16.30', '19.00'].map((h) => `<option ${h === '13.00' ? 'selected' : ''}>${h}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Catatan (opsional)</label><input class="input" name="note" placeholder="cth. Saya ada kelas sampai 12.30" /></div>
        <button class="btn btn-primary" type="submit">Kirim usulan</button>
      </form>`);
  },

  async submitReschedule(e, id) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    return withBusy(e, 'Mengirim…', async () => {
      try {
        await Api.rescheduleOrder(id, d);
        closeModal();
        toast('Usulan jadwal COD baru dikirim', 'send');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async confirmSchedule(id) {
    return withBusy(null, 'Menyetujui…', async () => {
      try {
        await Api.confirmOrderSchedule(id);
        toast('Jadwal COD baru disetujui', 'check-circle-2');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async setStatus(id, status) {
    try {
      await Api.updateProductStatus(id, status);
      toast(`Status diperbarui: ${status}`);
      render();
    } catch (ex) {
      toast(ex.message, 'alert-circle');
      render();
    }
  },

  deleteListing(id) {
    openModal(`<div class="modal-head"><h3>Hapus listing?</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack"><p class="muted">Listing akan dihapus permanen dari katalog. Biaya listing yang sudah dibayar tidak dapat dikembalikan.</p>
      <div class="row"><button type="button" class="btn btn-block" onclick="App.close()">Batal</button><button type="button" class="btn btn-primary btn-block" style="background:var(--danger);border-color:var(--danger)" onclick="App.doDelete('${esc(id)}')">Hapus</button></div></div>`);
  },

  async doDelete(id) {
    return withBusy(null, 'Menghapus…', async () => {
      try {
        await Api.deleteProduct(id);
        closeModal();
        toast('Listing dihapus', 'trash-2');
        render();
      } catch (ex) {
        toast(ex.message, 'alert-circle');
      }
    });
  },

  addPhotos(input) {
    const totalNow = state.ui.existingPhotos.length + state.ui.photoFiles.length;
    const files = [...input.files].slice(0, Math.max(0, 4 - totalNow));
    if (!files.length) return;
    files.forEach((f) => {
      state.ui.photoFiles.push({ file: f, previewUrl: URL.createObjectURL(f) });
    });
    App.rerenderSellKeepingValues();
  },

  removePhoto(type, idx) {
    if (type === 'existing') {
      state.ui.existingPhotos.splice(idx, 1);
    } else {
      const [removed] = state.ui.photoFiles.splice(idx, 1);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
    }
    App.rerenderSellKeepingValues();
  },

  pickCond(el, c) {
    state.ui.sellCond = c;
    App.pickChip(el);
    updateFee();
  },

  rerenderSellKeepingValues() {
    const f = $('#sellForm');
    const vals = f ? Object.fromEntries(new FormData(f)) : {};
    const photoSlots = $('#photoRow');
    const aiBody = $('#aiBody');

    // Update photo row and AI body without wiping DOM unnecessarily, or re-render form
    const allPreviews = [
      ...state.ui.existingPhotos.map((url, idx) => ({ type: 'existing', idx, url })),
      ...state.ui.photoFiles.map((pf, idx) => ({ type: 'new', idx, url: pf.previewUrl })),
    ];
    if (photoSlots) {
      photoSlots.innerHTML = Array.from({ length: 4 }, (_, i) => {
        const item = allPreviews[i];
        if (item) {
          return `<div class="photo-slot" style="background:url(${esc(item.url)}) center/cover">
            <button type="button" class="photo-del" title="Hapus foto" onclick="App.removePhoto('${item.type}', ${item.idx})">×</button>
          </div>`;
        }
        return `<label class="photo-slot" style="cursor:pointer">${icon(i === 0 ? 'image-plus' : 'plus')}<input type="file" accept="image/*" multiple hidden onchange="App.addPhotos(this)" /></label>`;
      }).join('');
    }
    if (aiBody && state.ui.aiResult) {
      const ai = state.ui.aiResult;
      aiBody.innerHTML = `<div class="ai-result"><div class="small muted">Kisaran harga wajar</div><div class="range">${rp(ai.min)} – ${rp(ai.max)}</div><p class="small muted mt-1">Berdasarkan ${ai.samples} data pasar sejenis & kondisi “${esc(ai.cond)}”.</p>
        <button type="button" class="btn btn-ai btn-sm mt-2" onclick="App.useAiPrice()">Pakai ${rp(ai.mid)}</button></div>`;
    }
    if (f) {
      Object.entries(vals).forEach(([k, v]) => {
        const el = f.elements[k];
        if (!el || el.type === 'file') return;
        if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
      });
    }
    refreshIcons();
    updateFee();
  },

  async runAi() {
    const d = readSellForm();
    if (!d.cat || !d.cond || !d.newPrice) return toast('Isi kategori, kondisi, dan harga beli baru dulu', 'alert-circle');
    $('#aiBody').innerHTML = `<div class="row small" style="color:var(--ai);font-weight:600"><span class="loader"><i></i><i></i><i></i></span> Menghitung harga pasar dari database…</div>`;
    try {
      const est = await Api.estimatePrice({ cat: d.cat, cond: d.cond, newPrice: d.newPrice, months: d.months || 6 });
      state.ui.aiResult = est;
      App.rerenderSellKeepingValues();
    } catch (ex) {
      toast(ex.message, 'alert-circle');
    }
  },

  useAiPrice() {
    const el = $('#priceInput');
    if (el && state.ui.aiResult) {
      el.value = state.ui.aiResult.mid;
      updateFee();
    }
  },

  async submitListing(e, editId = null) {
    e.preventDefault();
    const d = readSellForm();
    const err = $('#sellErr');
    const totalPhotos = state.ui.existingPhotos.length + state.ui.photoFiles.length;

    const missing = [];
    if (totalPhotos < 1) missing.push('foto');
    if (!d.title) missing.push('nama barang');
    if (!d.cat) missing.push('kategori');
    if (!d.cond) missing.push('kondisi');
    if (!d.defects) missing.push('kekurangan');
    if (!d.mp) missing.push('meeting point');
    if (!d.price) missing.push('harga jual');
    if (!editId) {
      const waDigits = String(d.wa || '').replace(/\D/g, '');
      if (waDigits.length < 8) missing.push('nomor WhatsApp aktif');
    }
    if (missing.length) return (err.textContent = 'Lengkapi: ' + missing.join(', ') + '.');

    if (editId) {
      err.textContent = '';
      const fd = new FormData();
      Object.entries({
        title: d.title, cat: d.cat, cond: d.cond, defects: d.defects, mp: d.mp,
        price: d.price, newPrice: d.newPrice || '', months: d.months || 6,
        size: d.size || '', reason: d.reason || '',
      }).forEach(([k, v]) => fd.append(k, String(v)));
      fd.append('existingPhotos', JSON.stringify(state.ui.existingPhotos));
      state.ui.photoFiles.forEach((pf) => fd.append('photos', pf.file));

      return withBusy(e, 'Menyimpan…', async () => {
        try {
          await Api.updateProduct(editId, fd);
          state.ui.photoFiles.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
          state.ui.photoFiles = [];
          state.ui.existingPhotos = [];
          state.ui.editingId = null;
          state.ui.editingOrigPrice = 0;
          state.ui.sellCond = '';
          state.ui.aiResult = null;
          toast('Perubahan listing disimpan');
          go('/seller/listing');
        } catch (ex) {
          if (ex.status === 402 && ex.data?.topUpRequired) {
            state.ui.pendingEditFd = { id: editId, fd };
            App.openPaymentModal({
              title: 'Bayar selisih biaya listing',
              itemTitle: `${d.title} (kenaikan harga)`,
              price: d.price,
              fee: ex.data.topUpFee,
              rate: ex.data.newRate,
              confirmFn: 'App.confirmEditTopUp()',
              btnText: `Bayar ${rp(ex.data.topUpFee)} & Simpan`,
            });
            return;
          }
          err.textContent = ex.message;
        }
      });
    }

    if (!d.honest) return (err.textContent = 'Centang pernyataan kesesuaian foto & kondisi.');
    err.textContent = '';
    const { rate, fee } = listingFee(d.price);
    state.ui.pendingListing = d;
    App.openPaymentModal({
      title: 'Bayar biaya listing',
      itemTitle: d.title,
      price: d.price,
      fee,
      rate,
      confirmFn: 'App.publishListing()',
      btnText: `Bayar ${rp(fee)} & Tayangkan`,
    });
  },

  paymentInstructionHtml(method, fee) {
    if (method === 'QRIS') {
      return `<div class="notice notice-green small">${icon('qr-code')} <div><strong>Scan QRIS Prelove Campus</strong><div class="small">Merchant: Prelove Campus Official · Nominal tepat: <strong>${rp(fee)}</strong></div></div></div>`;
    }
    if (method === 'Transfer Virtual Account') {
      return `<div class="notice notice-green small">${icon('landmark')} <div><strong>Virtual Account Bank Kampus</strong><div class="small">No. VA: <code>8808 1040 0026 7711</code> · Nominal: <strong>${rp(fee)}</strong></div></div></div>`;
    }
    return `<div class="notice notice-green small">${icon('smartphone')} <div><strong>Pembayaran ${esc(method)}</strong><div class="small">Tujuan: <code>0811-0000-7711</code> (Prelove Campus) · Nominal: <strong>${rp(fee)}</strong></div></div></div>`;
  },

  updatePayMethod(method, fee) {
    const box = $('#payInstrBox');
    if (box) {
      box.innerHTML = App.paymentInstructionHtml(method, fee);
      refreshIcons();
    }
  },

  openPaymentModal({ title, itemTitle, price, fee, rate, confirmFn, btnText }) {
    const methods = ['QRIS', 'GoPay', 'OVO', 'DANA', 'Transfer Virtual Account'];
    openModal(`<div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" onclick="App.close()">${icon('x')}</button></div>
      <div class="stack">
        <div class="fee-box">
          <div class="row"><span class="muted">${esc(itemTitle)}</span><strong>${rp(price)}</strong></div>
          <div class="row"><span class="muted">Biaya listing (${Math.round(rate * 100)}%)</span><strong>${rp(fee)}</strong></div>
        </div>
        <div class="field"><label>Metode pembayaran</label>
          ${methods.map((m, i) => `<label class="filter-opt" style="border:1px solid var(--border);border-radius:10px;padding:10px 12px"><input type="radio" name="pay" value="${esc(m)}" ${i === 0 ? 'checked' : ''} onchange="App.updatePayMethod(this.value, ${fee})" /> ${m}</label>`).join('')}
        </div>
        <div id="payInstrBox">${App.paymentInstructionHtml('QRIS', fee)}</div>
        <button type="button" class="btn btn-accent btn-lg" onclick="${confirmFn}">${esc(btnText)}</button>
        <p class="small muted" style="text-align:center">Pembayaran dicatat ke riwayat transaksi listing Anda dengan kode referensi resmi.</p>
      </div>`);
  },

  async confirmEditTopUp() {
    const pending = state.ui.pendingEditFd;
    if (!pending) return;
    const payEl = document.querySelector('input[name="pay"]:checked');
    const paymentMethod = payEl ? payEl.value : 'QRIS';
    pending.fd.set('paymentMethod', paymentMethod);

    return withBusy(null, 'Memproses pembayaran…', async () => {
      try {
        const res = await Api.updateProduct(pending.id, pending.fd);
        state.ui.photoFiles.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
        state.ui.photoFiles = [];
        state.ui.existingPhotos = [];
        state.ui.editingId = null;
        state.ui.editingOrigPrice = 0;
        state.ui.sellCond = '';
        state.ui.aiResult = null;
        state.ui.pendingEditFd = null;
        closeModal();
        const ref = res.topUpPayment?.paymentRef ? ` (${res.topUpPayment.paymentRef})` : '';
        toast(`Pembayaran selisih berhasil${ref} & listing diperbarui`);
        go('/seller/listing');
      } catch (ex) {
        closeModal();
        toast(ex.message, 'alert-circle');
      }
    });
  },

  async publishListing() {
    const d = state.ui.pendingListing;
    if (!d) return;
    const payEl = document.querySelector('input[name="pay"]:checked');
    const paymentMethod = payEl ? payEl.value : 'QRIS';

    const fd = new FormData();
    Object.entries({
      title: d.title, cat: d.cat, cond: d.cond, defects: d.defects, mp: d.mp,
      price: d.price, newPrice: d.newPrice || '', months: d.months || 6,
      size: d.size || '', reason: d.reason || '', wa: d.wa || '', paymentMethod,
    }).forEach(([k, v]) => fd.append(k, String(v)));
    state.ui.photoFiles.forEach((pf) => fd.append('photos', pf.file));

    return withBusy(null, 'Menayangkan…', async () => {
      try {
        await Api.createProduct(fd);
        if (state.user && d.wa) state.user.wa = String(d.wa).replace(/\D/g, '').replace(/^0/, '');
        state.ui.photoFiles.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
        state.ui.photoFiles = [];
        state.ui.existingPhotos = [];
        state.ui.sellCond = '';
        state.ui.aiResult = null;
        state.ui.pendingListing = null;
        closeModal();
        toast('Barang berhasil ditayangkan! 🎉');
        go('/seller/listing');
      } catch (ex) {
        closeModal();
        const err = $('#sellErr');
        if (err) err.textContent = ex.message;
        toast(ex.message, 'alert-circle');
      }
    });
  },

  scrollTo(id) {
    if (parseHash().parts.length) go('/');
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 120);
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
document.addEventListener('keydown', (e) => {
  const lb = $('#lightbox');
  if (lb && !lb.hidden) {
    if (e.key === 'Escape') { App.closeLightbox(); return; }
    if (e.key === 'ArrowLeft') { App.stepLightbox(-1); return; }
    if (e.key === 'ArrowRight') { App.stepLightbox(1); return; }
  }
  if (e.key === 'Escape') closeModal();
});
render();
