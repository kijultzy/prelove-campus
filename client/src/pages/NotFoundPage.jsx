import { Link } from 'react-router-dom';
import { EmptyState } from '../components/Common.jsx';

export default function NotFoundPage() {
  return (
    <div className="container page">
      <EmptyState
        iconName="map"
        title="Halaman tidak ditemukan"
        text="Sepertinya tautan ini salah atau barangnya sudah dihapus."
        action={
          <Link className="btn btn-primary" to="/">
            Kembali ke beranda
          </Link>
        }
      />
    </div>
  );
}
