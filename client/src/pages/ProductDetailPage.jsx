import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PageLoader, ProductCard, Stars, StatusBadge } from '../components/Common.jsx';
import {
  ChatSellerModal,
  ReportProductModal,
  RequestCodModal,
  SwitchToBuyerCodModal,
} from '../components/Modals.jsx';
import { StarBorder } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { catOf, initials, priceVerdict, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, wishIds, toggleWish, openModal, openLightbox, showToast } = useApp();

  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [err, setErr] = useState('');
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [commentBody, setCommentBody] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const loadProduct = useCallback((trackView = true) => {
    Api.getProduct(id, { track: trackView })
      .then((res) => {
        setData(res);
        setActivePhotoIdx(0);
        setNotFound(false);
        setErr('');
      })
      .catch((ex) => {
        if (ex.status === 404) setNotFound(true);
        else setErr(ex.message || 'Gagal memuat detail barang.');
      });
  }, [id]);

  useEffect(() => {
    setData(null);
    loadProduct(true);
  }, [loadProduct]);

  if (notFound) {
    return (
      <div className="container page">
        <div className="card empty">
          <div className="ic-circle">
            <Icon name="map" />
          </div>
          <h3>Halaman tidak ditemukan</h3>
          <p className="mt-1">Sepertinya tautan ini salah atau barangnya sudah dihapus.</p>
          <div className="mt-3">
            <Link className="btn btn-primary" to="/">
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="container page">
        <div className="card empty">
          <div className="ic-circle">
            <Icon name="alert-triangle" />
          </div>
          <h3>Terjadi kendala</h3>
          <p className="mt-1">{err}</p>
        </div>
      </div>
    );
  }

  if (!data) return <PageLoader />;

  const { product: p, reviews = [], similar = [], comments = [] } = data;
  const s = p.sellerInfo;
  const c = catOf(p.cat);
  const v = priceVerdict(p);
  const mine = user && p.seller === user.id;
  const isSellerMode = user?.role === 'seller';
  const wished = wishIds.includes(p.id);
  const lo = p.aiMin * 0.75;
  const hi = p.aiMax * 1.25;
  const pct = Math.min(96, Math.max(4, ((p.price - lo) / (hi - lo)) * 100));
  const photos = p.photos?.length ? p.photos : p.photo ? [p.photo] : [];
  const hasSavings = Boolean(p.newPrice && p.price < p.newPrice);
  const savingsPct = hasSavings ? Math.round((1 - p.price / p.newPrice) * 100) : 0;

  const handleRequestCod = () => {
    if (!user) return navigate('/login');
    if (isSellerMode) {
      return openModal(
        <SwitchToBuyerCodModal
          product={p}
          onSuccessNavigate={() => navigate('/pesanan')}
        />
      );
    }
    return openModal(
      <RequestCodModal product={p} onSuccess={() => navigate('/pesanan')} />
    );
  };

  const handleChat = () => {
    if (!user) return navigate('/login');
    openModal(
      <ChatSellerModal
        title={p.title}
        price={p.price}
        sellerName={s.name}
        sellerWa={s.wa || ''}
      />
    );
  };

  const handleReport = () => {
    if (!user) return navigate('/login');
    openModal(<ReportProductModal productId={p.id} />);
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    const body = commentBody.trim();
    if (body.length < 2) {
      showToast('Pertanyaan minimal 2 karakter', 'alert-circle');
      return;
    }
    setCommentBusy(true);
    try {
      const res = await Api.addProductComment(p.id, { body });
      setCommentBody('');
      setData((prev) =>
        prev ? { ...prev, comments: [...(prev.comments || []), res.comment] } : prev
      );
      showToast('Diskusi ditambahkan', 'message-circle');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setCommentBusy(false);
    }
  };

  return (
    <div className="container page">
      <div className="breadcrumb">
        <Link to="/">Beranda</Link>
        <Icon name="chevron-right" />
        <Link to="/katalog">Katalog</Link>
        <Icon name="chevron-right" />
        <Link to={`/katalog?cat=${c.id}`}>{c.name}</Link>
        <Icon name="chevron-right" />
        <span>{p.title}</span>
      </div>

      <div className="detail">
        <div className="detail-left">
          <div className="gallery">
            <div
              className={`gallery-main ${photos.length ? 'zoomable' : ''}`}
              id="gMain"
              style={{ background: c.color }}
              onClick={() => { if (photos.length) openLightbox(photos, activePhotoIdx); }}
            >
              {photos.length ? (
                <img id="gMainImg" src={photos[activePhotoIdx] || photos[0]} alt={p.title} />
              ) : (
                <Icon name={p.icon || c.icon} />
              )}
              <div className="tl" style={{ position: 'absolute', top: 14, left: 14, display: 'flex', gap: 6 }}>
                {p.ad ? (
                  <span className="badge badge-accent">
                    <Icon name="zap" /> Unggulan
                  </span>
                ) : null}
                <StatusBadge status={p.status} />
              </div>
              <span className="badge" style={{ position: 'absolute', bottom: 14, left: 14, background: 'rgba(255,255,255,.9)' }}>
                <Icon name="camera" /> Foto asli penjual
              </span>
              {photos.length > 0 && (
                <span className="gallery-zoom-hint">
                  <Icon name="zoom-in" /> Perbesar
                </span>
              )}
            </div>
            <div className="gallery-thumbs">
              {photos.map((url, i) => (
                <div
                  key={url + i}
                  className={i === activePhotoIdx ? 'active' : ''}
                  onClick={() => setActivePhotoIdx(i)}
                >
                  <img src={url} alt={`Foto ${i + 1}`} />
                </div>
              ))}
            </div>
          </div>

          <div className="card mt-3 detail-specs">
            <div className="card-title">
              <Icon name="file-text" /> Detail barang
            </div>
            <table className="spec-table mt-1">
              <tbody>
                <tr><td>Kategori</td><td>{c.name}</td></tr>
                <tr><td>Kondisi</td><td><strong>{p.cond}</strong></td></tr>
                <tr><td>Kekurangan / minus</td><td>{p.defects}</td></tr>
                <tr><td>Ukuran</td><td>{p.size}</td></tr>
                <tr><td>Lama pemakaian</td><td>{p.usage}</td></tr>
                <tr><td>Alasan dijual</td><td>{p.reason}</td></tr>
                <tr><td>Diunggah</td><td>{p.posted} · {p.views} kali dilihat</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="stack detail-info" style={{ gap: 18 }}>
          <div>
            <h1>{p.title}</h1>
            <div className="row mt-2" style={{ alignItems: 'baseline' }}>
              <span className="price-big">{rp(p.price)}</span>
              {p.newPrice ? <span className="strike">Harga baru {rp(p.newPrice)}</span> : null}
            </div>
            {hasSavings && (
              <span className="badge badge-green mt-1">Hemat {savingsPct}% dari harga baru</span>
            )}
          </div>

          <StarBorder color="#5B5BD6" speed="6s" innerClassName="ai-check" style={{ background: '#D9D9F6' }}>
            <div className="row between">
              <div className="row" style={{ fontWeight: 700, color: 'var(--ai)' }}>
                <Icon name="sparkles" /> Cek Harga AI Partner
              </div>
              <span className={`badge ${v.cls}`}>
                <Icon name={v.icon} /> {v.label}
              </span>
            </div>
            <div className="range-bar">
              <span className="pin" style={{ left: `${pct}%` }}>
                Harga ini
              </span>
            </div>
            <div className="row between small muted">
              <span>Murah</span>
              <span>
                Kisaran wajar <strong style={{ color: 'var(--text)' }}>{rp(p.aiMin)} – {rp(p.aiMax)}</strong>
              </span>
              <span>Mahal</span>
            </div>
            <p className="small muted mt-1">
              Dihitung dari data pasar barang sejenis untuk kondisi “{p.cond}” dan lama pakai {p.usage}.
            </p>
          </StarBorder>

          <div className="card" style={{ padding: 16 }}>
            <div className="row" style={{ gap: 10 }}>
              <span className="ic-circle" style={{ background: 'var(--primary-50)', color: 'var(--primary)' }}>
                <Icon name="map-pin" />
              </span>
              <div>
                <div className="small muted">Meeting point COD</div>
                <strong>{p.mp}</strong>
              </div>
            </div>
          </div>

          {mine ? (
            <>
              <div className="notice notice-warn">
                <Icon name="info" /> Ini barang Anda. Kelola status dan detailnya dari dashboard.
              </div>
              <div className="cta-row">
                <Link className="btn btn-accent btn-lg" to={`/seller/edit/${p.id}`}>
                  <Icon name="pencil" /> Edit Listing
                </Link>
                <Link className="btn btn-lg" to="/seller/listing">
                  <Icon name="package" /> Kelola Listing
                </Link>
              </div>
            </>
          ) : p.status === 'Terjual' ? (
            <div className="notice notice-warn">
              <Icon name="info" /> Barang ini sudah terjual. Lihat barang sejenis di bawah.
            </div>
          ) : (
            <>
              <div className="cta-row">
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={p.status === 'Dipesan'}
                  onClick={handleRequestCod}
                >
                  <Icon name="handshake" /> {p.status === 'Dipesan' ? 'Sedang dipesan' : 'Ajukan COD'}
                </button>
                <button type="button" className="btn btn-lg" onClick={handleChat}>
                  <Icon name="message-circle" /> Chat Penjual
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 48, height: 48 }}
                  onClick={() => toggleWish(p.id, navigate)}
                  title="Simpan"
                >
                  <Icon name="heart" className={wished ? 'filled-heart' : ''} />
                </button>
              </div>
              <div className="notice notice-green">
                <Icon name="shield-check" /> Bayar di tempat setelah barang dicek. Jangan transfer atau DP sebelum bertemu.
              </div>
            </>
          )}

          <Link className="card seller-box" to={`/toko/${s.id}`} style={{ padding: 16 }}>
            <span className={`avatar lg ${user && s.id === user.id && isSellerMode ? 'alt' : ''}`}>
              {initials(s.name)}
            </span>
            <div style={{ flex: 1 }}>
              <div className="row" style={{ gap: 6 }}>
                <strong>{s.name}</strong>
                <span className="verified">
                  <Icon name="badge-check" />
                </span>
              </div>
              <div className="small muted">
                {s.prodi} · {s.angkatan}
              </div>
              <div className="row small mt-1 wrap">
                <Stars rating={s.rating} count={s.reviews} />
                <span className="muted">
                  · {s.sold} terjual · Balas {s.response}
                </span>
              </div>
            </div>
            <Icon name="chevron-right" />
          </Link>

          {!mine && (
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-danger"
              style={{ alignSelf: 'flex-start' }}
              onClick={handleReport}
            >
              <Icon name="flag" /> Laporkan iklan ini
            </button>
          )}
        </div>
      </div>

      {reviews.length > 0 && (
        <div className="card mt-4">
          <div className="row between">
            <div className="card-title">
              <Icon name="message-square-quote" /> Ulasan untuk penjual
            </div>
            {s.reviews > reviews.length && (
              <Link to={`/toko/${s.id}`} className="small" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                Lihat semua ({s.reviews})
              </Link>
            )}
          </div>
          {reviews.map((r) => (
            <div key={r.id} className="review">
              <div className="row between">
                <strong>{r.from}</strong>
                <span className="small muted">{r.date}</span>
              </div>
              <div className="row wrap mt-1" style={{ gap: 8 }}>
                <Stars rating={r.rating} />
                {r.productTitle && <span className="small muted">· Membeli: {r.productTitle}</span>}
              </div>
              <p className="mt-1">{r.text}</p>
            </div>
          ))}
        </div>
      )}

      <div className="card mt-4 stack" id="productQaCard">
        <div className="row between">
          <div className="card-title">
            <Icon name="messages-square" /> Diskusi &amp; Tanya Penjual ({comments.length})
          </div>
        </div>
        {comments.length ? (
          <div className="stack" id="commentList" style={{ gap: 10 }}>
            {comments.map((cm) => (
              <div key={cm.id} className="comment-item">
                <div className="row between wrap">
                  <div className="row" style={{ gap: 6 }}>
                    <strong>{cm.authorName}</strong>
                    {cm.isSeller ? (
                      <span className="badge badge-accent">Penjual</span>
                    ) : (
                      <span className="small muted">{cm.authorProdi}</span>
                    )}
                  </div>
                  <span className="small muted">{cm.time}</span>
                </div>
                <p className="mt-1">{cm.body}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">
            Belum ada pertanyaan. Tanya kondisi barang, kelengkapan, atau jadwal COD langsung di sini.
          </p>
        )}

        {user ? (
          <form className="stack" style={{ gap: 10 }} onSubmit={handleSubmitComment}>
            <div className="field">
              <textarea
                className="textarea"
                name="body"
                minLength={2}
                maxLength={500}
                required
                placeholder={
                  mine
                    ? 'Balas pertanyaan calon pembeli di sini…'
                    : 'Tanya penjual soal minus, kelengkapan, atau lokasi COD…'
                }
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
              />
            </div>
            <div>
              <button className="btn btn-primary btn-sm" type="submit" disabled={commentBusy}>
                <Icon name="send" /> {commentBusy ? 'Mengirim…' : `Kirim ${mine ? 'balasan' : 'pertanyaan'}`}
              </button>
            </div>
          </form>
        ) : (
          <div className="row">
            <Link className="btn btn-sm btn-primary" to="/login">
              <Icon name="log-in" /> Masuk untuk bertanya
            </Link>
          </div>
        )}
      </div>

      {similar.length > 0 && (
        <section className="mt-4">
          <div className="section-head">
            <div>
              <span className="eyebrow" style={{ color: 'var(--ai)' }}>
                <Icon name="sparkles" /> Rekomendasi AI
              </span>
              <h2 className="mt-1">Barang sejenis</h2>
            </div>
          </div>
          <div className="product-grid">
            {similar.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
