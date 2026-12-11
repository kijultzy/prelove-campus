import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PageLoader, ProductCard, ProductVisual } from '../components/Common.jsx';
import {
  AnimatedContent,
  Aurora,
  BlurText,
  CountUp,
  GradientText,
  Magnet,
  ShinyText,
  SpotlightCard,
  TiltedCard,
} from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { CATEGORIES, MEETING_POINTS, catOf, priceVerdict, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

const FEATURES = [
  ['sparkles', 'var(--ai-50)', 'var(--ai)', 'AI Partner', 'Rekomendasi kisaran harga otomatis berbasis kondisi & data pasar, plus rekomendasi barang sejenis.'],
  ['badge-check', 'var(--primary-50)', 'var(--primary)', 'Verifikasi Email Kampus', 'Hanya mahasiswa aktif dengan email kampus terverifikasi OTP. Profil penjual lengkap dengan rating & ulasan nyata.'],
  ['handshake', 'var(--accent-50)', 'var(--accent)', 'COD di Meeting Point', 'Ketemu di titik resmi kampus, cek barang langsung sebelum bayar. Tanpa ongkir, tanpa transfer duluan.'],
  ['layout-grid', '#F1ECFB', '#7B4FC9', 'Katalog Terpusat', 'Tidak perlu scroll di banyak grup dan menfess. Cari, filter kategori, kondisi, harga, dan lokasi dalam satu halaman.'],
  ['clipboard-check', '#FFF8DB', 'var(--warn)', 'Listing Transparan', 'Wajib foto asli, kondisi, kekurangan, ukuran, dan masa pakai. Status stok otomatis diperbarui saat COD selesai.'],
  ['gift', '#FCEBF0', '#C23B6A', 'Poin Loyalitas & Voucher', 'Setiap transaksi COD selesai & ulasan menghasilkan poin yang bisa ditukar voucher diskon saat COD.'],
];

export default function HomePage() {
  const { user, switchRole, showToast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([Api.listProducts(), Api.getStats().catch(() => null)])
      .then(([prodRes, statsRes]) => {
        if (!active) return;
        setData({
          all: prodRes.products || [],
          stats: statsRes || { registeredStudents: 0, completedDeals: 0, avgRating: 4.8 },
        });
      })
      .catch((ex) => {
        if (active) setErr(ex.message || 'Gagal memuat beranda.');
      });
    return () => { active = false; };
  }, []);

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

  const { all, stats } = data;
  const products = all.filter((p) => p.status === 'Tersedia');
  const featured = products.filter((p) => p.ad).slice(0, 4);
  const latest = products.filter((p) => !p.ad).slice(0, 8);
  const hp = featured[0] || products[0] || all[0];
  const hpSeller = hp?.sellerInfo || { rating: 4.9, reviews: 32 };
  const isSeller = user?.role === 'seller';

  const handleStartSelling = async () => {
    setSwitching(true);
    try {
      await switchRole('seller');
      navigate('/seller/jual');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <>
      <section className="hero">
        <Aurora variant="light" />
        <div className="container hero-grid">
          <div>
            <span className="badge badge-green">
              <Icon name="badge-check" />{' '}
              <ShinyText text="Khusus mahasiswa terverifikasi email kampus" />
            </span>
            <h1 className="mt-2">
              <BlurText text="Barang kampus" immediate />{' '}
              <GradientText>layak pakai</GradientText>
              <BlurText text=", harga ramah uang saku." immediate delay={55} />
            </h1>
            <AnimatedContent immediate delay={0.18} distance={16}>
              <p className="lead">
                Satu tempat jual-beli barang preloved antar mahasiswa. Harga wajar dibantu AI Partner, penjual terverifikasi, dan serah terima lewat COD di meeting point kampus.
              </p>
            </AnimatedContent>
            <div className="hero-cta">
              <Magnet>
                <Link className="btn btn-primary btn-lg" to="/katalog">
                  <Icon name="search" /> Cari Barang
                </Link>
              </Magnet>
              <Magnet magnetStrength={6}>
                {user ? (
                  isSeller ? (
                    <Link className="btn btn-lg" to="/seller/jual">
                      <Icon name="tag" /> Mulai Jualan
                    </Link>
                  ) : (
                    <button type="button" className="btn btn-lg" disabled={switching} onClick={handleStartSelling}>
                      <Icon name="tag" /> {switching ? 'Mengalihkan…' : 'Mulai Jualan'}
                    </button>
                  )
                ) : (
                  <Link className="btn btn-lg" to="/daftar?role=seller">
                    <Icon name="tag" /> Mulai Jualan
                  </Link>
                )}
              </Magnet>
            </div>
            <div className="hero-stats">
              <div>
                <strong>
                  <CountUp to={stats.registeredStudents} duration={1.1} />
                </strong>
                <span className="muted small">Mahasiswa terdaftar</span>
              </div>
              <div>
                <strong>
                  <CountUp to={stats.completedDeals} duration={1.1} />
                </strong>
                <span className="muted small">Transaksi selesai</span>
              </div>
              <div>
                <strong>
                  <CountUp to={Number(stats.avgRating || 4.8)} decimals={1} duration={1.2} />
                </strong>
                <span className="muted small">Rata-rata rating</span>
              </div>
            </div>
          </div>

          {hp && (
            <AnimatedContent immediate delay={0.12} distance={24} className="hero-visual">
              <TiltedCard>
                <Link className="hero-card" to={`/produk/${hp.id}`}>
                  <div className="p-thumb" style={{ background: catOf(hp.cat).color, borderRadius: 12 }}>
                    <ProductVisual product={hp} />
                    <div className="tl">
                      {hp.ad ? (
                        <span className="badge badge-accent">
                          <Icon name="zap" /> Unggulan
                        </span>
                      ) : (
                        <span className="badge badge-green">Tersedia</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 row between">
                    <strong>{hp.title}</strong>
                    <span className="p-price">{rp(hp.price)}</span>
                  </div>
                  <div className="ai-check mt-2">
                    <div className="row small" style={{ fontWeight: 700, color: 'var(--ai)' }}>
                      <Icon name="sparkles" /> AI Partner: {priceVerdict(hp).label}
                    </div>
                    <div className="small muted mt-1">
                      Kisaran pasar {rp(hp.aiMin)} – {rp(hp.aiMax)} untuk kondisi “{hp.cond}”.
                    </div>
                  </div>
                </Link>
              </TiltedCard>
              <div className="hero-float f1">
                <span className="ic-circle" style={{ background: 'var(--primary-50)', color: 'var(--primary)' }}>
                  <Icon name="map-pin" />
                </span>
                COD di {hp.mp}
              </div>
              <div className="hero-float f2">
                <span className="ic-circle" style={{ background: '#FFF6DC', color: 'var(--star)' }}>
                  <Icon name="star" />
                </span>
                {hpSeller.rating > 0 ? hpSeller.rating.toFixed(1) : 'Baru'} · {hpSeller.reviews} ulasan
              </div>
            </AnimatedContent>
          )}
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <div className="section-head">
            <h2>Kategori</h2>
            <Link className="btn btn-ghost btn-sm" to="/katalog">
              Lihat semua <Icon name="arrow-right" />
            </Link>
          </div>
          <div className="cat-grid">
            {CATEGORIES.map((c, idx) => (
              <AnimatedContent key={c.id} delay={idx * 0.04} distance={14}>
                <SpotlightCard as={Link} className="cat-card" to={`/katalog?cat=${c.id}`}>
                  <span className="cat-icon" style={{ background: c.color }}>
                    <Icon name={c.icon} />
                  </span>
                  {c.name}
                </SpotlightCard>
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Penjual terpercaya</span>
              <h2 className="mt-1">Barang Unggulan</h2>
            </div>
            <Link className="btn btn-ghost btn-sm" to="/katalog">
              Lihat semua <Icon name="arrow-right" />
            </Link>
          </div>
          <div className="product-grid">
            {featured.map((p, idx) => (
              <AnimatedContent key={p.id} delay={idx * 0.05} distance={18} style={{ height: '100%' }}>
                <ProductCard product={p} />
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <div className="section-head">
            <h2>Baru Diunggah</h2>
            <Link className="btn btn-ghost btn-sm" to="/katalog?sort=new">
              Lihat semua <Icon name="arrow-right" />
            </Link>
          </div>
          <div className="product-grid">
            {latest.map((p, idx) => (
              <AnimatedContent key={p.id} delay={(idx % 4) * 0.05} distance={18} style={{ height: '100%' }}>
                <ProductCard product={p} />
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto 32px' }}>
            <span className="eyebrow">Kenapa Prelove Campus</span>
            <h2 className="mt-1" style={{ fontSize: 30 }}>
              Jual-beli yang terstruktur, transparan, dan terpercaya
            </h2>
          </div>
          <div className="feature-grid">
            {FEATURES.map(([ic, bg, fg, t, d], idx) => (
              <AnimatedContent key={t} delay={(idx % 3) * 0.06} distance={20} style={{ height: '100%' }}>
                <SpotlightCard className="card feature">
                  <span className="ic-box" style={{ background: bg, color: fg }}>
                    <Icon name={ic} />
                  </span>
                  <h3>{t}</h3>
                  <p className="muted">{d}</p>
                </SpotlightCard>
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      <section
        className="section"
        id="cara-kerja"
        style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="container">
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 40 }} id="howGrid">
            <AnimatedContent distance={20}>
              <div className="row" style={{ gap: 8 }}>
                <span className="role-pill role-buyer">
                  <Icon name="shopping-bag" /> Untuk Pembeli
                </span>
              </div>
              <div className="steps mt-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
                {[
                  ['Daftar', 'Pakai email kampus, verifikasi kode OTP.'],
                  ['Cari barang', 'Filter kategori, kondisi, harga & meeting point.'],
                  ['Ajukan COD', 'Pilih titik temu, jadwal, dan voucher diskon.'],
                  ['Cek & bayar', 'Bayar di tempat, beri ulasan, dapat poin.'],
                ].map(([t, d], i) => (
                  <div key={t} className="step">
                    <div className="step-num">{i + 1}</div>
                    <h4>{t}</h4>
                    <p className="muted small">{d}</p>
                  </div>
                ))}
              </div>
            </AnimatedContent>
            <AnimatedContent distance={20} delay={0.1}>
              <div className="row" style={{ gap: 8 }}>
                <span className="role-pill role-seller">
                  <Icon name="store" /> Untuk Penjual
                </span>
              </div>
              <div className="steps mt-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
                {[
                  ['Foto barang', 'Unggah hingga 4 foto asli & isi kondisi serta minus.'],
                  ['Cek harga AI', 'AI Partner menyarankan kisaran harga wajar.'],
                  ['Tayangkan', 'Biaya listing 5–7% dari harga jual, sekali bayar.'],
                  ['Terima COD', 'Konfirmasi jadwal, serahkan barang, terima uang.'],
                ].map(([t, d], i) => (
                  <div key={t} className="step">
                    <div className="step-num" style={{ background: 'var(--accent)' }}>
                      {i + 1}
                    </div>
                    <h4>{t}</h4>
                    <p className="muted small">{d}</p>
                  </div>
                ))}
              </div>
            </AnimatedContent>
          </div>
        </div>
      </section>

      <section className="section" id="meeting-point">
        <div className="container">
          <div className="band">
            <Aurora variant="dark" />
            <div className="stack">
              <span className="eyebrow" style={{ color: '#BFE3CE' }}>
                <ShinyText text="Meeting point resmi" />
              </span>
              <h2>Serah terima aman di area kampus</h2>
              <p>
                Uang dan barang berpindah langsung tanpa menunggu transfer atau pengiriman. Barang bisa dites sebelum dibayar.
              </p>
              <div>
                <Link className="btn btn-lg" style={{ borderColor: '#fff' }} to="/katalog">
                  Mulai belanja <Icon name="arrow-right" />
                </Link>
              </div>
            </div>
            <div className="mp-list">
              {MEETING_POINTS.map((m) => (
                <Link key={m} to={`/katalog?mp=${encodeURIComponent(m)}`} className="mp-item">
                  <Icon name="map-pin" /> {m}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
