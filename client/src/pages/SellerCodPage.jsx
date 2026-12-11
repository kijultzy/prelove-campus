import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EmptyState, GuardView, PageLoader, SellerShell, StatusBadge } from '../components/Common.jsx';
import { CancelOrderModal, RescheduleModal, SellerHandoverPinModal } from '../components/Modals.jsx';
import { Api } from '../lib/api.js';
import { catOf, rp, waLink } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export function CodRow({ order: c, onRefresh }) {
  const { openModal, showToast } = useApp();
  const [busy, setBusy] = useState(false);

  const cat = c.productCat || 'hobi';
  const title = c.productTitle || 'Barang';
  const price = c.productPrice || 0;
  const cashDue = c.finalPrice ?? Math.max(0, price - (c.discountAmount || 0));
  const buyer = c.buyerName || c.buyer || 'Pembeli';
  const activeSchedule = ['Menunggu konfirmasi', 'Dijadwalkan'].includes(c.status);

  const handleAction = async (status) => {
    setBusy(true);
    try {
      await Api.updateOrderStatus(c.id, status);
      const labels = {
        Dijadwalkan: 'COD diterima & dijadwalkan',
        Ditolak: 'Permintaan ditolak',
        Selesai: 'Transaksi selesai 🎉',
      };
      showToast(labels[status], status === 'Ditolak' ? 'x-circle' : 'check-circle-2');
      onRefresh?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSchedule = async () => {
    setBusy(true);
    try {
      await Api.confirmOrderSchedule(c.id);
      showToast('Jadwal COD baru disetujui', 'check-circle-2');
      onRefresh?.();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusy(false);
    }
  };

  const handleChatBuyer = () => {
    const msg = `Halo ${buyer}, terkait jadwal COD untuk "${title}" di Prelove Campus...`;
    const url = waLink(c.buyerWa || '', msg);
    if (!url) {
      showToast(`${buyer} belum mengisi nomor WhatsApp`, 'alert-circle');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="cod-card">
      <Link to={`/produk/${c.product}`} className="mini-thumb" style={{ background: catOf(cat).color }}>
        {c.productPhoto ? <img src={c.productPhoto} alt={title} /> : <Icon name={catOf(cat).icon} />}
      </Link>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row between wrap">
          <strong>{title}</strong>
          <StatusBadge status={c.status} />
        </div>
        <div className="small muted">
          Dari <strong style={{ color: 'var(--text)' }}>{buyer}</strong> · Harga: {rp(price)}
          {c.discountAmount > 0 && (
            <>
              {' · '}Terima tunai: <strong style={{ color: 'var(--primary)' }}>{rp(cashDue)}</strong> (+
              {rp(c.discountAmount)} subsidi voucher)
            </>
          )}
        </div>
        <div className="row wrap small mt-1" style={{ gap: 14 }}>
          <span className="row" style={{ gap: 5 }}>
            <Icon name="map-pin" /> {c.mp}
          </span>
          <span className="row" style={{ gap: 5 }}>
            <Icon name="calendar" /> {c.time}
          </span>
        </div>
        {c.note && (
          <div className="small mt-1" style={{ background: 'var(--surface-2)', padding: '8px 10px', borderRadius: 8 }}>
            <strong>Catatan pembeli:</strong> “{c.note}”
          </div>
        )}
        {c.sellerNote && (
          <div className="small mt-1" style={{ background: 'var(--ai-50)', padding: '8px 10px', borderRadius: 8 }}>
            <strong>Usulan Anda:</strong> “{c.sellerNote}”
          </div>
        )}
        {c.cancelReason && (
          <div
            className="small mt-1"
            style={{ background: 'var(--danger-50)', color: 'var(--danger)', padding: '8px 10px', borderRadius: 8 }}
          >
            <strong>Alasan pembatalan:</strong> {c.cancelReason}
          </div>
        )}
        {c.rescheduleStatus === 'pending_seller' && activeSchedule && (
          <div className="notice notice-warn small mt-2">
            <Icon name="calendar-clock" /> Pembeli mengusulkan jadwal baru. Setujui atau usulkan waktu lain.
          </div>
        )}
        {c.rescheduleStatus === 'pending_buyer' && activeSchedule && (
          <div className="small muted mt-1">
            <Icon name="clock" /> Menunggu konfirmasi jadwal baru dari pembeli…
          </div>
        )}
        {c.rescheduleStatus === 'accepted' && (
          <div className="small mt-1" style={{ color: 'var(--primary)', fontWeight: 600 }}>
            <Icon name="check-circle-2" /> Jadwal COD disepakati bersama
          </div>
        )}

        <div className="row wrap mt-2">
          {c.rescheduleStatus === 'pending_seller' && activeSchedule && (
            <button type="button" className="btn btn-sm btn-accent" disabled={busy} onClick={handleConfirmSchedule}>
              <Icon name="check" /> Setujui Jadwal
            </button>
          )}
          {c.status === 'Menunggu konfirmasi' && (
            <>
              <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => handleAction('Dijadwalkan')}>
                <Icon name="check" /> Terima
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openModal(<RescheduleModal order={c} onDone={onRefresh} />)}
              >
                <Icon name="calendar-clock" /> Usulkan waktu lain
              </button>
              <button type="button" className="btn btn-sm btn-ghost btn-danger" disabled={busy} onClick={() => handleAction('Ditolak')}>
                Tolak
              </button>
            </>
          )}
          {c.status === 'Dijadwalkan' && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => openModal(<SellerHandoverPinModal orderId={c.id} onDone={onRefresh} />)}
              >
                <Icon name="package-check" /> Tandai selesai
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openModal(<RescheduleModal order={c} onDone={onRefresh} />)}
              >
                <Icon name="calendar-clock" /> Ubah jadwal
              </button>
              <button type="button" className="btn btn-sm" onClick={handleChatBuyer}>
                <Icon name="message-circle" /> Chat pembeli
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost btn-danger"
                onClick={() => openModal(<CancelOrderModal orderId={c.id} asSeller={true} onDone={onRefresh} />)}
              >
                Batalkan COD
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const COD_TABS = [
  ['Menunggu konfirmasi', 'Menunggu'],
  ['Dijadwalkan', 'Dijadwalkan'],
  ['Selesai', 'Selesai'],
  ['Ditolak', 'Ditolak'],
  ['Dibatalkan', 'Dibatalkan'],
];

export default function SellerCodPage() {
  const { user } = useApp();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState(null);
  const tab = searchParams.get('tab') || 'Menunggu konfirmasi';

  const loadOrders = useCallback(() => {
    Api.getSellerOrders()
      .then((res) => setOrders(res.orders || []))
      .catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    if (user?.role === 'seller') loadOrders();
  }, [user, loadOrders]);

  const pendingCount = orders ? orders.filter((c) => c.status === 'Menunggu konfirmasi').length : 0;
  const list = orders ? orders.filter((c) => c.status === tab) : [];
  const activeTabLabel = COD_TABS.find((t) => t[0] === tab)?.[1] || tab;

  return (
    <GuardView role="seller">
      <SellerShell active="seller/cod" pendingCount={pendingCount}>
        {!orders ? (
          <PageLoader />
        ) : (
          <>
            <div>
              <h2>Permintaan COD</h2>
              <p className="muted">Konfirmasi jadwal temu dengan pembeli di meeting point kampus.</p>
            </div>
            <div className="chips">
              {COD_TABS.map(([val, lbl]) => (
                <Link
                  key={val}
                  className={`chip ${val === tab ? 'active' : ''}`}
                  to={`/seller/cod?tab=${encodeURIComponent(val)}`}
                >
                  {lbl} ({orders.filter((c) => c.status === val).length})
                </Link>
              ))}
            </div>
            <div className="card" style={{ padding: '6px 20px' }}>
              {list.length ? (
                list.map((c) => <CodRow key={c.id} order={c} onRefresh={loadOrders} />)
              ) : (
                <EmptyState
                  iconName="inbox"
                  title="Kosong"
                  text={`Tidak ada permintaan berstatus “${activeTabLabel}”.`}
                />
              )}
            </div>
          </>
        )}
      </SellerShell>
    </GuardView>
  );
}
