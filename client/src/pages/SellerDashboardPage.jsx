import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { GuardView, PageLoader, SellerShell } from '../components/Common.jsx';
import { CountUp, SpotlightCard, StarBorder } from '../components/reactbits/index.js';
import { CodRow } from './SellerCodPage.jsx';
import { Api } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

export default function SellerDashboardPage() {
  const { user } = useApp();
  const [data, setData] = useState(null);

  const loadDashboard = useCallback(() => {
    Api.getSellerDashboard()
      .then((res) => setData(res))
      .catch(() => setData({ error: true }));
  }, []);

  useEffect(() => {
    if (user?.role === 'seller') loadDashboard();
  }, [user, loadDashboard]);

  if (user?.role === 'seller' && !data) {
    return (
      <GuardView role="seller">
        <SellerShell active="seller">
          <PageLoader />
        </SellerShell>
      </GuardView>
    );
  }

  const s = data?.seller || user || { name: 'Penjual' };
  const stats = data?.stats || { activeListings: 0, totalListings: 0, totalViews: 0, pendingCodCount: 0, rating: 0, reviewCount: 0 };
  const listings = data?.listings || [];
  const pendingCod = data?.pendingCod || [];
  const insights = data?.insights || [];
  const barItems = listings.slice(0, 7);
  const maxV = Math.max(10, ...barItems.map((p) => p.views || 0));

  return (
    <GuardView role="seller">
      <SellerShell active="seller" pendingCount={stats.pendingCodCount}>
        <div className="row between wrap">
          <div>
            <h2>Halo, {s.name.split(' ')[0]} 👋</h2>
            <p className="muted">Ringkasan toko Anda saat ini.</p>
          </div>
          <Link className="btn btn-accent" to="/seller/jual">
            <Icon name="plus" /> Jual Barang
          </Link>
        </div>

        <div className="stat-grid">
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="package" /> Listing aktif
            </div>
            <div className="value">
              <CountUp to={stats.activeListings} />
            </div>
            <div className="small muted">{stats.totalListings} total</div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="eye" /> Total dilihat
            </div>
            <div className="value">
              <CountUp to={stats.totalViews} />
            </div>
            <div className="small muted">akumulasi listing</div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="handshake" /> Permintaan COD
            </div>
            <div className="value">
              <CountUp to={stats.pendingCodCount} />
            </div>
            <div className="small muted">menunggu respons</div>
          </SpotlightCard>
          <SpotlightCard className="stat">
            <div className="label">
              <Icon name="star" /> Rating
            </div>
            <div className="value">
              {stats.rating > 0 ? <CountUp to={stats.rating} decimals={1} /> : 'Baru'}
            </div>
            <div className="small muted">{stats.reviewCount} ulasan</div>
          </SpotlightCard>
        </div>

        <div className="grid" style={{ gridTemplateColumns: '1.4fr 1fr' }} id="dashGrid">
          <div className="card">
            <div className="card-title">
              <Icon name="bar-chart-3" /> Kunjungan per listing
            </div>
            {barItems.length ? (
              <div className="bar-chart">
                {barItems.map((p) => (
                  <div key={p.id} className="b" title={p.title}>
                    <small>{p.views}</small>
                    <span style={{ height: `${Math.max(8, (p.views / maxV) * 100)}%` }} />
                    <small>{p.title.slice(0, 6)}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted small mt-2">Belum ada listing untuk ditampilkan.</p>
            )}
          </div>

          <StarBorder color="#5B5BD6" speed="7s" innerClassName="card ai-card stack" style={{ background: '#D9D9F6' }}>
            <div className="card-title" style={{ color: 'var(--ai)' }}>
              <Icon name="sparkles" /> Insight AI Partner
            </div>
            <div className="stack" style={{ gap: 10 }}>
              {insights.map((ins, i) => (
                <p key={i} className="small">
                  {ins.text}
                </p>
              ))}
            </div>
          </StarBorder>
        </div>

        <div className="card">
          <div className="row between">
            <div className="card-title">
              <Icon name="handshake" /> Permintaan COD terbaru
            </div>
            <Link className="btn btn-ghost btn-sm" to="/seller/cod">
              Lihat semua <Icon name="arrow-right" />
            </Link>
          </div>
          {pendingCod.length ? (
            pendingCod.map((c) => <CodRow key={c.id} order={c} onRefresh={loadDashboard} />)
          ) : (
            <p className="muted mt-1">Tidak ada permintaan baru.</p>
          )}
        </div>
      </SellerShell>
    </GuardView>
  );
}
