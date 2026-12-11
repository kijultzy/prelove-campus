import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { BuyerShell, EmptyState, GuardView, PageLoader, StatusBadge } from '../components/Common.jsx';
import { CancelOrderModal, ChatSellerModal, RescheduleModal, ReviewOrderModal } from '../components/Modals.jsx';
import { Api } from '../lib/api.js';
import { catOf, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function OrdersPage() {
  const { user, setUser, openModal, showToast } = useApp();
  const [orders, setOrders] = useState(null);
  const [busyId, setBusyId] = useState('');

  const loadOrders = useCallback(() => {
    Api.getBuyerOrders()
      .then((res) => setOrders(res.orders || []))
      .catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    if (user?.role === 'buyer') loadOrders();
  }, [user, loadOrders]);

  const handleConfirmSchedule = async (id) => {
    setBusyId(id);
    try {
      await Api.confirmOrderSchedule(id);
      showToast('Jadwal COD baru disetujui', 'check-circle-2');
      loadOrders();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusyId('');
    }
  };

  const handleFinishOrder = async (id) => {
    setBusyId(id);
    try {
      const res = await Api.updateOrderStatus(id, 'Selesai');
      setUser((u) => (u ? { ...u, points: res.buyerPoints } : u));
      showToast(`Transaksi selesai · +${res.earnedPoints} poin`, 'gift');
      loadOrders();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    } finally {
      setBusyId('');
    }
  };

  return (
    <GuardView role="buyer">
      <BuyerShell active="pesanan">
        <div>
          <h2>Pesanan COD</h2>
          <p className="muted">Pantau jadwal temu, gunakan voucher, dan beri ulasan setelah transaksi selesai.</p>
        </div>

        {!orders ? (
          <PageLoader />
        ) : (
          <div className="card" style={{ padding: '6px 20px' }}>
            {orders.length ? (
              orders.map((o) => {
                const cashDue = o.finalPrice ?? Math.max(0, o.productPrice - (o.discountAmount || 0));
                const activeSchedule = ['Menunggu konfirmasi', 'Dijadwalkan'].includes(o.status);
                return (
                  <div key={o.id} className="cod-card">
                    <Link
                      to={`/produk/${o.product}`}
                      className="mini-thumb"
                      style={{ background: catOf(o.productCat).color, width: 64, height: 64 }}
                    >
                      {o.productPhoto ? (
                        <img src={o.productPhoto} alt={o.productTitle} />
                      ) : (
                        <Icon name={catOf(o.productCat).icon} />
                      )}
                    </Link>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row between wrap">
                        <strong>{o.productTitle}</strong>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="small muted mt-1">
                        Harga: {rp(o.productPrice)}
                        {o.discountAmount > 0 && (
                          <>
                            {' · '}
                            <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
                              Diskon {rp(o.discountAmount)} ({o.voucherCode})
                            </span>
                          </>
                        )}
                        {' · '}Penjual {o.sellerName}
                      </div>
                      <div className="small mt-1">
                        Bayar tunai saat COD: <strong style={{ color: 'var(--primary)' }}>{rp(cashDue)}</strong>
                      </div>
                      <div className="row wrap small mt-1" style={{ gap: 14 }}>
                        <span className="row" style={{ gap: 5 }}>
                          <Icon name="map-pin" /> {o.mp}
                        </span>
                        <span className="row" style={{ gap: 5 }}>
                          <Icon name="calendar" /> {o.time}
                        </span>
                      </div>

                      {o.note && (
                        <div className="small mt-1" style={{ background: 'var(--surface-2)', padding: '8px 10px', borderRadius: 8 }}>
                          <strong>Catatan Anda:</strong> “{o.note}”
                        </div>
                      )}
                      {o.sellerNote && (
                        <div className="small mt-1" style={{ background: 'var(--ai-50)', padding: '8px 10px', borderRadius: 8 }}>
                          <strong>Usulan penjual:</strong> “{o.sellerNote}”
                        </div>
                      )}
                      {o.cancelReason && (
                        <div
                          className="small mt-1"
                          style={{ background: 'var(--danger-50)', color: 'var(--danger)', padding: '8px 10px', borderRadius: 8 }}
                        >
                          <strong>Alasan pembatalan:</strong> {o.cancelReason}
                        </div>
                      )}

                      {o.status === 'Dijadwalkan' && o.handoverCode && (
                        <div className="notice notice-green small mt-2" style={{ padding: '10px 12px' }}>
                          <Icon name="key-round" />
                          <div>
                            <strong>
                              Kode Serah Terima COD:{' '}
                              <span style={{ fontSize: 16, letterSpacing: '.12em' }}>{o.handoverCode}</span>
                            </strong>
                            <div className="small muted">
                              Berikan kode ini ke penjual hanya setelah barang dicek &amp; dibayar.
                            </div>
                          </div>
                        </div>
                      )}

                      {o.rescheduleStatus === 'pending_buyer' && activeSchedule && (
                        <div className="notice notice-warn small mt-2">
                          <Icon name="calendar-clock" /> Penjual mengusulkan jadwal baru. Setujui atau ajukan waktu lain.
                        </div>
                      )}
                      {o.rescheduleStatus === 'pending_seller' && activeSchedule && (
                        <div className="small muted mt-1">
                          <Icon name="clock" /> Menunggu persetujuan jadwal baru dari penjual…
                        </div>
                      )}
                      {o.rescheduleStatus === 'accepted' && (
                        <div className="small mt-1" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                          <Icon name="check-circle-2" /> Jadwal COD telah disepakati bersama
                        </div>
                      )}

                      <div className="row wrap mt-2">
                        {o.rescheduleStatus === 'pending_buyer' && activeSchedule && (
                          <button
                            type="button"
                            className="btn btn-sm btn-accent"
                            disabled={busyId === o.id}
                            onClick={() => handleConfirmSchedule(o.id)}
                          >
                            <Icon name="check" /> Setujui Jadwal
                          </button>
                        )}
                        {o.status === 'Dijadwalkan' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={busyId === o.id}
                            onClick={() => handleFinishOrder(o.id)}
                          >
                            <Icon name="check" /> Barang sudah diterima
                          </button>
                        )}
                        {activeSchedule && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openModal(<RescheduleModal order={o} onDone={loadOrders} />)}
                            >
                              <Icon name="calendar-clock" /> Ubah jadwal
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() =>
                                openModal(
                                  <ChatSellerModal
                                    title={o.productTitle}
                                    price={o.productPrice}
                                    sellerName={o.sellerName}
                                    sellerWa={o.sellerWa || ''}
                                  />
                                )
                              }
                            >
                              <Icon name="message-circle" /> Chat
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost btn-danger"
                              onClick={() => openModal(<CancelOrderModal orderId={o.id} asSeller={false} onDone={loadOrders} />)}
                            >
                              Batalkan
                            </button>
                          </>
                        )}
                        {o.status === 'Selesai' && !o.reviewed && (
                          <button
                            type="button"
                            className="btn btn-sm btn-accent"
                            onClick={() => openModal(<ReviewOrderModal orderId={o.id} onDone={loadOrders} />)}
                          >
                            <Icon name="star" /> Beri ulasan
                          </button>
                        )}
                        {o.status === 'Selesai' && o.reviewed && (
                          <span className="small muted row" style={{ gap: 5 }}>
                            <Icon name="check-circle-2" /> Ulasan terkirim
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState
                iconName="receipt"
                title="Belum ada pesanan"
                text="Ajukan COD dari halaman barang untuk mulai bertransaksi."
                action={
                  <Link className="btn btn-primary" to="/katalog">
                    Cari barang
                  </Link>
                }
              />
            )}
          </div>
        )}
      </BuyerShell>
    </GuardView>
  );
}
