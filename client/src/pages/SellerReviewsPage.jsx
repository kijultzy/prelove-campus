import { useEffect, useState } from 'react';
import { GuardView, PageLoader, SellerShell, Stars } from '../components/Common.jsx';
import { Api } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

export default function SellerReviewsPage() {
  const { user } = useApp();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (user?.role !== 'seller') return;
    Api.getSellerDashboard()
      .then((res) => setData(res))
      .catch(() => setData({ seller: user, reviews: [], distribution: [] }));
  }, [user]);

  const s = data?.seller || user || { rating: 0, reviews: 0 };
  const reviews = data?.reviews || [];
  const distribution = data?.distribution || [];
  const total = Math.max(1, reviews.length);

  return (
    <GuardView role="seller">
      <SellerShell active="seller/ulasan">
        {!data ? (
          <PageLoader />
        ) : (
          <>
            <div>
              <h2>Ulasan</h2>
              <p className="muted">Reputasi Anda di komunitas kampus.</p>
            </div>
            <div className="card row wrap" style={{ gap: 32 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 44, fontWeight: 800 }}>
                  {s.rating > 0 ? s.rating.toFixed(1) : 'Baru'}
                </div>
                <Stars rating={s.rating} count={s.reviews} />
              </div>
              <div style={{ flex: 1, minWidth: 220, gap: 6 }} className="stack">
                {distribution.map(({ stars: n, count: c }) => (
                  <div key={n} className="row small">
                    <span style={{ width: 12 }}>{n}</span>
                    <div
                      style={{
                        flex: 1,
                        height: 8,
                        background: 'var(--surface-2)',
                        borderRadius: 99,
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        style={{
                          display: 'block',
                          height: '100%',
                          width: `${(c / total) * 100}%`,
                          background: 'var(--star)',
                        }}
                      />
                    </div>
                    <span className="muted" style={{ width: 20 }}>
                      {c}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              {reviews.length ? (
                reviews.map((r) => (
                  <div key={r.id} className="review">
                    <div className="row between">
                      <strong>{r.from}</strong>
                      <span className="small muted">{r.date}</span>
                    </div>
                    <div className="row wrap mt-1" style={{ gap: 8 }}>
                      <Stars rating={r.rating} />
                      {r.productTitle && <span className="small muted">· Barang: {r.productTitle}</span>}
                    </div>
                    <p className="mt-1">{r.text}</p>
                  </div>
                ))
              ) : (
                <p className="muted">Belum ada ulasan dari pembeli.</p>
              )}
            </div>
          </>
        )}
      </SellerShell>
    </GuardView>
  );
}
