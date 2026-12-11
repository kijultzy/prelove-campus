import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import Icon from './Icon.jsx';
import { initials } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function Topbar() {
  const { user, unreadNotifs, openNotificationsModal, switchRole, logout, showToast } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [qInput, setQInput] = useState('');
  const menuRef = useRef(null);

  const isSeller = user?.role === 'seller';
  const cur = location.pathname.replace(/^\/+|\/+$/g, '');

  useEffect(() => {
    setQInput(location.pathname.startsWith('/katalog') ? searchParams.get('q') || '' : '');
    setMenuOpen(false);
  }, [location.pathname, searchParams]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = qInput.trim();
    navigate('/katalog' + (q ? '?q=' + encodeURIComponent(q) : ''));
  };

  const scrollToSection = (id) => {
    if (location.pathname !== '/') navigate('/');
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 120);
  };

  const handleSwitchRole = async () => {
    const nextRole = isSeller ? 'buyer' : 'seller';
    setMenuOpen(false);
    try {
      await switchRole(nextRole);
      navigate(nextRole === 'seller' ? '/seller' : '/');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    }
  };

  const navLinks = !user
    ? [
        { p: '', label: 'Beranda', to: '/' },
        { p: 'katalog', label: 'Katalog', to: '/katalog' },
        { p: 'cara-kerja', label: 'Cara Kerja', onClick: () => scrollToSection('cara-kerja') },
      ]
    : isSeller
      ? [
          { p: 'seller', label: 'Dashboard', to: '/seller' },
          { p: 'seller/listing', label: 'Listing Saya', to: '/seller/listing' },
          { p: 'seller/cod', label: 'Permintaan COD', to: '/seller/cod' },
          { p: 'katalog', label: 'Katalog', to: '/katalog' },
        ]
      : [
          { p: '', label: 'Beranda', to: '/' },
          { p: 'katalog', label: 'Katalog', to: '/katalog' },
          { p: 'pesanan', label: 'Pesanan', to: '/pesanan' },
          { p: 'poin', label: 'Poin', to: '/poin' },
        ];

  return (
    <header className="topbar" id="topbar">
      <div className="container topbar-inner">
        <Link className="logo" to={isSeller ? '/seller' : '/'}>
          <span className="logo-mark">
            <Icon name="recycle" />
          </span>
          <span>
            Prelove<em>Campus</em>
          </span>
        </Link>

        <form className="search" onSubmit={handleSearch}>
          <Icon name="search" />
          <input
            name="q"
            placeholder="Cari jaket, meja lipat, kalkulator…"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
          />
        </form>

        <nav className="nav-links">
          {navLinks.map((item) =>
            item.onClick ? (
              <button
                key={item.p}
                type="button"
                className="link-btn"
                style={{ padding: '8px 12px', borderRadius: 999, fontWeight: 600, fontSize: 14, color: 'var(--muted)' }}
                onClick={item.onClick}
              >
                {item.label}
              </button>
            ) : (
              <Link key={item.p} to={item.to} className={cur === item.p ? 'active' : ''}>
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="top-actions">
          {user ? (
            <>
              {isSeller ? (
                <Link className="btn btn-accent btn-sm hide-sm" to="/seller/jual">
                  <Icon name="plus" /> Jual Barang
                </Link>
              ) : (
                <Link className="icon-btn hide-sm" to="/wishlist" title="Wishlist">
                  <Icon name="heart" />
                </Link>
              )}
              <button
                type="button"
                className="icon-btn notif-btn"
                title="Notifikasi"
                onClick={openNotificationsModal}
              >
                <Icon name="bell" />
                {unreadNotifs > 0 && <span className="dot" />}
              </button>
              <div className="user-menu" ref={menuRef}>
                <button
                  type="button"
                  className="user-menu-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((o) => !o);
                  }}
                >
                  <span className={`avatar ${isSeller ? 'alt' : ''}`}>{initials(user.name)}</span>
                </button>
                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      className="dropdown"
                      id="userDropdown"
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                    >
                      <div className="dropdown-head">
                        <div className="row">
                          <strong>{user.name}</strong>
                          <span className="verified">
                            <Icon name="badge-check" />
                          </span>
                        </div>
                        <div className="small muted">{user.email}</div>
                        <span className={`role-pill ${isSeller ? 'role-seller' : 'role-buyer'} mt-1`}>
                          <Icon name={isSeller ? 'store' : 'shopping-bag'} /> Mode{' '}
                          {isSeller ? 'Penjual' : 'Pembeli'}
                        </span>
                      </div>
                      <button type="button" className="dd-item" onClick={handleSwitchRole}>
                        <Icon name="repeat" /> Beralih ke mode {isSeller ? 'Pembeli' : 'Penjual'}
                      </button>
                      <button
                        type="button"
                        className="dd-item"
                        onClick={() => {
                          setMenuOpen(false);
                          openNotificationsModal();
                        }}
                      >
                        <Icon name="bell" /> Notifikasi{' '}
                        {unreadNotifs > 0 && <span className="badge badge-accent">{unreadNotifs}</span>}
                      </button>
                      <Link to="/profil" onClick={() => setMenuOpen(false)}>
                        <Icon name="user" /> Profil Saya
                      </Link>
                      {user.isAdmin && (
                        <Link to="/admin" onClick={() => setMenuOpen(false)}>
                          <Icon name="shield" /> Panel Admin
                        </Link>
                      )}
                      {isSeller ? (
                        <Link to={`/toko/${user.id}`} onClick={() => setMenuOpen(false)}>
                          <Icon name="store" /> Lihat Toko Saya
                        </Link>
                      ) : (
                        <Link to="/poin" onClick={() => setMenuOpen(false)}>
                          <Icon name="gift" /> Poin Loyalitas
                        </Link>
                      )}
                      <Link to="/pengaduan" onClick={() => setMenuOpen(false)}>
                        <Icon name="life-buoy" /> Pusat Pengaduan
                      </Link>
                      <button
                        type="button"
                        className="dd-item btn-danger"
                        onClick={() => {
                          setMenuOpen(false);
                          logout();
                          navigate('/');
                        }}
                      >
                        <Icon name="log-out" /> Keluar
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          ) : (
            <>
              <Link className="btn btn-ghost btn-sm hide-sm" to="/login">
                Masuk
              </Link>
              <Link className="btn btn-primary btn-sm" to="/daftar">
                Daftar
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
