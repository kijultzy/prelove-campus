import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import Icon from './Icon.jsx';
import { SpotlightCard } from './reactbits/index.js';
import { catOf, priceVerdict, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

const STATUS_BADGE_MAP = {
  Tersedia: 'badge-green',
  Dipesan: 'badge-warn',
  Terjual: 'badge-danger',
  Menunggu: 'badge-warn',
  'Menunggu konfirmasi': 'badge-warn',
  Dijadwalkan: 'badge-ai',
  Selesai: 'badge-green',
  Dibatalkan: 'badge-danger',
  Ditolak: 'badge-danger',
  Diproses: 'badge-ai',
  Aktif: 'badge-green',
  Direservasi: 'badge-warn',
  Terpakai: 'badge-danger',
  Kedaluwarsa: 'badge-warn',
  Ditindak: 'badge-green',
  Ditinjau: 'badge-warn',
};

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_BADGE_MAP[status] || ''}`}>{status}</span>;
}

export function Stars({ rating, count }) {
  const r = Number(rating || 0);
  const label = r > 0 ? r.toFixed(1) : 'Baru';
  return (
    <>
      <span className="stars">
        <Icon name="star" /> {label}
      </span>
      {count != null && <span className="muted"> ({count})</span>}
    </>
  );
}

export function ProductVisual({ product }) {
  const src = product.photo || (product.photos && product.photos[0]);
  if (src) {
    return <img src={src} alt={product.title} loading="lazy" />;
  }
  return <Icon name={product.icon || catOf(product.cat).icon} />;
}

export function EmptyState({ iconName, title, text, action = null }) {
  return (
    <div className="empty">
      <div className="ic-circle">
        <Icon name={iconName} />
      </div>
      <h3>{title}</h3>
      <p className="mt-1">{text}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function PageLoader({ text = 'Memuat halaman…' }) {
  return (
    <div className="container page">
      <div className="card empty">
        <div className="loader">
          <i />
          <i />
          <i />
        </div>
        <p className="mt-2">{text}</p>
      </div>
    </div>
  );
}

export function PasswordField({
  name,
  id,
  label,
  extraLabel = null,
  placeholder = '••••••••',
  autoComplete = 'off',
  minLength,
  required = false,
  value,
  onChange,
  defaultValue,
}) {
  const [show, setShow] = useState(false);
  const inputId = id || `pw_${name}`;
  return (
    <div className="field">
      {(label || extraLabel) && (
        <div className="row between">
          <label htmlFor={inputId}>{label}</label>
          {extraLabel}
        </div>
      )}
      <div className="pw-wrap">
        <input
          className="input"
          id={inputId}
          name={name}
          type={show ? 'text' : 'password'}
          placeholder={placeholder}
          autoComplete={autoComplete}
          minLength={minLength}
          required={required}
          value={value}
          onChange={onChange}
          defaultValue={defaultValue}
        />
        <button
          type="button"
          className="pw-toggle"
          aria-label="Tampilkan atau sembunyikan kata sandi"
          onClick={() => setShow((v) => !v)}
        >
          <Icon name={show ? 'eye-off' : 'eye'} />
        </button>
      </div>
    </div>
  );
}

export function GuardView({ role = null, children }) {
  const { user, booted, switchRole, showToast } = useApp();
  const [switching, setSwitching] = useState(false);

  if (!booted) return <PageLoader />;

  if (!user) {
    return (
      <div className="container page">
        <div className="card empty">
          <div className="ic-circle">
            <Icon name="lock" />
          </div>
          <h3>Masuk dulu, yuk</h3>
          <p className="mt-1">Halaman ini khusus mahasiswa yang sudah masuk dengan email kampus.</p>
          <div className="row mt-3" style={{ justifyContent: 'center' }}>
            <Link className="btn btn-primary" to="/login">
              Masuk
            </Link>
            <Link className="btn" to="/daftar">
              Daftar
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (role && user.role !== role) {
    const label = role === 'seller' ? 'Penjual' : 'Pembeli';
    const currentLabel = user.role === 'seller' ? 'Penjual' : 'Pembeli';
    return (
      <div className="container page">
        <div className="card empty">
          <div className="ic-circle">
            <Icon name="repeat" />
          </div>
          <h3>Halaman ini untuk mode {label}</h3>
          <p className="mt-1">
            Anda sedang di mode {currentLabel}. Satu akun bisa beralih kapan saja.
          </p>
          <div className="row mt-3" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={switching}
              onClick={async () => {
                setSwitching(true);
                try {
                  await switchRole(role);
                } catch (ex) {
                  showToast(ex.message, 'alert-circle');
                } finally {
                  setSwitching(false);
                }
              }}
            >
              {switching ? 'Mengalihkan…' : `Beralih ke mode ${label}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

export function BuyerShell({ active, children }) {
  const items = [
    ['pesanan', 'receipt', 'Pesanan COD'],
    ['wishlist', 'heart', 'Wishlist'],
    ['poin', 'gift', 'Poin Loyalitas'],
    ['profil', 'user', 'Profil'],
    ['pengaduan', 'life-buoy', 'Pengaduan'],
  ];
  return (
    <div className="container page">
      <div className="dash">
        <nav className="side-nav buyer">
          {items.map(([p, ic, l]) => (
            <Link key={p} to={`/${p}`} className={active === p ? 'active' : ''}>
              <Icon name={ic} /> {l}
            </Link>
          ))}
        </nav>
        <div className="stack" style={{ gap: 20 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function SellerShell({ active, pendingCount = null, children }) {
  const items = [
    ['seller', 'layout-dashboard', 'Dashboard', null],
    ['seller/listing', 'package', 'Listing Saya', null],
    ['seller/jual', 'plus-circle', 'Jual Barang', null],
    ['seller/cod', 'handshake', 'Permintaan COD', pendingCount],
    ['seller/ulasan', 'star', 'Ulasan', null],
    ['profil', 'user', 'Profil', null],
    ['pengaduan', 'life-buoy', 'Pengaduan', null],
  ];
  return (
    <div className="container page">
      <div className="dash">
        <nav className="side-nav">
          {items.map(([p, ic, l, n]) => (
            <Link key={p} to={`/${p}`} className={active === p ? 'active' : ''}>
              <Icon name={ic} /> {l}
              {n ? <span className="count">{n}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="stack" style={{ gap: 20 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function ProductCard({ product: p }) {
  const { user, wishIds, toggleWish } = useApp();
  const navigate = useNavigate();
  const s = p.sellerInfo || { name: 'Penjual', rating: 0 };
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const wished = wishIds.includes(p.id);
  const canWish = !(user && p.seller === user.id);

  return (
    <SpotlightCard as={Link} to={`/produk/${p.id}`} className="p-card" spotlightColor="rgba(31, 111, 74, 0.10)">
      <div className={`p-thumb ${p.status === 'Terjual' ? 'sold' : ''}`} style={{ background: c.color }}>
        <ProductVisual product={p} />
        <div className="tl">
          {p.ad ? (
            <span className="badge badge-accent">
              <Icon name="zap" /> Unggulan
            </span>
          ) : null}
          {p.status !== 'Tersedia' && <StatusBadge status={p.status} />}
        </div>
        {canWish && (
          <motion.button
            type="button"
            className={`wish ${wished ? 'on' : ''}`}
            aria-label="Simpan"
            whileTap={{ scale: 0.82 }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWish(p.id, navigate);
            }}
          >
            <Icon name="heart" />
          </motion.button>
        )}
      </div>
      <div className="p-body">
        <div className="p-title">{p.title}</div>
        <div className="p-price">{rp(p.price)}</div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className={`badge ${v.cls}`}>
            <Icon name={v.icon} /> {v.label}
          </span>
          <span className="badge">{p.cond}</span>
        </div>
        <div className="p-meta">
          <Icon name="map-pin" /> {p.mp}
        </div>
        <div className="p-seller">
          <span className="row" style={{ gap: 5 }}>
            {s.name.split(' ')[0]}
            <span className="verified">
              <Icon name="badge-check" />
            </span>
          </span>
          <Stars rating={s.rating} />
        </div>
      </div>
    </SpotlightCard>
  );
}
