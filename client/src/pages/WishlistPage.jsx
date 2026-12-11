import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BuyerShell, EmptyState, GuardView, PageLoader, ProductCard } from '../components/Common.jsx';
import { Api } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

export default function WishlistPage() {
  const { user, setWishIds } = useApp();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!user || user.role !== 'buyer') return;
    let active = true;
    Api.getWishlist()
      .then((res) => {
        if (!active) return;
        setItems(res.items || []);
        setWishIds(res.ids || []);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => { active = false; };
  }, [user, setWishIds]);

  return (
    <GuardView role="buyer">
      <BuyerShell active="wishlist">
        {!items ? (
          <PageLoader />
        ) : (
          <>
            <div>
              <h2>Wishlist</h2>
              <p className="muted">
                {items.length} barang disimpan. Status stok diperbarui langsung dari database.
              </p>
            </div>
            {items.length ? (
              <div className="product-grid">
                {items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            ) : (
              <div className="card">
                <EmptyState
                  iconName="heart"
                  title="Wishlist masih kosong"
                  text="Tekan ikon hati di barang yang Anda suka untuk menyimpannya."
                  action={
                    <Link className="btn btn-primary" to="/katalog">
                      Jelajahi katalog
                    </Link>
                  }
                />
              </div>
            )}
          </>
        )}
      </BuyerShell>
    </GuardView>
  );
}
