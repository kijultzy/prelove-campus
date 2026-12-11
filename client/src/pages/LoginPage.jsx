import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PasswordField } from '../components/Common.jsx';
import { ForgotPasswordModal } from '../components/Modals.jsx';
import { Aurora, BlurText } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { CAMPUS_DOMAIN, CAMPUS_EMAIL_RE } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export function AuthSide({ title, points }) {
  return (
    <div className="auth-side">
      <Aurora variant="dark" />
      <Link className="logo" to="/" style={{ color: '#fff' }}>
        <span className="logo-mark" style={{ background: '#fff', color: 'var(--primary)' }}>
          <Icon name="recycle" />
        </span>
        <span>
          Prelove<em style={{ color: '#BFE3CE' }}>Campus</em>
        </span>
      </Link>
      <h2>
        <BlurText text={title} immediate />
      </h2>
      <ul>
        {points.map(([ic, t, d]) => (
          <li key={t}>
            <span className="ic-circle">
              <Icon name={ic} />
            </span>
            <div>
              <strong style={{ color: '#fff' }}>{t}</strong>
              <div className="small">{d}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RoleSelect({ current, onChange }) {
  return (
    <div className="role-select">
      <button
        type="button"
        className={`role-opt ${current === 'buyer' ? 'active' : ''}`}
        onClick={() => onChange('buyer')}
      >
        <span className="ic-circle" style={{ color: 'var(--primary)' }}>
          <Icon name="shopping-bag" />
        </span>
        <strong>Pembeli</strong>
        <span className="small muted">Cari barang preloved murah</span>
      </button>
      <button
        type="button"
        className={`role-opt seller ${current === 'seller' ? 'active' : ''}`}
        onClick={() => onChange('seller')}
      >
        <span className="ic-circle" style={{ color: 'var(--accent)' }}>
          <Icon name="store" />
        </span>
        <strong>Penjual</strong>
        <span className="small muted">Jual barang menganggur</span>
      </button>
    </div>
  );
}

export default function LoginPage() {
  const { user, booted, loginWithToken, openModal, showToast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState(() => searchParams.get('role') || 'buyer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const qr = searchParams.get('role');
    if (qr) setRole(qr);
  }, [searchParams]);

  useEffect(() => {
    if (!booted || !user) return;
    navigate(user.isAdmin ? '/admin' : user.role === 'seller' ? '/seller' : '/', { replace: true });
  }, [booted, user, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !CAMPUS_EMAIL_RE.test(email.trim())) {
      setErr(`Gunakan email kampus resmi (…@student.${CAMPUS_DOMAIN}).`);
      return;
    }
    if (!password) {
      setErr('Kata sandi wajib diisi.');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const { token, user: logged } = await Api.login({ email: email.trim(), password, role });
      await loginWithToken(token, logged);
      showToast(
        logged.isAdmin
          ? 'Masuk sebagai Admin Moderasi'
          : `Masuk sebagai ${logged.role === 'seller' ? 'Penjual' : 'Pembeli'}`
      );
      navigate(logged.isAdmin ? '/admin' : logged.role === 'seller' ? '/seller' : '/');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (demoRole) => {
    setBusy(true);
    try {
      const { token, user: logged } = await Api.demo(demoRole);
      await loginWithToken(token, logged);
      showToast(
        demoRole === 'admin'
          ? 'Masuk sebagai Admin (Demo)'
          : `Masuk sebagai ${logged.role === 'seller' ? 'Penjual' : 'Pembeli'} (Demo)`
      );
      navigate(demoRole === 'admin' ? '/admin' : logged.role === 'seller' ? '/seller' : '/');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <AuthSide
        title="Selamat datang kembali!"
        points={[
          ['badge-check', 'Komunitas terverifikasi', 'Semua pengguna login dengan email kampus.'],
          ['sparkles', 'Dibantu AI Partner', 'Harga wajar untuk penjual & pembeli.'],
          ['handshake', 'COD di kampus', 'Cek barang dulu, baru bayar.'],
        ]}
      />
      <div className="auth-main">
        <form className="auth-box stack" onSubmit={handleLogin} noValidate>
          <div>
            <h1>Masuk</h1>
            <p className="muted mt-1">Pilih mau masuk sebagai apa. Anda bisa beralih mode kapan saja.</p>
          </div>
          <RoleSelect current={role} onChange={setRole} />
          <div className="field">
            <label htmlFor="email">Email kampus</label>
            <input
              className="input"
              id="email"
              name="email"
              type="email"
              placeholder={`nama@student.${CAMPUS_DOMAIN}`}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {err && (
              <span className="hint" id="emailErr" style={{ color: 'var(--danger)' }}>
                {err}
              </span>
            )}
          </div>
          <PasswordField
            name="password"
            id="pw"
            label="Kata sandi"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            extraLabel={
              <button
                type="button"
                className="link-btn small"
                style={{ color: 'var(--primary)', fontWeight: 600 }}
                onClick={() => openModal(<ForgotPasswordModal />)}
              >
                Lupa kata sandi?
              </button>
            }
          />
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy ? 'Memeriksa…' : `Masuk sebagai ${role === 'seller' ? 'Penjual' : 'Pembeli'}`}
          </button>
          <div className="divider">atau coba cepat (akun demo)</div>
          <div className="row">
            <button type="button" className="btn btn-block" disabled={busy} onClick={() => handleDemo('buyer')}>
              <Icon name="shopping-bag" /> Demo Pembeli
            </button>
            <button type="button" className="btn btn-block" disabled={busy} onClick={() => handleDemo('seller')}>
              <Icon name="store" /> Demo Penjual
            </button>
          </div>
          <div className="row">
            <button type="button" className="btn btn-sm btn-block" disabled={busy} onClick={() => handleDemo('admin')}>
              <Icon name="shield" /> Demo Admin Moderasi
            </button>
          </div>
          <p className="small muted" style={{ textAlign: 'center' }}>
            Belum punya akun?{' '}
            <Link to="/daftar" style={{ color: 'var(--primary)', fontWeight: 700 }}>
              Daftar sekarang
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
