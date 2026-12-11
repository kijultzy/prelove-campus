import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EmptyState, GuardView, PageLoader, ProductVisual, SellerShell, StatusBadge } from '../components/Common.jsx';
import { DeleteListingModal } from '../components/Modals.jsx';
import { Api } from '../lib/api.js';
import { catOf, listingFee, priceVerdict, rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function SellerListingsPage() {
  const { user, openModal, showToast } = useApp();
  const [data, setData] = useState(null);

  const loadListings = useCallback(() => {
    Promise.all([Api.getSellerListings(), Api.getSellerPayments().catch(() => ({ payments: [] }))])
      .then(([lRes, pRes]) => setData({ listings: lRes.listings || [], payments: pRes.payments || [] }))
      .catch(() => setData({ listings: [], payments: [] }));
  }, []);

  useEffect(() => {
    if (user?.role === 'seller') loadListings();
  }, [user, loadListings]);

  const handleStatusChange = async (id, status) => {
    try {
      await Api.updateProductStatus(id, status);
      showToast(`Status diperbarui: ${status}`);
      loadListings();
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
      loadListings();
    }
  };

  return (
    <GuardView role="seller">
      <SellerShell active="seller/listing">
        {!data ? (
          <PageLoader />
        ) : (
          <>
            <div className="row between wrap">
              <div>
                <h2>Listing Saya</h2>
                <p className="muted">Perbarui status stok atau edit detail barang Anda.</p>
              </div>
              <Link className="btn btn-accent" to="/seller/jual">
                <Icon name="plus" /> Tambah barang
              </Link>
            </div>

            <div className="card" style={{ padding: 8 }}>
              {data.listings.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Barang</th>
                        <th>Harga</th>
                        <th>Kisaran AI</th>
                        <th>Status</th>
                        <th>Dilihat</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.listings.map((p) => {
                        const v = priceVerdict(p);
                        const locked = p.status === 'Terjual';
                        return (
                          <tr key={p.id}>
                            <td>
                              <Link className="row" to={`/produk/${p.id}`}>
                                <span className="mini-thumb" style={{ background: catOf(p.cat).color }}>
                                  <ProductVisual product={p} />
                                </span>
                                <span>
                                  <strong>{p.title}</strong>
                                  <div className="small muted">
                                    {p.posted} · biaya listing {Math.round(listingFee(p.price).rate * 100)}%
                                  </div>
                                </span>
                              </Link>
                            </td>
                            <td>
                              <strong>{rp(p.price)}</strong>
                            </td>
                            <td>
                              <span className="small">
                                {rp(p.aiMin)}–{rp(p.aiMax)}
                              </span>
                              <div>
                                <span className={`badge ${v.cls}`} style={{ marginTop: 4 }}>
                                  {v.label}
                                </span>
                              </div>
                            </td>
                            <td>
                              <select
                                className="select"
                                style={{ padding: '6px 10px', width: 'auto' }}
                                disabled={locked}
                                title={locked ? 'Barang sudah terjual' : undefined}
                                value={p.status}
                                onChange={(e) => handleStatusChange(p.id, e.target.value)}
                              >
                                {['Tersedia', 'Dipesan', 'Terjual'].map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                            <td>{p.views}</td>
                            <td>
                              <div className="row" style={{ gap: 4 }}>
                                {!locked && (
                                  <Link className="icon-btn" title="Edit" to={`/seller/edit/${p.id}`}>
                                    <Icon name="pencil" />
                                  </Link>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Hapus"
                                  onClick={() =>
                                    openModal(<DeleteListingModal productId={p.id} onDeleted={loadListings} />)
                                  }
                                >
                                  <Icon name="trash-2" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  iconName="package"
                  title="Belum ada listing"
                  text="Mulai jual barang menganggur Anda."
                  action={
                    <Link className="btn btn-accent" to="/seller/jual">
                      Jual barang
                    </Link>
                  }
                />
              )}
            </div>

            {data.payments.length > 0 && (
              <div className="card">
                <div className="card-title">
                  <Icon name="receipt" /> Riwayat Pembayaran Biaya Listing
                </div>
                <div className="table-wrap mt-2">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Barang</th>
                        <th>Metode</th>
                        <th>Referensi</th>
                        <th>Nominal</th>
                        <th>Tanggal</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.payments.map((pay) => (
                        <tr key={pay.id}>
                          <td>
                            <strong>{pay.productTitle || 'Listing dihapus'}</strong>
                            <div className="small muted">
                              {pay.note || 'Biaya listing'} ({Math.round((pay.rate || 0) * 100)}%)
                            </div>
                          </td>
                          <td>{pay.method}</td>
                          <td>
                            <code>{pay.paymentRef || pay.id}</code>
                          </td>
                          <td>
                            <strong>{rp(pay.amount)}</strong>
                          </td>
                          <td className="small muted">{pay.dateLabel}</td>
                          <td>
                            <StatusBadge status={pay.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </SellerShell>
    </GuardView>
  );
}
