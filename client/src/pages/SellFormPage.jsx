import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EmptyState, GuardView, PageLoader, SellerShell } from '../components/Common.jsx';
import { PaymentListingModal } from '../components/Modals.jsx';
import { StarBorder } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { CATEGORIES, CONDITIONS, MEETING_POINTS, listingFee, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function SellFormPage() {
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);
  const navigate = useNavigate();
  const { user, setUser, openModal, closeModal, showToast } = useApp();

  const [loading, setLoading] = useState(isEdit);
  const [accessDenied, setAccessDenied] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const [existingPhotos, setExistingPhotos] = useState([]);
  const [photoFiles, setPhotoFiles] = useState([]); // { file, previewUrl }
  const photoFilesRef = useRef([]);
  photoFilesRef.current = photoFiles;

  const [form, setForm] = useState({
    title: '',
    cat: '',
    size: '',
    cond: '',
    newPrice: '',
    months: '',
    defects: '',
    reason: '',
    mp: '',
    wa: '',
    price: '',
    honest: false,
  });

  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      photoFilesRef.current.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
    };
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'seller') return;

    photoFilesRef.current.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
    setPhotoFiles([]);
    setErr('');
    setAccessDenied(false);
    setNotFound(false);

    if (!isEdit) {
      setLoading(false);
      setExistingPhotos([]);
      setAiResult(null);
      setForm({
        title: '',
        cat: '',
        size: '',
        cond: '',
        newPrice: '',
        months: '',
        defects: '',
        reason: '',
        mp: user.mp || '',
        wa: user.wa || '',
        price: '',
        honest: false,
      });
      return;
    }

    let active = true;
    setLoading(true);
    Api.getProduct(editId, { track: false })
      .then((res) => {
        if (!active) return;
        const p = res.product;
        if (p.seller !== user.id) {
          setAccessDenied(true);
          setLoading(false);
          return;
        }
        setExistingPhotos([...(p.photos || [])]);
        setAiResult({
          min: p.aiMin,
          max: p.aiMax,
          mid: Math.round((p.aiMin + p.aiMax) / 2),
          cond: p.cond,
          samples: 1,
        });
        setForm({
          title: p.title || '',
          cat: p.cat || '',
          size: p.size && p.size !== '-' ? p.size : '',
          cond: p.cond || '',
          newPrice: p.newPrice ? String(p.newPrice) : '',
          months: p.months ? String(p.months) : '',
          defects: p.defects || '',
          reason: p.reason && p.reason !== '-' ? p.reason : '',
          mp: p.mp || '',
          wa: user.wa || '',
          price: p.price ? String(p.price) : '',
          honest: true,
        });
        setLoading(false);
      })
      .catch((ex) => {
        if (!active) return;
        if (ex.status === 404) setNotFound(true);
        else setErr(ex.message || 'Gagal memuat barang.');
        setLoading(false);
      });

    return () => { active = false; };
  }, [editId, isEdit, user]);

  const toNum = (v) => Number(String(v || '').replace(/\D/g, '')) || 0;
  const numericPrice = toNum(form.price);
  const numericNewPrice = toNum(form.newPrice);
  const numericMonths = toNum(form.months);
  const { rate, fee } = listingFee(numericPrice);

  const handleAddPhotos = (e) => {
    const totalNow = existingPhotos.length + photoFiles.length;
    const files = [...(e.target.files || [])].slice(0, Math.max(0, 4 - totalNow));
    e.target.value = '';
    if (!files.length) return;
    const added = files.map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    setPhotoFiles((prev) => [...prev, ...added]);
  };

  const handleRemovePhoto = (type, idx) => {
    if (type === 'existing') {
      setExistingPhotos((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setPhotoFiles((prev) => {
        const target = prev[idx];
        if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
        return prev.filter((_, i) => i !== idx);
      });
    }
  };

  const handleRunAi = async () => {
    if (!form.cat || !form.cond || !numericNewPrice) {
      showToast('Isi kategori, kondisi, dan harga beli baru dulu', 'alert-circle');
      return;
    }
    setAiLoading(true);
    try {
      const est = await Api.estimatePrice({
        cat: form.cat,
        cond: form.cond,
        newPrice: numericNewPrice,
        months: numericMonths || 6,
      });
      setAiResult(est);
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const totalPhotos = existingPhotos.length + photoFiles.length;
    const missing = [];
    if (totalPhotos < 1) missing.push('foto');
    if (!form.title.trim()) missing.push('nama barang');
    if (!form.cat) missing.push('kategori');
    if (!form.cond) missing.push('kondisi');
    if (!form.defects.trim()) missing.push('kekurangan');
    if (!form.mp) missing.push('meeting point');
    if (!numericPrice) missing.push('harga jual');
    if (!isEdit) {
      const waDigits = String(form.wa || '').replace(/\D/g, '');
      if (waDigits.length < 8) missing.push('nomor WhatsApp aktif');
    }
    if (missing.length) {
      setErr('Lengkapi: ' + missing.join(', ') + '.');
      return;
    }

    if (isEdit) {
      setErr('');
      const buildEditFd = (paymentMethod = '') => {
        const fd = new FormData();
        Object.entries({
          title: form.title.trim(),
          cat: form.cat,
          cond: form.cond,
          defects: form.defects.trim(),
          mp: form.mp,
          price: numericPrice,
          newPrice: numericNewPrice || '',
          months: numericMonths || 6,
          size: form.size.trim(),
          reason: form.reason.trim(),
        }).forEach(([k, v]) => fd.append(k, String(v)));
        if (paymentMethod) fd.set('paymentMethod', paymentMethod);
        fd.append('existingPhotos', JSON.stringify(existingPhotos));
        photoFiles.forEach((pf) => fd.append('photos', pf.file));
        return fd;
      };

      setBusy(true);
      try {
        await Api.updateProduct(editId, buildEditFd());
        showToast('Perubahan listing disimpan');
        navigate('/seller/listing');
      } catch (ex) {
        if (ex.status === 402 && ex.data?.topUpRequired) {
          openModal(
            <PaymentListingModal
              title="Bayar selisih biaya listing"
              itemTitle={`${form.title} (kenaikan harga)`}
              price={numericPrice}
              fee={ex.data.topUpFee}
              rate={ex.data.newRate}
              btnText={`Bayar ${rp(ex.data.topUpFee)} & Simpan`}
              onConfirm={async (method) => {
                try {
                  const res = await Api.updateProduct(editId, buildEditFd(method));
                  closeModal();
                  const ref = res.topUpPayment?.paymentRef ? ` (${res.topUpPayment.paymentRef})` : '';
                  showToast(`Pembayaran selisih berhasil${ref} & listing diperbarui`);
                  navigate('/seller/listing');
                } catch (payEx) {
                  closeModal();
                  showToast(payEx.message, 'alert-circle');
                }
              }}
            />
          );
          return;
        }
        setErr(ex.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!form.honest) {
      setErr('Centang pernyataan kesesuaian foto & kondisi.');
      return;
    }
    setErr('');

    openModal(
      <PaymentListingModal
        title="Bayar biaya listing"
        itemTitle={form.title.trim()}
        price={numericPrice}
        fee={fee}
        rate={rate}
        btnText={`Bayar ${rp(fee)} & Tayangkan`}
        onConfirm={async (paymentMethod) => {
          const fd = new FormData();
          Object.entries({
            title: form.title.trim(),
            cat: form.cat,
            cond: form.cond,
            defects: form.defects.trim(),
            mp: form.mp,
            price: numericPrice,
            newPrice: numericNewPrice || '',
            months: numericMonths || 6,
            size: form.size.trim(),
            reason: form.reason.trim(),
            wa: form.wa.trim(),
            paymentMethod,
          }).forEach(([k, v]) => fd.append(k, String(v)));
          photoFiles.forEach((pf) => fd.append('photos', pf.file));
          try {
            await Api.createProduct(fd);
            if (form.wa.trim()) {
              const cleaned = form.wa.replace(/\D/g, '').replace(/^0/, '');
              setUser((u) => (u ? { ...u, wa: cleaned } : u));
            }
            closeModal();
            showToast('Barang berhasil ditayangkan! 🎉');
            navigate('/seller/listing');
          } catch (pubEx) {
            closeModal();
            setErr(pubEx.message);
            showToast(pubEx.message, 'alert-circle');
          }
        }}
      />
    );
  };

  const allPreviews = [
    ...existingPhotos.map((url, idx) => ({ type: 'existing', idx, url })),
    ...photoFiles.map((pf, idx) => ({ type: 'new', idx, url: pf.previewUrl })),
  ];

  const priceHint =
    aiResult && numericPrice
      ? numericPrice < aiResult.min
        ? '⚠️ Di bawah kisaran wajar — Anda bisa pasang lebih tinggi.'
        : numericPrice > aiResult.max
          ? '⚠️ Di atas kisaran wajar — barang mungkin lebih lama laku.'
          : '✅ Harga Anda dalam kisaran wajar.'
      : '';

  return (
    <GuardView role="seller">
      <SellerShell active={isEdit ? 'seller/listing' : 'seller/jual'}>
        {loading ? (
          <PageLoader />
        ) : notFound ? (
          <div className="card">
            <EmptyState
              iconName="map"
              title="Barang tidak ditemukan"
              text="Listing tidak tersedia atau sudah dihapus."
              action={<Link className="btn" to="/seller/listing">Kembali</Link>}
            />
          </div>
        ) : accessDenied ? (
          <div className="card">
            <EmptyState
              iconName="lock"
              title="Akses ditolak"
              text="Anda hanya bisa mengedit listing milik Anda sendiri."
              action={<Link className="btn" to="/seller/listing">Kembali</Link>}
            />
          </div>
        ) : (
          <>
            <div>
              <h2>{isEdit ? 'Edit Listing' : 'Jual Barang'}</h2>
              <p className="muted">
                {isEdit
                  ? 'Perbarui detail, foto, atau harga barang Anda.'
                  : 'Isi informasi dengan jujur. Listing yang lengkap lebih cepat laku.'}
              </p>
            </div>

            <form className="sell-layout" id="sellForm" onSubmit={handleSubmit} noValidate>
              <div className="stack" style={{ gap: 18 }}>
                <div className="card stack">
                  <div className="card-title">
                    <Icon name="camera" /> Foto barang <span className="badge badge-warn">Wajib foto asli (maks. 4)</span>
                  </div>
                  <div className="photo-row" id="photoRow">
                    {Array.from({ length: 4 }, (_, i) => {
                      const item = allPreviews[i];
                      if (item) {
                        return (
                          <div
                            key={`${item.type}-${item.idx}`}
                            className="photo-slot"
                            style={{ background: `url(${item.url}) center/cover` }}
                          >
                            <button
                              type="button"
                              className="photo-del"
                              title="Hapus foto"
                              onClick={() => handleRemovePhoto(item.type, item.idx)}
                            >
                              ×
                            </button>
                          </div>
                        );
                      }
                      return (
                        <label key={`slot-${i}`} className="photo-slot" style={{ cursor: 'pointer' }}>
                          <Icon name={i === 0 ? 'image-plus' : 'plus'} />
                          <input type="file" accept="image/*" multiple hidden onChange={handleAddPhotos} />
                        </label>
                      );
                    })}
                  </div>
                  <p className="hint">
                    Minimal 1 foto, maks. 4 (JPG/PNG/WebP, maks. 5 MB/foto). Tampilkan sisi depan, belakang, dan bagian yang minus.
                  </p>
                </div>

                <div className="card stack">
                  <div className="card-title">
                    <Icon name="file-text" /> Informasi barang
                  </div>
                  <div className="field">
                    <label>Nama barang *</label>
                    <input
                      className="input"
                      name="title"
                      placeholder="cth. Meja Belajar Lipat Kayu"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label>Kategori *</label>
                      <select
                        className="select"
                        name="cat"
                        value={form.cat}
                        onChange={(e) => setForm({ ...form, cat: e.target.value })}
                      >
                        <option value="">Pilih kategori</option>
                        {CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Ukuran / spesifikasi</label>
                      <input
                        className="input"
                        name="size"
                        placeholder="cth. 60 x 40 cm, size L"
                        value={form.size}
                        onChange={(e) => setForm({ ...form, size: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Kondisi *</label>
                    <div className="chips" id="condChips">
                      {CONDITIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`chip ${form.cond === c ? 'active' : ''}`}
                          onClick={() => setForm({ ...form, cond: c })}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label>Harga beli baru</label>
                      <div className="input-group">
                        <span>Rp</span>
                        <input
                          name="newPrice"
                          inputMode="numeric"
                          placeholder="180000"
                          value={form.newPrice}
                          onChange={(e) => setForm({ ...form, newPrice: e.target.value })}
                        />
                      </div>
                      <span className="hint">Membantu AI menghitung harga wajar.</span>
                    </div>
                    <div className="field">
                      <label>Lama pemakaian (bulan)</label>
                      <input
                        className="input"
                        name="months"
                        inputMode="numeric"
                        placeholder="12"
                        value={form.months}
                        onChange={(e) => setForm({ ...form, months: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Kekurangan / minus *</label>
                    <textarea
                      className="textarea"
                      name="defects"
                      placeholder="Jelaskan goresan, lecet, fungsi yang kurang, atau kelengkapan yang hilang. Tulis “Tidak ada” jika mulus."
                      value={form.defects}
                      onChange={(e) => setForm({ ...form, defects: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Alasan dijual</label>
                    <input
                      className="input"
                      name="reason"
                      placeholder="cth. Pindah kost, sudah tidak terpakai"
                      value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    />
                  </div>
                </div>

                <div className="card stack">
                  <div className="card-title">
                    <Icon name="map-pin" /> Serah terima
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label>Meeting point *</label>
                      <select
                        className="select"
                        name="mp"
                        value={form.mp}
                        onChange={(e) => setForm({ ...form, mp: e.target.value })}
                      >
                        <option value="">Pilih titik temu</option>
                        {MEETING_POINTS.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Kontak WhatsApp *</label>
                      <div className="input-group">
                        <span>+62</span>
                        <input
                          name="wa"
                          placeholder="81234567890"
                          value={form.wa}
                          onChange={(e) => setForm({ ...form, wa: e.target.value })}
                        />
                      </div>
                      <span className="hint">Wajib diisi untuk koordinasi COD dengan pembeli.</span>
                    </div>
                  </div>
                </div>
              </div>

              <aside>
                <StarBorder color="#5B5BD6" speed="6s" id="aiPanel" innerClassName="ai-panel stack" style={{ background: '#D9D9F6' }}>
                  <div className="ai-head">
                    <span className="ic-circle">
                      <Icon name="sparkles" />
                    </span>
                    <div>
                      AI Partner
                      <div className="small muted" style={{ fontWeight: 500 }}>
                        Rekomendasi harga pasar
                      </div>
                    </div>
                  </div>
                  <div id="aiBody">
                    {aiLoading ? (
                      <div className="row small" style={{ color: 'var(--ai)', fontWeight: 600 }}>
                        <span className="loader">
                          <i />
                          <i />
                          <i />
                        </span>{' '}
                        Menghitung harga pasar dari database…
                      </div>
                    ) : aiResult ? (
                      <div className="ai-result">
                        <div className="small muted">Kisaran harga wajar</div>
                        <div className="range">
                          {rp(aiResult.min)} – {rp(aiResult.max)}
                        </div>
                        <p className="small muted mt-1">
                          Berdasarkan {aiResult.samples} data pasar sejenis &amp; kondisi “{aiResult.cond}”.
                        </p>
                        <button
                          type="button"
                          className="btn btn-ai btn-sm mt-2"
                          onClick={() => setForm({ ...form, price: String(aiResult.mid) })}
                        >
                          Pakai {rp(aiResult.mid)}
                        </button>
                      </div>
                    ) : (
                      <p className="small muted">
                        Isi kategori, kondisi, dan harga beli baru, lalu minta AI mencarikan harga pasar.
                      </p>
                    )}
                  </div>
                  <button type="button" className="btn btn-ai" disabled={aiLoading} onClick={handleRunAi}>
                    <Icon name="wand-2" /> {aiResult ? 'Hitung ulang' : 'Cek harga pasar'}
                  </button>
                </StarBorder>

                <div className="card stack">
                  <div className="field">
                    <label>Harga jual *</label>
                    <div className="input-group">
                      <span>Rp</span>
                      <input
                        name="price"
                        id="priceInput"
                        inputMode="numeric"
                        placeholder="0"
                        value={form.price}
                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                      />
                    </div>
                    {priceHint && (
                      <span className="hint" id="priceHint">
                        {priceHint}
                      </span>
                    )}
                  </div>
                  <div className="fee-box" id="feeBox">
                    <div className="row">
                      <span className="muted">Harga jual</span>
                      <strong>{rp(numericPrice)}</strong>
                    </div>
                    <div className="row">
                      <span className="muted">Biaya listing ({Math.round(rate * 100)}%)</span>
                      <strong>{rp(fee)}</strong>
                    </div>
                    <div className="row" style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 8 }}>
                      <span>Uang diterima saat COD</span>
                      <strong style={{ color: 'var(--primary)' }}>{rp(numericPrice)}</strong>
                    </div>
                    <div className="small muted mt-1">
                      Biaya 5% (&lt; Rp100rb), 6% (Rp100–500rb), 7% (&gt; Rp500rb). Dibayar sekali saat barang ditayangkan.
                    </div>
                  </div>
                  {!isEdit && (
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        name="honest"
                        checked={form.honest}
                        onChange={(e) => setForm({ ...form, honest: e.target.checked })}
                      />
                      <span>Foto asli dan informasi kondisi barang sudah sesuai.</span>
                    </label>
                  )}
                  {err && (
                    <p className="hint" id="sellErr" style={{ color: 'var(--danger)' }}>
                      {err}
                    </p>
                  )}
                  <button className="btn btn-accent btn-lg btn-block" type="submit" disabled={busy}>
                    <Icon name={isEdit ? 'save' : 'send'} />{' '}
                    {busy ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Tayangkan barang'}
                  </button>
                </div>
              </aside>
            </form>
          </>
        )}
      </SellerShell>
    </GuardView>
  );
}
