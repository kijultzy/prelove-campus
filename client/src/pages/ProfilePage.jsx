import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { BuyerShell, GuardView, PasswordField, SellerShell } from '../components/Common.jsx';
import { Api } from '../lib/api.js';
import { ANGKATAN_YEARS, MEETING_POINTS, initials } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function ProfilePage() {
  const { user, setUser, switchRole, showToast } = useApp();
  const [form, setForm] = useState({
    name: '',
    nim: '',
    prodi: '',
    angkatan: '2024',
    wa: '',
    mp: MEETING_POINTS[0],
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwErr, setPwErr] = useState('');
  const [busyProfile, setBusyProfile] = useState(false);
  const [busyPw, setBusyPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || '',
      nim: user.nim || '',
      prodi: user.prodi || '',
      angkatan: String(user.angkatan || ANGKATAN_YEARS[2]),
      wa: user.wa || '',
      mp: user.mp || MEETING_POINTS[0],
    });
  }, [user]);

  const isSeller = user?.role === 'seller';
  const Shell = isSeller ? SellerShell : BuyerShell;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusyProfile(true);
    try {
      const { user: updated } = await Api.saveProfile(form);
      setUser(updated);
      showToast('Profil disimpan');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusyProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      setPwErr('Lengkapi kata sandi saat ini dan kata sandi baru.');
      return;
    }
    if (pwForm.newPassword.length < 8) {
      setPwErr('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwErr('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setPwErr('');
    setBusyPw(true);
    try {
      const res = await Api.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast(res.message || 'Kata sandi berhasil diperbarui', 'shield-check');
    } catch (ex) {
      setPwErr(ex.message);
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusyPw(false);
    }
  };

  return (
    <GuardView>
      <Shell active="profil">
        {user && (
          <>
            <div className="card">
              <div className="row wrap" style={{ gap: 16 }}>
                <span className={`avatar lg ${isSeller ? 'alt' : ''}`}>{initials(user.name)}</span>
                <div style={{ flex: 1 }}>
                  <h2>{user.name}</h2>
                  <div className="muted">{user.email}</div>
                  <div className="row wrap mt-1">
                    <span className="badge badge-green">
                      <Icon name="badge-check" /> Terverifikasi
                    </span>
                    <span className={`role-pill ${isSeller ? 'role-seller' : 'role-buyer'}`}>
                      Mode {isSeller ? 'Penjual' : 'Pembeli'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    switchRole(isSeller ? 'buyer' : 'seller').catch((ex) =>
                      showToast(ex.message, 'alert-circle')
                    )
                  }
                >
                  <Icon name="repeat" /> Beralih ke {isSeller ? 'Pembeli' : 'Penjual'}
                </button>
              </div>
            </div>

            <form className="card stack" onSubmit={handleSaveProfile}>
              <div className="card-title">
                <Icon name="user-cog" /> Data diri
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Nama lengkap</label>
                  <input
                    className="input"
                    name="name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Email kampus</label>
                  <input className="input" value={user.email} disabled />
                </div>
                <div className="field">
                  <label>NIM</label>
                  <input
                    className="input"
                    name="nim"
                    value={form.nim}
                    onChange={(e) => setForm({ ...form, nim: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Program studi</label>
                  <input
                    className="input"
                    name="prodi"
                    value={form.prodi}
                    onChange={(e) => setForm({ ...form, prodi: e.target.value })}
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
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>No. WhatsApp</label>
                  <div className="input-group">
                    <span>+62</span>
                    <input
                      name="wa"
                      value={form.wa}
                      onChange={(e) => setForm({ ...form, wa: e.target.value })}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Meeting point favorit</label>
                  <select
                    className="select"
                    name="mp"
                    value={form.mp}
                    onChange={(e) => setForm({ ...form, mp: e.target.value })}
                  >
                    {MEETING_POINTS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <button className="btn btn-primary" type="submit" disabled={busyProfile}>
                  {busyProfile ? 'Menyimpan…' : 'Simpan perubahan'}
                </button>
              </div>
            </form>

            <form className="card stack" onSubmit={handleChangePassword}>
              <div className="card-title">
                <Icon name="lock" /> Ubah Kata Sandi
              </div>
              <div className="form-grid">
                <PasswordField
                  name="currentPassword"
                  label="Kata sandi saat ini"
                  autoComplete="current-password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                />
                <PasswordField
                  name="newPassword"
                  label="Kata sandi baru"
                  placeholder="Minimal 8 karakter"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                />
              </div>
              <PasswordField
                name="confirmPassword"
                label="Konfirmasi kata sandi baru"
                placeholder="Ulangi kata sandi baru"
                autoComplete="new-password"
                minLength={8}
                required
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              />
              {pwErr && (
                <p className="hint" id="pwChangeErr" style={{ color: 'var(--danger)' }}>
                  {pwErr}
                </p>
              )}
              <div>
                <button className="btn btn-primary" type="submit" disabled={busyPw}>
                  <Icon name="key-round" /> {busyPw ? 'Memperbarui…' : 'Perbarui kata sandi'}
                </button>
              </div>
            </form>
          </>
        )}
      </Shell>
    </GuardView>
  );
}
