import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { BuyerShell, GuardView, PageLoader, SellerShell, StatusBadge } from '../components/Common.jsx';
import { Api } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

const TICKET_TYPES = ['Transaksi', 'Penipuan', 'Barang tidak sesuai', 'Akun', 'Lainnya'];

export default function ComplaintPage() {
  const { user, showToast } = useApp();
  const [data, setData] = useState(null);
  const [type, setType] = useState(TICKET_TYPES[0]);
  const [ref, setRef] = useState('');
  const [desc, setDesc] = useState('');
  const [fileName, setFileName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const isSeller = user?.role === 'seller';
  const Shell = isSeller ? SellerShell : BuyerShell;

  const loadData = useCallback(() => {
    if (!user) return;
    Promise.all([
      Api.getTickets(),
      (isSeller ? Api.getSellerOrders() : Api.getBuyerOrders()).catch(() => ({ orders: [] })),
    ])
      .then(([tRes, oRes]) => setData({ tickets: tRes.tickets || [], orders: oRes.orders || [] }))
      .catch(() => setData({ tickets: [], orders: [] }));
  }, [user, isSeller]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (desc.trim().length < 10) {
      setErr('Ceritakan kronologi minimal 10 karakter.');
      return;
    }
    setErr('');
    setBusy(true);
    const fd = new FormData();
    fd.append('type', type);
    fd.append('ref', ref);
    fd.append('desc', desc.trim());
    if (fileRef.current?.files?.[0]) {
      fd.append('proof', fileRef.current.files[0]);
    }
    try {
      const { ticket } = await Api.createTicket(fd);
      setDesc('');
      setRef('');
      setFileName('');
      if (fileRef.current) fileRef.current.value = '';
      showToast(`Tiket #${ticket.ticketNo} dibuat. Admin merespons maks. 1×24 jam`, 'ticket');
      loadData();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <GuardView>
      <Shell active="pengaduan">
        {!data ? (
          <PageLoader />
        ) : (
          <>
            <div>
              <h2>Pusat Pengaduan</h2>
              <p className="muted">
                Laporkan kendala transaksi, dugaan penipuan, atau masalah akun. Tim admin menanggapi{' '}
                <strong>maksimal 1×24 jam</strong>.
              </p>
            </div>

            <form className="card stack" onSubmit={handleSubmit}>
              <div className="field">
                <label>Jenis pengaduan</label>
                <div className="chips" id="ticketType">
                  {TICKET_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`chip ${type === t ? 'active' : ''}`}
                      onClick={() => setType(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>Terkait barang / pesanan (opsional)</label>
                <select className="select" value={ref} onChange={(e) => setRef(e.target.value)}>
                  <option value="">— Pilih —</option>
                  {data.orders.map((o) => (
                    <option key={o.id} value={o.productTitle}>
                      {o.productTitle} ({o.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Kronologi</label>
                <textarea
                  className="textarea"
                  placeholder="Ceritakan apa yang terjadi, kapan, dan dengan siapa…"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Bukti (tangkapan layar / foto)</label>
                <label className="upload-box">
                  <Icon name="upload-cloud" />
                  <span>{fileName || 'Klik untuk unggah bukti'}</span>
                  <span className="small">PNG/JPG, maks. 5 MB</span>
                  <input
                    ref={fileRef}
                    type="file"
                    hidden
                    accept="image/*"
                    onChange={(e) => setFileName(e.target.files?.[0]?.name || '')}
                  />
                </label>
              </div>
              {err && (
                <p className="hint" style={{ color: 'var(--danger)' }}>
                  {err}
                </p>
              )}
              <div>
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  <Icon name="send" /> {busy ? 'Mengirim…' : 'Kirim pengaduan'}
                </button>
              </div>
            </form>

            {data.tickets.length > 0 && (
              <div className="card">
                <div className="card-title">
                  <Icon name="ticket" /> Tiket saya
                </div>
                {data.tickets.map((t) => (
                  <div key={t.id} className="review">
                    <div className="row between">
                      <strong>
                        #{t.ticketNo} · {t.type}
                      </strong>
                      <StatusBadge status={t.status} />
                    </div>
                    {t.refTitle && <div className="small muted">Terkait: {t.refTitle}</div>}
                    <p className="small muted mt-1">{t.desc}</p>
                    {t.proofUrl && (
                      <div className="mt-1">
                        <a
                          href={t.proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="small"
                          style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                        >
                          Lihat lampiran bukti
                        </a>
                      </div>
                    )}
                    {t.adminReply && (
                      <div className="notice notice-green small mt-2">
                        <Icon name="shield-check" />
                        <div>
                          <strong>Tanggapan Admin:</strong> {t.adminReply}
                        </div>
                      </div>
                    )}
                    <p className="small muted mt-1">Dikirim {t.date}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Shell>
    </GuardView>
  );
}
