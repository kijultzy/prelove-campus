import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext.jsx';
import { ClickSpark } from './components/reactbits/index.js';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import StorePage from './pages/StorePage.jsx';
import WishlistPage from './pages/WishlistPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import PointsPage from './pages/PointsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ComplaintPage from './pages/ComplaintPage.jsx';
import SellerDashboardPage from './pages/SellerDashboardPage.jsx';
import SellerListingsPage from './pages/SellerListingsPage.jsx';
import SellFormPage from './pages/SellFormPage.jsx';
import SellerCodPage from './pages/SellerCodPage.jsx';
import SellerReviewsPage from './pages/SellerReviewsPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <ClickSpark sparkColor="#1F6F4A" sparkSize={9} sparkRadius={17} sparkCount={8} duration={380}>
      <HashRouter>
        <AppProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/daftar" element={<RegisterPage />} />
              <Route path="/katalog" element={<CatalogPage />} />
              <Route path="/produk/:id" element={<ProductDetailPage />} />
              <Route path="/toko/:id" element={<StorePage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/pesanan" element={<OrdersPage />} />
              <Route path="/poin" element={<PointsPage />} />
              <Route path="/profil" element={<ProfilePage />} />
              <Route path="/pengaduan" element={<ComplaintPage />} />
              <Route path="/seller" element={<SellerDashboardPage />} />
              <Route path="/seller/listing" element={<SellerListingsPage />} />
              <Route path="/seller/jual" element={<SellFormPage />} />
              <Route path="/seller/edit/:id" element={<SellFormPage />} />
              <Route path="/seller/cod" element={<SellerCodPage />} />
              <Route path="/seller/ulasan" element={<SellerReviewsPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Layout>
        </AppProvider>
      </HashRouter>
    </ClickSpark>
  );
}
