import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { PasswordField, ProductVisual } from './Common.jsx';
import { Api } from '../lib/api.js';
import { CAMPUS_DOMAIN, MEETING_POINTS, catOf, listingFee, rp, waLink } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

function ModalHead({ title, iconName = null, onClose }) {
  return (
    <div className="modal-head">
      <h3 className={iconName ? 'row' : ''}>
        {iconName && <Icon name={iconName} />}
        {title}
      </h3>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
        <Icon name="x" />
      </button>
    </div>
  );
}

export function NotificationsModal({ notifications, onClose }) {
  return (
    <>
      <ModalHead title="Notifikasi" onClose={onClose} />
      <div className="stack" style={{ gap: 8 }}>
        {notifications.length ? (
          notifications.map((n, i) => {
            const inner = (
              <>
                <span className="ic-circle" style={{ background: 'var(--surface-2)' }}>
                  <Icon name={n.icon || 'bell'} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>{n.message}</div>
                  <div className="small muted">{n.timeLabel}</div>
                </div>
                {n.link && <Icon name="chevron-right" />}
              </>
            );
            const routePath = n.link ? n.link.replace(/^#/, '') : '';
            return routePath ? (
              <Link
                key={n.id || i}
                className={`notif-item ${n.read ? '' : 'unread'}`}
                to={routePath}
                onClick={onClose}
              >
                {inner}
              </Link>
            ) : (
              <div key={n.id || i} className={`notif-item ${n.read ? '' : 'unread'}`}>
                {inner}
              </div>
            );
          })
        ) : (
          <p className="muted">Belum ada notifikasi.</p>
        )}
      </div>
    </>
  );
}

export function ForgotPasswordModal() {
  const { closeModal, showToast } = useApp();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await Api.forgotPassword(email.trim());
      setDevOtp(res.devOtp || '');
      setStep(2);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await Api.resetPassword({ email: email.trim(), code, newPassword });
      closeModal();
      showToast(res.message);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  if (step === 2) {
    return (
      <>
        <ModalHead title="Buat kata sandi baru" onClose={closeModal} />
        <form className="stack" onSubmit={handleReset}>
          <p className="muted small">
            Masukkan 6 digit kode OTP yang dikirim ke <strong>{email.trim()}</strong> dan kata sandi baru Anda.
          </p>
          {devOtp && (
            <div className="notice notice-green small">
              <Icon name="terminal" />
              <span>
                Mode lokal: OTP reset adalah <strong>{devOtp}</strong>
              </span>
            </div>
          )}
          <div className="field">
            <label>Kode OTP (6 digit)</label>
            <input
              className="input"
              name="code"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <PasswordField
            name="newPassword"
            label="Kata sandi baru"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            minLength={8}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {err && (
            <p className="hint" style={{ color: 'var(--danger)' }}>
              {err}
            </p>
          )}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan kata sandi baru'}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <ModalHead title="Reset kata sandi" onClose={closeModal} />
      <form className="stack" onSubmit={handleRequestOtp}>
        <p className="muted">Masukkan email kampus Anda untuk menerima kode OTP reset kata sandi.</p>
        <input
          className="input"
          name="email"
          type="email"
          required
          placeholder={`nama@student.${CAMPUS_DOMAIN}`}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {err && (
          <p className="hint" style={{ color: 'var(--danger)' }}>
            {err}
          </p>
        )}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Mengirim OTP…' : 'Kirim kode OTP'}
        </button>
      </form>
    </>
  );
}

export function ChatSellerModal({ title, price, sellerName, sellerWa }) {
  const { closeModal } = useApp();
  const msg = `Halo kak ${sellerName}, saya lihat ${title} (${rp(price)}) di Prelove Campus. Masih tersedia?`;
  const url = waLink(sellerWa, msg);
  return (
    <>
      <ModalHead title="Hubungi penjual" iconName="message-circle" onClose={closeModal} />
      <div className="stack">
        <p className="muted">
          Anda akan diarahkan ke WhatsApp <strong>{sellerName}</strong> dengan pesan otomatis:
        </p>
        <div style={{ background: '#E7F7EE', padding: 12, borderRadius: 12, fontSize: 14 }}>{msg}</div>
        {url ? (
          <a
            className="btn btn-primary"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeModal}
          >
            <Icon name="external-link" /> Buka WhatsApp (+62{sellerWa})
          </a>
        ) : (
          <p className="small muted">
            Penjual belum mencantumkan nomor WhatsApp di profilnya. Gunakan catatan COD untuk berkoordinasi.
          </p>
        )}
      </div>
    </>
  );
}

const REPORT_REASONS = [
  'Indikasi penipuan',
  'Foto bukan foto asli',
  'Barang sudah terjual tapi masih tayang',
  'Harga tidak masuk akal',
  'Barang terlarang',
  'Lainnya',
];

export function ReportProductModal({ productId }) {
  const { closeModal, showToast } = useApp();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.reportProduct(productId, { reason, detail });
      closeModal();
      showToast('Laporan diterima. Admin meninjau maks. 1×24 jam', 'shield-check');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Laporkan iklan" iconName="flag" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="filter-opt">
            <input
              type="radio"
              name="reason"
              value={r}
              checked={reason === r}
              onChange={() => setReason(r)}
            />{' '}
            {r}
          </label>
        ))}
        <textarea
          className="textarea"
          name="detail"
          placeholder="Detail tambahan (opsional)"
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim laporan'}
        </button>
      </form>
    </>
  );
}

export function SwitchToBuyerCodModal({ product, onSuccessNavigate }) {
  const { closeModal, openModal, switchRole, showToast } = useApp();
  const [busy, setBusy] = useState(false);

  const handleSwitch = async () => {
    setBusy(true);
    try {
      await switchRole('buyer');
      openModal(<RequestCodModal product={product} onSuccess={onSuccessNavigate} />);
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Beralih ke mode Pembeli?" onClose={closeModal} />
      <div className="stack">
        <p className="muted">
          Anda saat ini berada di mode Penjual. Beralih ke mode Pembeli dalam satu klik untuk melanjutkan pengajuan COD.
        </p>
        <div className="row">
          <button type="button" className="btn btn-block" onClick={closeModal}>
            Batal
          </button>
          <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={handleSwitch}>
            <Icon name="repeat" /> {busy ? 'Beralih mode…' : 'Beralih & Ajukan COD'}
          </button>
        </div>
      </div>
    </>
  );
}

export function RequestCodModal({ product: p, onSuccess }) {
  const { closeModal, showToast } = useApp();
  const [vouchers, setVouchers] = useState([]);
  const [mp, setMp] = useState(p.mp || MEETING_POINTS[0]);
  const [dates] = useState(() => {
    const today = new Date();
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() + i + 1);
      return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    });
  });
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  });
  const [hour, setHour] = useState('08.00');
  const [voucherCode, setVoucherCode] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Api.getPoints()
      .then((res) => setVouchers((res.vouchers || []).filter((v) => v.status === 'Aktif')))
      .catch(() => setVouchers([]));
  }, []);

  const selectedV = vouchers.find((v) => v.code === voucherCode);
  const disc = selectedV ? Math.min(p.price, selectedV.value) : 0;
  const cashDue = Math.max(0, p.price - disc);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.createOrder({
        productId: p.id,
        mp,
        date,
        hour,
        note,
        voucherCode: voucherCode || undefined,
      });
      closeModal();
      showToast('Permintaan COD terkirim ke penjual');
      onSuccess?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Ajukan COD" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <div className="row" style={{ background: 'var(--surface-2)', padding: 10, borderRadius: 12 }}>
          <span className="mini-thumb" style={{ background: catOf(p.cat).color }}>
            <ProductVisual product={p} />
          </span>
          <div>
            <strong>{p.title}</strong>
            <div className="small">{rp(p.price)}</div>
          </div>
        </div>
        <div className="field">
          <label>Meeting point</label>
          <select className="select" value={mp} onChange={(e) => setMp(e.target.value)}>
            {MEETING_POINTS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <span className="hint">Penjual menyarankan: {p.mp}</span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label>Tanggal</label>
            <select className="select" value={date} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Jam</label>
            <select className="select" value={hour} onChange={(e) => setHour(e.target.value)}>
              {['08.00', '10.00', '12.00', '13.00', '15.00', '16.30', '19.00'].map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </div>
        </div>
        {vouchers.length > 0 && (
          <div className="field">
            <label>Pakai voucher diskon (opsional)</label>
            <select className="select" value={voucherCode} onChange={(e) => setVoucherCode(e.target.value)}>
              <option value="">— Tanpa voucher —</option>
              {vouchers.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.code} · Diskon {rp(v.value)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="fee-box">
          <div className="row">
            <span className="muted">Harga disepakati</span>
            <strong>{rp(p.price)}</strong>
          </div>
          {disc > 0 && (
            <div className="row">
              <span className="muted">Diskon voucher ({selectedV.code})</span>
              <strong style={{ color: 'var(--primary)' }}>-{rp(disc)}</strong>
            </div>
          )}
          <div className="row" style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 8 }}>
            <span>Total bayar tunai saat COD</span>
            <strong style={{ color: 'var(--primary)' }}>{rp(cashDue)}</strong>
          </div>
        </div>
        <div className="field">
          <label>Catatan untuk penjual</label>
          <textarea
            className="textarea"
            placeholder="cth. Boleh dites dulu? Saya bawa uang pas."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <div className="notice notice-green">
          <Icon name="shield-check" /> Pembayaran dilakukan langsung saat bertemu, setelah barang dicek.
        </div>
        <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim permintaan'}
        </button>
      </form>
    </>
  );
}

export function RescheduleModal({ order, onDone }) {
  const { closeModal, showToast } = useApp();
  const [dates] = useState(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() + i + 1);
      return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    });
  });
  const [mp, setMp] = useState(order?.mp || MEETING_POINTS[0]);
  const [date, setDate] = useState(dates[0]);
  const [hour, setHour] = useState('13.00');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.rescheduleOrder(order.id, { mp, date, hour, note });
      closeModal();
      showToast('Usulan jadwal COD baru dikirim', 'send');
      onDone?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Usulkan waktu lain" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <div className="field">
          <label>Meeting point</label>
          <select className="select" value={mp} onChange={(e) => setMp(e.target.value)}>
            {MEETING_POINTS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="form-grid">
          <div className="field">
            <label>Tanggal</label>
            <select className="select" value={date} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Jam</label>
            <select className="select" value={hour} onChange={(e) => setHour(e.target.value)}>
              {['08.00', '10.00', '12.00', '13.00', '15.00', '16.30', '19.00'].map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Catatan (opsional)</label>
          <input
            className="input"
            placeholder="cth. Saya ada kelas sampai 12.30"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim usulan'}
        </button>
      </form>
    </>
  );
}

export function CancelOrderModal({ orderId, asSeller = false, onDone }) {
  const { closeModal, showToast } = useApp();
  const reasons = asSeller
    ? ['Pembeli tidak hadir di meeting point', 'Jadwal tidak cocok lagi', 'Kendala mendadak', 'Lainnya']
    : ['Sudah dapat barang lain', 'Jadwal berubah', 'Salah pilih barang', 'Lainnya'];
  const [reason, setReason] = useState(reasons[0]);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.updateOrderStatus(orderId, 'Dibatalkan', { cancelReason: reason });
      closeModal();
      showToast('Pesanan dibatalkan', 'x-circle');
      onDone?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Batalkan jadwal COD?" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <p className="muted small">
          {asSeller
            ? 'Barang akan kembali tersedia di katalog dan voucher pembeli (jika ada) akan dikembalikan.'
            : 'Penjual akan diberi tahu.'}
        </p>
        <div className="field">
          <label>Alasan pembatalan</label>
          <select className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
            {reasons.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="row">
          <button type="button" className="btn btn-block" onClick={closeModal}>
            Tutup
          </button>
          <button
            className="btn btn-primary btn-block"
            style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
            type="submit"
            disabled={busy}
          >
            {busy ? 'Membatalkan…' : 'Ya, batalkan'}
          </button>
        </div>
      </form>
    </>
  );
}

export function SellerHandoverPinModal({ orderId, onDone }) {
  const { closeModal, showToast } = useApp();
  const [handoverCode, setHandoverCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await Api.updateOrderStatus(orderId, 'Selesai', { handoverCode: handoverCode.trim() });
      closeModal();
      showToast('Transaksi COD selesai 🎉', 'check-circle-2');
      onDone?.();
    } catch (ex) {
      setErr(ex.message);
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Konfirmasi Serah Terima COD" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <p className="muted small">
          Minta <strong>4 digit kode serah terima</strong> dari halaman Pesanan pembeli setelah barang diserahkan dan dibayar.
        </p>
        <div className="field">
          <label>Kode serah terima (4 digit)</label>
          <input
            className="input"
            name="handoverCode"
            inputMode="numeric"
            maxLength={4}
            pattern="\d{4}"
            required
            placeholder="cth. 4821"
            style={{ fontSize: 20, fontWeight: 700, letterSpacing: '.2em', textAlign: 'center' }}
            value={handoverCode}
            onChange={(e) => setHandoverCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        {err && (
          <p className="hint" style={{ color: 'var(--danger)' }}>
            {err}
          </p>
        )}
        <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>
          <Icon name="package-check" /> {busy ? 'Memeriksa PIN…' : 'Selesaikan Transaksi'}
        </button>
      </form>
    </>
  );
}

export function ReviewOrderModal({ orderId, onDone }) {
  const { closeModal, setUser, showToast } = useApp();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await Api.reviewOrder(orderId, { rating, text: text.trim() });
      setUser((u) => (u ? { ...u, points: res.points } : u));
      closeModal();
      showToast('Terima kasih! Ulasan terkirim · +5 poin', 'star');
      onDone?.();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title="Beri ulasan" onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <div className="row" style={{ gap: 6 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className="btn btn-ghost"
              style={{ padding: 4 }}
              onClick={() => setRating(n)}
            >
              <Icon
                name="star"
                style={{
                  width: 28,
                  height: 28,
                  color: n <= rating ? 'var(--star)' : 'var(--border)',
                  fill: n <= rating ? 'var(--star)' : 'none',
                }}
              />
            </button>
          ))}
        </div>
        <textarea
          className="textarea"
          required
          minLength={3}
          placeholder="Bagaimana kondisi barang dan pengalaman COD-nya?"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {err && (
          <p className="hint" style={{ color: 'var(--danger)' }}>
            {err}
          </p>
        )}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim ulasan (+5 poin)'}
        </button>
      </form>
    </>
  );
}

export function VoucherSuccessModal({ voucher, value }) {
  const { closeModal } = useApp();
  return (
    <>
      <ModalHead title="Voucher berhasil ditukar 🎉" onClose={closeModal} />
      <div className="stack" style={{ textAlign: 'center' }}>
        <p className="muted">
          Pilih kode ini saat mengajukan COD. Diskon {rp(value)} ditanggung Prelove Campus.
        </p>
        <div
          style={{
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: '.12em',
            border: '2px dashed var(--primary)',
            borderRadius: 12,
            padding: 14,
            color: 'var(--primary)',
          }}
        >
          {voucher.code}
        </div>
        <button type="button" className="btn btn-primary" onClick={closeModal}>
          Oke
        </button>
      </div>
    </>
  );
}

const PAY_METHODS = ['QRIS', 'GoPay', 'OVO', 'DANA', 'Transfer Virtual Account'];

export function PaymentListingModal({ title, itemTitle, price, fee, rate, btnText, onConfirm }) {
  const { closeModal } = useApp();
  const [method, setMethod] = useState('QRIS');
  const [busy, setBusy] = useState(false);

  const effectiveRate = rate ?? listingFee(price).rate;

  const renderInstruction = () => {
    if (method === 'QRIS') {
      return (
        <div className="notice notice-green small">
          <Icon name="qr-code" />
          <div>
            <strong>Scan QRIS Prelove Campus</strong>
            <div className="small">
              Merchant: Prelove Campus Official · Nominal tepat: <strong>{rp(fee)}</strong>
            </div>
          </div>
        </div>
      );
    }
    if (method === 'Transfer Virtual Account') {
      return (
        <div className="notice notice-green small">
          <Icon name="landmark" />
          <div>
            <strong>Virtual Account Bank Kampus</strong>
            <div className="small">
              No. VA: <code>8808 1040 0026 7711</code> · Nominal: <strong>{rp(fee)}</strong>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="notice notice-green small">
        <Icon name="smartphone" />
        <div>
          <strong>Pembayaran {method}</strong>
          <div className="small">
            Tujuan: <code>0811-0000-7711</code> (Prelove Campus) · Nominal: <strong>{rp(fee)}</strong>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <ModalHead title={title} onClose={closeModal} />
      <div className="stack">
        <div className="fee-box">
          <div className="row">
            <span className="muted">{itemTitle}</span>
            <strong>{rp(price)}</strong>
          </div>
          <div className="row">
            <span className="muted">Biaya listing ({Math.round(effectiveRate * 100)}%)</span>
            <strong>{rp(fee)}</strong>
          </div>
        </div>
        <div className="field">
          <label>Metode pembayaran</label>
          {PAY_METHODS.map((m) => (
            <label
              key={m}
              className="filter-opt"
              style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}
            >
              <input
                type="radio"
                name="pay"
                value={m}
                checked={method === m}
                onChange={() => setMethod(m)}
              />{' '}
              {m}
            </label>
          ))}
        </div>
        <div>{renderInstruction()}</div>
        <button
          type="button"
          className="btn btn-accent btn-lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm(method);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Memproses pembayaran…' : btnText}
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>
          Pembayaran dicatat ke riwayat transaksi listing Anda dengan kode referensi resmi.
        </p>
      </div>
    </>
  );
}

export function DeleteListingModal({ productId, onDeleted }) {
  const { closeModal, showToast } = useApp();
  const [busy, setBusy] = useState(false);

  return (
    <>
      <ModalHead title="Hapus listing?" onClose={closeModal} />
      <div className="stack">
        <p className="muted">
          Listing akan dihapus permanen dari katalog. Biaya listing yang sudah dibayar tidak dapat dikembalikan.
        </p>
        <div className="row">
          <button type="button" className="btn btn-block" onClick={closeModal}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await Api.deleteProduct(productId);
                closeModal();
                showToast('Listing dihapus', 'trash-2');
                onDeleted?.();
              } catch (ex) {
                showToast(ex.message, 'alert-circle');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Menghapus…' : 'Hapus'}
          </button>
        </div>
      </div>
    </>
  );
}

export function AdminReportModal({ reportId, action, onDone }) {
  const { closeModal, showToast } = useApp();
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);
  const label = action === 'takedown' ? 'Turunkan Iklan' : 'Tolak Laporan';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.resolveAdminReport(reportId, { action, adminNote });
      closeModal();
      showToast(action === 'takedown' ? 'Iklan diturunkan' : 'Laporan ditolak', 'shield-check');
      onDone?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title={label} onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <p className="small muted">
          {action === 'takedown'
            ? 'Iklan akan disembunyikan dari katalog dan pesanan COD yang belum selesai akan dibatalkan.'
            : 'Laporan akan ditandai aman dan ditutup.'}
        </p>
        <div className="field">
          <label>Catatan admin (opsional)</label>
          <textarea
            className="textarea"
            placeholder="Alasan keputusan moderasi…"
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Memproses…' : label}
        </button>
      </form>
    </>
  );
}

export function AdminTicketReplyModal({ ticketId, ticketNo, onDone }) {
  const { closeModal, showToast } = useApp();
  const [status, setStatus] = useState('Selesai');
  const [adminReply, setAdminReply] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Api.replyAdminTicket(ticketId, { status, adminReply });
      closeModal();
      showToast('Tanggapan tiket tersimpan', 'check-circle-2');
      onDone?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalHead title={`Tanggapi Tiket #${ticketNo}`} onClose={closeModal} />
      <form className="stack" onSubmit={handleSubmit}>
        <div className="field">
          <label>Status tiket</label>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="Selesai">Selesai</option>
            <option value="Diproses">Diproses</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
        <div className="field">
          <label>Tanggapan untuk mahasiswa</label>
          <textarea
            className="textarea"
            required
            minLength={5}
            placeholder="Tulis penjelasan atau solusi untuk pelapor…"
            value={adminReply}
            onChange={(e) => setAdminReply(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim tanggapan'}
        </button>
      </form>
    </>
  );
}
