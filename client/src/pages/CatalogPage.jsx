import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EmptyState, PageLoader, ProductCard } from '../components/Common.jsx';
import { AnimatedContent } from '../components/reactbits/index.js';
import { Api } from '../lib/api.js';
import { CATEGORIES, CONDITIONS, MEETING_POINTS, catOf, rp } from '../lib/config.js';

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const q = searchParams.get('q') || '';
  const cat = searchParams.get('cat') || '';
  const conds = searchParams.getAll('cond');
  const mp = searchParams.get('mp') || '';
  const minStr = searchParams.get('min') || '';
  const maxStr = searchParams.get('max') || '';
  const min = Number(String(minStr).replace(/\D/g, '')) || 0;
  const max = Number(String(maxStr).replace(/\D/g, '')) || 0;
  const sort = searchParams.get('sort') || 'rel';
  const showAll = searchParams.get('all') === '1';
  const fair = searchParams.get('fair') === '1';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  const [minDraft, setMinDraft] = useState(min ? String(min) : '');
  const [maxDraft, setMaxDraft] = useState(max ? String(max) : '');

  useEffect(() => {
    setMinDraft(min ? String(min) : '');
    setMaxDraft(max ? String(max) : '');
  }, [min, max]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const apiParams = new URLSearchParams(searchParams.toString());
    apiParams.set('page', String(page));
    apiParams.set('limit', '12');

    Api.listProducts(apiParams.toString())
      .then((res) => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [searchParams, page]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, String(value));
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const toggleMulti = (key, value, checked) => {
    const next = new URLSearchParams(searchParams.toString());
    const vals = next.getAll(key).filter((v) => v !== value);
    if (checked) vals.push(value);
    next.delete(key);
    next.delete('page');
    vals.forEach((v) => next.append(key, v));
    setSearchParams(next);
  };

  const swapPriceRange = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('min', String(max));
    next.set('max', String(min));
    next.delete('page');
    setSearchParams(next);
  };

  const resetFilters = () => setSearchParams(new URLSearchParams());

  if (loading && !data) return <PageLoader />;

  const list = data?.products || [];
  const total = data?.total ?? list.length;
  const totalPages = data?.totalPages || 1;
  const priceRangeInvalid = Boolean(data?.priceRangeInvalid);
  const title = cat ? catOf(cat).name : q ? `Hasil untuk “${q}”` : 'Semua Barang';

  return (
    <div className="container page">
      <div className="breadcrumb">
        <Link to="/">Beranda</Link>
        <Icon name="chevron-right" />
        <span>Katalog</span>
      </div>

      <div className="catalog">
        <aside className={`filters card ${filtersOpen ? 'open' : ''}`} id="filters">
          <div className="filter-group">
            <h4>Kategori</h4>
            <label className="filter-opt">
              <input type="radio" name="cat" checked={!cat} onChange={() => setParam('cat', '')} /> Semua
            </label>
            {CATEGORIES.map((c) => (
              <label key={c.id} className="filter-opt">
                <input
                  type="radio"
                  name="cat"
                  checked={cat === c.id}
                  onChange={() => setParam('cat', c.id)}
                />{' '}
                {c.name}
              </label>
            ))}
          </div>

          <div className="filter-group">
            <h4>Kondisi</h4>
            {CONDITIONS.map((c) => (
              <label key={c} className="filter-opt">
                <input
                  type="checkbox"
                  checked={conds.includes(c)}
                  onChange={(e) => toggleMulti('cond', c, e.target.checked)}
                />{' '}
                {c}
              </label>
            ))}
          </div>

          <div className="filter-group">
            <h4>Harga</h4>
            <div className="price-row">
              <input
                className="input"
                placeholder="Min"
                inputMode="numeric"
                value={minDraft}
                onChange={(e) => setMinDraft(e.target.value)}
                onBlur={() => setParam('min', minDraft.replace(/\D/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Enter') setParam('min', minDraft.replace(/\D/g, '')); }}
              />
              <input
                className="input"
                placeholder="Maks"
                inputMode="numeric"
                value={maxDraft}
                onChange={(e) => setMaxDraft(e.target.value)}
                onBlur={() => setParam('max', maxDraft.replace(/\D/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Enter') setParam('max', maxDraft.replace(/\D/g, '')); }}
              />
            </div>
            <label className="filter-opt mt-1">
              <input
                type="checkbox"
                checked={fair}
                onChange={(e) => setParam('fair', e.target.checked ? '1' : '')}
              />{' '}
              <span className="row" style={{ gap: 5 }}>
                <Icon name="sparkles" /> Harga wajar (AI)
              </span>
            </label>
          </div>

          <div className="filter-group">
            <h4>Meeting point</h4>
            <select className="select" value={mp} onChange={(e) => setParam('mp', e.target.value)}>
              <option value="">Semua lokasi</option>
              {MEETING_POINTS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <h4>Status stok</h4>
            <label className="filter-opt">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setParam('all', e.target.checked ? '1' : '')}
              />{' '}
              Tampilkan yang sudah terjual
            </label>
          </div>

          <button type="button" className="btn btn-sm" onClick={resetFilters}>
            <Icon name="rotate-ccw" /> Reset filter
          </button>
        </aside>

        <div>
          <div className="toolbar">
            <div>
              <h2 style={{ fontSize: 22 }}>{title}</h2>
              <span className="muted small">{total} barang ditemukan</span>
            </div>
            <div className="row">
              <button type="button" className="btn btn-sm filter-toggle" onClick={() => setFiltersOpen((o) => !o)}>
                <Icon name="sliders-horizontal" /> Filter
              </button>
              <select
                className="select"
                style={{ width: 'auto', padding: '8px 12px' }}
                value={sort}
                onChange={(e) => setParam('sort', e.target.value)}
              >
                {[
                  ['rel', 'Paling relevan'],
                  ['new', 'Terbaru'],
                  ['low', 'Harga terendah'],
                  ['high', 'Harga tertinggi'],
                  ['rating', 'Rating penjual'],
                ].map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="chips" style={{ marginBottom: 16 }}>
            <button type="button" className={`chip ${!cat ? 'active' : ''}`} onClick={() => setParam('cat', '')}>
              Semua
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chip ${cat === c.id ? 'active' : ''}`}
                onClick={() => setParam('cat', c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>

          {priceRangeInvalid ? (
            <div className="card">
              <EmptyState
                iconName="alert-circle"
                title="Rentang harga terbalik"
                text={`Harga minimum (${rp(min)}) lebih besar dari maksimum (${rp(max)}).`}
                action={
                  <button type="button" className="btn btn-primary" onClick={swapPriceRange}>
                    Tukar Min ↔ Maks
                  </button>
                }
              />
            </div>
          ) : list.length ? (
            <div className="product-grid" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
              {list.map((p, idx) => (
                <AnimatedContent key={p.id} delay={(idx % 4) * 0.04} distance={14} style={{ height: '100%' }}>
                  <ProductCard product={p} />
                </AnimatedContent>
              ))}
            </div>
          ) : (
            <div className="card">
              <EmptyState
                iconName="search-x"
                title="Barang belum ditemukan"
                text="Coba kata kunci lain atau longgarkan filter. Barang baru diunggah setiap hari!"
                action={
                  <button type="button" className="btn" onClick={resetFilters}>
                    Reset filter
                  </button>
                }
              />
            </div>
          )}

          {totalPages > 1 && (
            <div className="row between mt-4">
              <button
                type="button"
                className="btn btn-sm"
                disabled={page <= 1}
                onClick={() => setParam('page', page - 1)}
              >
                <Icon name="chevron-left" /> Sebelumnya
              </button>
              <span className="small muted">
                Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={page >= totalPages}
                onClick={() => setParam('page', page + 1)}
              >
                Berikutnya <Icon name="chevron-right" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
