import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PageLoader, ProductCard, Stars } from '../components/Common.jsx';
import { CountUp, SpotlightCard } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { initials } from '../lib/config.js';

export default function StorePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    Api.getStore(id)
      .then((res) => {
        if (!active) return;
        setData(res);
        setNotFound(false);
      })
      .catch((ex) => {
        if (!active) return;
        if (ex.status === 404) setNotFound(true);
        else setErr(ex.message || 'Gagal memuat toko.');
      });
    return () => { active = false; };
  }, [id]);

  if (notFound) {
    return (
      <div className="container page">
        <div className="card empty">
          <div className="ic-circle">
            <Icon name="map" />
          </div>
          <h3>Toko tidak ditemukan</h3>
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

  const { seller: s, items = [], reviews = [] } = data;
  const trusted = s.rating >= 4.7;

  return (
    <div className="container page">
      <div className="card">
        <div className="row wrap" style={{ gap: 18 }}>
          <span className="avatar lg">{initials(s.name)}</span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="row" style={{ gap: 6 }}>
              <h2>{s.name}</h2>
              <span className="verified">
                <Icon name="badge-check" />
              </span>
            </div>
            <div className="muted">
              {s.prodi} · Angkatan {s.angkatan} · Bergabung {s.joined}
            </div>
            <div className="row wrap mt-1">
              <span className="badge badge-green">
                <Icon name="mail-check" /> Email kampus terverifikasi
              </span>
              {trusted && (
                <span className="badge badge-accent">
                  <Icon name="award" /> Penjual Terpercaya
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="stat-grid mt-3">
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="star" /> Rating
            </div>
            <div className="value">{s.rating > 0 ? <CountUp to={s.rating} decimals={1} /> : 'Baru'}</div>
            <div className="small muted">{s.reviews} ulasan</div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="package-check" /> Terjual
            </div>
            <div className="value">
              <CountUp to={s.sold} />
            </div>
            <div className="small muted">barang terjual</div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="package" /> Listing aktif
            </div>
            <div className="value">
              <CountUp to={s.activeListings} />
            </div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="timer" /> Waktu balas
            </div>
            <div className="value" style={{ fontSize: 20 }}>
              {s.response}
            </div>
          </SpotlightCard>
        </div>
      </div>

      <div className="section-head mt-4">
        <h2>Barang dari {s.name.split(' ')[0]}</h2>
      </div>
      {items.length ? (
        <div className="product-grid">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <p className="muted">Belum ada barang.</p>
      )}

      <div className="card mt-4">
        <div className="card-title">
          <Icon name="message-square-quote" /> Ulasan ({reviews.length})
        </div>
        {reviews.length ? (
          reviews.map((r) => (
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
          ))
        ) : (
          <p className="muted mt-1">Belum ada ulasan.</p>
        )}
      </div>
    </div>
  );
}
