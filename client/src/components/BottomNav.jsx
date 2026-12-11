import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useApp } from '../context/AppContext.jsx';

export default function BottomNav() {
  const { user } = useApp();
  const location = useLocation();
  const cur = location.pathname.replace(/^\/+|\/+$/g, '');
  const isSeller = user?.role === 'seller';

  let items;
  if (!user) {
    items = [
      ['', 'home', 'Beranda'],
      ['katalog', 'layout-grid', 'Katalog'],
      ['login', 'log-in', 'Masuk'],
    ];
  } else if (isSeller) {
    items = [
      ['seller', 'layout-dashboard', 'Dashboard'],
      ['seller/listing', 'package', 'Listing'],
      ['seller/jual', 'plus-circle', 'Jual'],
      ['seller/cod', 'handshake', 'COD'],
      ['profil', 'user', 'Akun'],
    ];
  } else {
    items = [
      ['', 'home', 'Beranda'],
      ['katalog', 'layout-grid', 'Katalog'],
      ['wishlist', 'heart', 'Wishlist'],
      ['pesanan', 'receipt', 'Pesanan'],
      ['profil', 'user', 'Akun'],
    ];
  }

  return (
    <nav className="bottom-nav" id="bottomNav">
      {items.map(([p, ic, label]) => (
        <Link key={p} to={`/${p}`} className={cur === p ? 'active' : ''}>
          <Icon name={ic} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
