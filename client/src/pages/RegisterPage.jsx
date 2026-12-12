import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PasswordField } from '../components/Common.jsx';
import { AuthSide, RoleSelect } from './LoginPage.jsx';
import { Api } from '../lib/api.js';
import { ANGKATAN_YEARS, CAMPUS_DOMAIN, CAMPUS_EMAIL_RE, OTP_STORAGE_KEY } from '../lib/config.js';
import { clearPendingOtp, useApp } from '../context/AppContext.jsx';

export default function RegisterPage() {
  const { user, booted, loginWithToken, showToast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [role, setRole] = useState(() => searchParams.get('role') || 'buyer');
  const [step, setStep] = useState(1);
  const [regData, setRegData] = useState(null);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    nim: '',
    angkatan: String(ANGKATAN_YEARS[0]),
    prodi: '',
    wa: '',
    password: '',
    agree: false,
  });
  const [err, setErr] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpErr, setOtpErr] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const otpRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    const qr = searchParams.get('role');
    if (qr) setRole(qr);
  }, [searchParams]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(OTP_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.regData?.email) {
          setRole(parsed.regRole || 'buyer');
          setRegData(parsed.regData);
          setDevOtpHint(parsed.devOtpHint || '');
          setStep(2);
        }
      }
    } catch { /* abaikan */ }
  }, []);

  useEffect(() => {
    if (!booted || !user) return;
    navigate(user.isAdmin ? '/admin' : user.role === 'seller' ? '/seller' : '/', { replace: true });
  }, [booted, user, navigate]);

  const savePending = (nextRole, nextData, nextHint) => {
    try {
      sessionStorage.setItem(
        OTP_STORAGE_KEY,
        JSON.stringify({ regRole: nextRole, regData: nextData, devOtpHint: nextHint })
      );
    } catch { /* abaikan */ }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.nim || !form.password) {
      setErr('Lengkapi nama, email, NIM, dan kata sandi.');
      return;
    }
    if (!CAMPUS_EMAIL_RE.test(form.email.trim())) {
      setErr(`Email harus berakhiran resmi @${CAMPUS_DOMAIN}.`);
      return;
    }
    if (form.password.length < 8) {
      setErr('Kata sandi minimal 8 karakter.');
      return;
    }
    if (!form.agree) {
      setErr('Centang persetujuan syarat & ketentuan.');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const res = await Api.register({ ...form, role });
      const saved = { ...form, email: res.email };
      setRegData(saved);
      setDevOtpHint(res.devOtp || '');
      setStep(2);
      setCooldown(30);
      setOtpDigits(['', '', '', '', '', '']);
      savePending(role, saved, res.devOtp || '');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (idx, val) => {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && otpRefs.current[idx + 1]) {
      otpRefs.current[idx + 1].focus();
    }
  };

  const handleOtpKeyDown = (e, idx) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && otpRefs.current[idx - 1]) {
      otpRefs.current[idx - 1].focus();
    } else if (e.key === 'ArrowLeft' && otpRefs.current[idx - 1]) {
      e.preventDefault();
      otpRefs.current[idx - 1].focus();
    } else if (e.key === 'ArrowRight' && otpRefs.current[idx + 1]) {
      e.preventDefault();
      otpRefs.current[idx + 1].focus();
    }
  };

  const handleOtpPaste = (e) => {
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    digits.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setOtpDigits(next);
    const focusIdx = Math.min(digits.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length < 6) {
      setOtpErr('Masukkan 6 digit kode OTP.');
      showToast('Masukkan 6 digit kode', 'alert-circle');
      return;
    }
    setOtpErr('');
    setBusy(true);
    try {
      const { token, user: verified } = await Api.verifyOtp({ email: regData.email, code });
      clearPendingOtp();
      await loginWithToken(token, verified);
      showToast('Akun terverifikasi! +25 poin bonus pendaftaran', 'party-popper');
      navigate(verified.role === 'seller' ? '/seller' : '/');
    } catch (ex) {
      setOtpErr(ex.message);
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    try {
      const res = await Api.resendOtp({ email: regData?.email, purpose: 'register' });
      const hint = res.devOtp || '';
      setDevOtpHint(hint);
      setCooldown(30);
      savePending(role, regData, hint);
      showToast('Kode OTP baru telah dikirim', 'mail');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  const handleBack = () => {
    setStep(1);
    setRegData(null);
    setDevOtpHint('');
    clearPendingOtp();
  };

  const side = (
    <AuthSide
      title="Gabung komunitas jual-beli mahasiswa"
      points={[
        ['mail-check', 'Daftar pakai email kampus', 'Verifikasi resmi lewat kode OTP 6 digit.'],
        ['shield-check', 'Aman & transparan', 'Rating, ulasan, dan fitur lapor penipuan.'],
        ['gift', 'Dapat poin loyalitas', 'Tukar poin jadi voucher diskon COD.'],
      ]}
    />
  );

  if (step === 2) {
    return (
      <div className="auth-wrap">
        {side}
        <div className="auth-main">
          <form className="auth-box stack" onSubmit={handleVerifyOtp}>
            <span
              className="ic-circle"
              style={{ width: 56, height: 56, background: 'var(--primary-50)', color: 'var(--primary)' }}
            >
              <Icon name="mail-check" />
            </span>
            <div>
              <h1>Verifikasi email kampus</h1>
              <p className="muted mt-1">
                Kami mengirim 6 digit kode ke <strong>{regData?.email}</strong>. Anda juga dapat langsung tempel (paste) 6 digit kode.
              </p>
            </div>
            <div className="otp">
              {otpDigits.map((val, i) => (
                <input
                  key={i}
                  ref={(el) => { otpRefs.current[i] = el; }}
                  maxLength={1}
                  inputMode="numeric"
                  aria-label={`Digit OTP ${i + 1}`}
                  value={val}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(e, i)}
                  onPaste={handleOtpPaste}
                />
              ))}
            </div>
            {devOtpHint ? (
              <div className="notice notice-green small">
                <Icon name="terminal" />
                <span>
                  Mode demo (tanpa email mailer): kode OTP Anda adalah <strong id="devOtpCode">{devOtpHint}</strong>
                </span>
              </div>
            ) : (
              <div className="notice notice-green small">
                <Icon name="mail-check" />
                <span>
                  Kode OTP 6 digit sudah dikirim ke email kampus Anda. Periksa <strong>Kotak Masuk</strong> atau folder <strong>Spam/Promosi</strong>.
                </span>
              </div>
            )}
            {otpErr && (
              <p className="hint" id="otpErr" style={{ color: 'var(--danger)' }}>
                {otpErr}
              </p>
            )}
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
              {busy ? 'Memverifikasi…' : 'Verifikasi & Buat Akun'}
            </button>
            <div className="row between small">
              <button type="button" className="link-btn muted" onClick={handleBack}>
                <Icon name="arrow-left" /> Ubah data
              </button>
              <button
                type="button"
                className="link-btn"
                style={{ color: cooldown > 0 ? 'var(--muted)' : 'var(--primary)', fontWeight: 600 }}
                disabled={busy || cooldown > 0}
                onClick={handleResend}
              >
                {cooldown > 0 ? `Kirim ulang (${cooldown} dtk)` : 'Kirim ulang kode'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      {side}
      <div className="auth-main">
        <form className="auth-box stack" onSubmit={handleRegister} noValidate>
          <div>
            <h1>Buat akun</h1>
            <p className="muted mt-1">Saya ingin bergabung sebagai:</p>
          </div>
          <RoleSelect current={role} onChange={setRole} />
          <div className="field">
            <label>Nama lengkap</label>
            <input
              className="input"
              name="name"
              placeholder="Nama sesuai KTM"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Email kampus</label>
            <input
              className="input"
              name="email"
              type="email"
              placeholder={`nama@student.${CAMPUS_DOMAIN}`}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <span className="hint">
              Hanya email resmi berakhiran @{CAMPUS_DOMAIN} / @student.{CAMPUS_DOMAIN}.
            </span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>NIM</label>
              <input
                className="input"
                name="nim"
                inputMode="numeric"
                placeholder="1040xxxxxxxx"
                value={form.nim}
                onChange={(e) => setForm({ ...form, nim: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Angkatan</label>
              <select
                className="select"
                name="angkatan"
                value={form.angkatan}
                onChange={(e) => setForm({ ...form, angkatan: e.target.value })}
              >
                {ANGKATAN_YEARS.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Program studi</label>
            <input
              className="input"
              name="prodi"
              placeholder="cth. Teknik Industri"
              value={form.prodi}
              onChange={(e) => setForm({ ...form, prodi: e.target.value })}
            />
          </div>
          <div className="field">
            <label>No. WhatsApp</label>
            <div className="input-group">
              <span>+62</span>
              <input
                name="wa"
                inputMode="tel"
                placeholder="81234567890"
                value={form.wa}
                onChange={(e) => setForm({ ...form, wa: e.target.value })}
              />
            </div>
            <span className="hint">Dipakai untuk koordinasi COD setelah pengajuan dibuat.</span>
          </div>
          <PasswordField
            name="password"
            label="Kata sandi"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <label className="checkbox">
            <input
              type="checkbox"
              name="agree"
              checked={form.agree}
              onChange={(e) => setForm({ ...form, agree: e.target.checked })}
            />
            <span>Saya setuju dengan Syarat &amp; Ketentuan serta berkomitmen jujur soal kondisi barang.</span>
          </label>
          {err && (
            <p className="hint" id="regErr" style={{ color: 'var(--danger)' }}>
              {err}
            </p>
          )}
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy ? 'Mengirim OTP…' : 'Lanjut verifikasi email'}
          </button>
          <p className="small muted" style={{ textAlign: 'center' }}>
            Sudah punya akun?{' '}
            <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 700 }}>
              Masuk
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
