import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EmptyState, GuardView, PageLoader, StatusBadge } from '../components/Common.jsx';
import { AdminReportModal, AdminTicketReplyModal } from '../components/Modals.jsx';
import { CountUp, SpotlightCard } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { rp } from '../lib/config.js';
import { useApp } from '../context/AppContext.jsx';

export default function AdminPage() {
  const { user, openModal } = useApp();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const tab = searchParams.get('tab') === 'tickets' ? 'tickets' : 'reports';

  const loadOverview = useCallback(() => {
    Api.getAdminOverview()
      .then((res) => setData(res))
      .catch(() => setData({ error: true }));
  }, []);

  useEffect(() => {
    if (user?.isAdmin) loadOverview();
  }, [user, loadOverview]);

  return (
    <GuardView>
      {user && !user.isAdmin ? (
        <div className="container page">
          <div className="card">
            <EmptyState
              iconName="shield-alert"
              title="Akses Ditolak"
              text="Halaman ini hanya dapat diakses oleh administrator Prelove Campus."
              action={
                <Link className="btn btn-primary" to="/">
                  Kembali ke Beranda
                </Link>
              }
            />
          </div>
        </div>
      ) : !data ? (
        <PageLoader />
      ) : (
        <div className="container page stack" style={{ gap: 20 }}>
          <div className="row between wrap">
            <div>
              <h2>Panel Moderasi Admin</h2>
              <p className="muted">Pantau laporan iklan, tiket pengaduan mahasiswa, dan kesehatan marketplace.</p>
            </div>
            <span className="role-pill role-buyer">
              <Icon name="shield" /> Administrator
            </span>
          </div>

          <div className="stat-grid">
            <SpotlightCard className="stat">
              <div className="label">
                <Icon name="users" /> Mahasiswa
              </div>
              <div className="value">
                <CountUp to={data.stats?.totalUsers || 0} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="stat">
              <div className="label">
                <Icon name="package" /> Listing Aktif
              </div>
              <div className="value">
                <CountUp to={data.stats?.activeProducts || 0} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="stat">
              <div className="label">
                <Icon name="flag" /> Laporan Terbuka
              </div>
              <div className="value" style={{ color: data.stats?.openReports ? 'var(--danger)' : 'inherit' }}>
                <CountUp to={data.stats?.openReports || 0} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="stat">
              <div className="label">
                <Icon name="life-buoy" /> Tiket Terbuka
              </div>
              <div className="value" style={{ color: data.stats?.openTickets ? 'var(--accent)' : 'inherit' }}>
                <CountUp to={data.stats?.openTickets || 0} />
              </div>
            </SpotlightCard>
          </div>

          <div className="chips">
            <Link className={`chip ${tab === 'reports' ? 'active' : ''}`} to="/admin?tab=reports">
              Laporan Iklan ({(data.reports || []).length})
            </Link>
            <Link className={`chip ${tab === 'tickets' ? 'active' : ''}`} to="/admin?tab=tickets">
              Tiket Pengaduan ({(data.tickets || []).length})
            </Link>
          </div>

          {tab === 'reports' ? (
            <div className="card" style={{ padding: '6px 20px' }}>
              {(data.reports || []).length ? (
                data.reports.map((r) => (
                  <div key={r.id} className="cod-card">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row between wrap">
                        <strong>
                          {r.productTitle} ({rp(r.productPrice)})
                        </strong>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="small muted mt-1">
                        Alasan: <strong style={{ color: 'var(--danger)' }}>{r.reason}</strong> · Pelapor: {r.reporterName}{' '}
                        · Penjual: {r.sellerName}
                      </div>
                      {r.detail && <p className="small mt-1">“{r.detail}”</p>}
                      {r.adminNote && (
                        <div className="small muted mt-1">
                          <strong>Catatan Admin:</strong> {r.adminNote}
                        </div>
                      )}
                      <div className="small muted mt-1">{r.dateLabel}</div>
                      <div className="row wrap mt-2">
                        {!r.productDeleted ? (
                          <Link className="btn btn-sm" to={`/produk/${r.productId}`}>
                            Lihat Iklan
                          </Link>
                        ) : (
                          <span className="badge badge-danger">Iklan Sudah Diturunkan</span>
                        )}
                        {r.status === 'Ditinjau' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
                              onClick={() =>
                                openModal(
                                  <AdminReportModal reportId={r.id} action="takedown" onDone={loadOverview} />
                                )
                              }
                            >
                              <Icon name="trash-2" /> Turunkan Iklan
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() =>
                                openModal(
                                  <AdminReportModal reportId={r.id} action="dismiss" onDone={loadOverview} />
                                )
                              }
                            >
                              Tolak Laporan
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState
                  iconName="shield-check"
                  title="Tidak ada laporan iklan"
                  text="Semua listing saat ini aman."
                />
              )}
            </div>
          ) : (
            <div className="card" style={{ padding: '6px 20px' }}>
              {(data.tickets || []).length ? (
                data.tickets.map((t) => (
                  <div key={t.id} className="cod-card">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row between wrap">
                        <strong>
                          #{t.ticketNo} · {t.type}
                        </strong>
                        <StatusBadge status={t.status} />
                      </div>
                      <div className="small muted mt-1">
                        Dari: {t.userName} ({t.userEmail}){t.refTitle ? ` · Terkait: ${t.refTitle}` : ''}
                      </div>
                      <p className="small mt-1">{t.desc}</p>
                      {t.proofUrl && (
                        <div className="mt-1">
                          <a
                            href={t.proofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="small"
                            style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                          >
                            Lihat lampiran bukti
                          </a>
                        </div>
                      )}
                      {t.adminReply && (
                        <div className="notice notice-green small mt-2">
                          <Icon name="check-circle-2" />
                          <div>
                            <strong>Balasan Admin:</strong> {t.adminReply}
                          </div>
                        </div>
                      )}
                      <div className="small muted mt-1">{t.dateLabel}</div>
                      <div className="row wrap mt-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            openModal(
                              <AdminTicketReplyModal ticketId={t.id} ticketNo={t.ticketNo} onDone={loadOverview} />
                            )
                          }
                        >
                          <Icon name="reply" /> {t.adminReply ? 'Ubah Tanggapan' : 'Balas & Tindaklanjuti'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState
                  iconName="inbox"
                  title="Belum ada tiket pengaduan"
                  text="Belum ada keluhan yang dikirim mahasiswa."
                />
              )}
            </div>
          )}
        </div>
      )}
    </GuardView>
  );
}
