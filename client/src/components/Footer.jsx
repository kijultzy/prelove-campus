import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';

export default function Footer() {
  const location = useLocation();
  const navigate = useNavigate();

  const scrollTo = (id) => {
    if (location.pathname !== '/') navigate('/');
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 120);
  };

  return (
    <footer className="footer" id="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="stack" style={{ gap: 10 }}>
            <Link className="logo" to="/">
              <span className="logo-mark">
                <Icon name="recycle" />
              </span>
              <span>
                Prelove<em>Campus</em>
              </span>
            </Link>
            <p className="muted small" style={{ maxWidth: 320 }}>
              Marketplace barang preloved khusus mahasiswa. Pakai lagi barang yang masih layak, hemat uang saku, kurangi sampah.
            </p>
          </div>
          <div>
            <h5>Jelajahi</h5>
            <ul>
              <li>
                <Link to="/katalog">Katalog</Link>
              </li>
              <li>
                <Link to="/katalog?cat=kost">Perlengkapan Kost</Link>
              </li>
              <li>
                <Link to="/katalog?cat=elektronik">Elektronik</Link>
              </li>
            </ul>
          </div>
          <div>
            <h5>Bantuan</h5>
            <ul>
              <li>
                <Link to="/pengaduan">Pusat Pengaduan</Link>
              </li>
              <li>
                <button type="button" className="link-btn" onClick={() => scrollTo('cara-kerja')}>
                  Cara Kerja
                </button>
              </li>
              <li>
                <button type="button" className="link-btn" onClick={() => scrollTo('meeting-point')}>
                  Meeting Point
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h5>Kontak</h5>
            <ul>
              <li className="muted">admin@prelovecampus.id</li>
              <li className="muted">Respons maks. 1×24 jam</li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Prelove Campus · Kelompok 7</span>
          <span>
            React + Vite + Express Edition ·{' '}
            <a href="/img/CREDITS.md" target="_blank" rel="noopener" style={{ textDecoration: 'underline' }}>
              Kredit foto
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
