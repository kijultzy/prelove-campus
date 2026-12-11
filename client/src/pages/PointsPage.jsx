import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { BuyerShell, GuardView, PageLoader, StatusBadge } from '../components/Common.jsx';
import { VoucherSuccessModal } from '../components/Modals.jsx';
import { Aurora, CountUp, SpotlightCard } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

const TIERS = [
  [50, 5000],
  [100, 12000],
  [200, 25000],
];

export default function PointsPage() {
  const { user, setUser, openModal, showToast } = useApp();
  const [data, setData] = useState(null);
  const [busyCost, setBusyCost] = useState(0);

  const loadPoints = useCallback(() => {
    Api.getPoints()
      .then((res) => {
        setData(res);
        setUser((u) => (u ? { ...u, points: res.balance } : u));
      })
      .catch(() => setData({ balance: 0, history: [], vouchers: [] }));
  }, [setUser]);

  useEffect(() => {
    if (user?.role === 'buyer') loadPoints();
  }, [user, loadPoints]);

  const handleRedeem = async (cost, value) => {
    setBusyCost(cost);
    try {
      const { voucher, balance } = await Api.redeemPoints(cost);
      setUser((u) => (u ? { ...u, points: balance } : u));
      openModal(<VoucherSuccessModal voucher={voucher} value={value} />);
      loadPoints();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusyCost(0);
    }
  };

  if (user?.role === 'buyer' && !data) {
    return (
      <GuardView role="buyer">
        <BuyerShell active="poin">
          <PageLoader />
        </BuyerShell>
      </GuardView>
    );
  }

  const balance = data?.balance || 0;
  const history = data?.history || [];
  const vouchers = data?.vouchers || [];
  const next = TIERS.find(([t]) => t > balance) || TIERS[2];

  return (
    <GuardView role="buyer">
      <BuyerShell active="poin">
        <div className="points-hero">
          <Aurora variant="dark" />
          <div>
            <div className="small" style={{ opacity: 0.85 }}>
              Poin Anda
            </div>
            <div className="big">
              <CountUp to={balance} duration={1} />
            </div>
            <div className="small mt-1" style={{ opacity: 0.85 }}>
              {balance >= next[0]
                ? 'Bisa ditukar sekarang!'
                : `${next[0] - balance} poin lagi untuk voucher ${rp(next[1])}`}
            </div>
            <div className="progress" style={{ width: 240 }}>
              <span style={{ width: `${Math.min(100, (balance / next[0]) * 100)}%` }} />
            </div>
          </div>
          <div className="small" style={{ maxWidth: 280, opacity: 0.9 }}>
            <Icon name="info" /> Dapat <strong>1 poin setiap Rp1.000</strong> pembelian yang selesai, +5 poin tiap ulasan. Tukarkan menjadi voucher COD.
          </div>
        </div>

        <div>
          <h3>Tukar poin</h3>
        </div>

        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))' }}>
          {TIERS.map(([t, v]) => (
            <SpotlightCard key={t} className="voucher">
              <div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>Diskon {rp(v)}</div>
                <div className="small muted">{t} poin · berlaku 30 hari</div>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${balance >= t ? 'btn-primary' : ''}`}
                disabled={balance < t || busyCost === t}
                onClick={() => handleRedeem(t, v)}
              >
                {busyCost === t ? 'Menukar…' : 'Tukar'}
              </button>
            </SpotlightCard>
          ))}
        </div>

        {vouchers.length > 0 && (
          <div className="card">
            <div className="card-title">
              <Icon name="ticket" /> Voucher Saya
            </div>
            <div className="stack mt-2">
              {vouchers.map((v) => (
                <div key={v.code} className="voucher">
                  <div>
                    <div style={{ fontWeight: 800, letterSpacing: '.08em', color: 'var(--primary)' }}>
                      {v.code}
                    </div>
                    <div className="small muted">
                      Diskon {rp(v.value)} · Berlaku s.d. {v.expiresLabel}
                    </div>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-title">
            <Icon name="history" /> Riwayat poin
          </div>
          {history.length ? (
            <table className="spec-table mt-1">
              <tbody>
                {history.map((h, i) => (
                  <tr key={h.id || i}>
                    <td style={{ width: 'auto', color: 'var(--text)' }}>
                      {h.title}
                      <div className="small muted">{h.date}</div>
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: h.delta >= 0 ? 'var(--primary)' : 'var(--danger)',
                      }}
                    >
                      {h.delta >= 0 ? '+' + h.delta : h.delta}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted mt-2">Belum ada riwayat poin.</p>
          )}
        </div>
      </BuyerShell>
    </GuardView>
  );
}
