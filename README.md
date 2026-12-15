# Prelove Campus — Full-Stack End-to-End Marketplace

Marketplace barang preloved khusus mahasiswa Telkom University. Versi ini adalah **implementasi full-stack end-to-end** dengan frontend **React + Vite + React Bits (`motion/react` + `lucide-react`)** dan backend **Node.js + Express + SQLite** (`node:sqlite`), autentikasi JWT, verifikasi OTP email kampus, upload multi-foto, alur transaksi COD terpadu antara pembeli & penjual, ulasan nyata, poin & voucher, serta AI Partner berbasis data pasar.

> Repo awal prototipe UI: `iamfikrizein/prelove-campus` — dikembangkan lanjut di repo ini agar seluruh alur berjalan penuh end-to-end lintas pengguna.

---

## Perbaikan & Fitur yang Ditambahkan agar End-to-End

1. **Backend REST API & Database SQLite (`server/`)**
   - Skema relasional lengkap (`users`, `otp_codes`, `products`, `product_photos`, `listing_payments`, `orders`, `reviews`, `wishlists`, `points_history`, `vouchers`, `tickets`, `reports`, `notifications`).
   - Seeder idempoten (`server/seed.js`) untuk akun demo, 16 produk awal, ulasan, dan jadwal COD contoh.
2. **Autentikasi Nyata, Validasi Email Kampus, OTP, & Reset Kata Sandi**
   - Hash kata sandi dengan `bcryptjs` dan sesi `JWT` (`Authorization: Bearer`).
   - Regex domain email kampus ketat (`@([a-z0-9-]+\.)?telkomuniversity.ac.id`), menolak domain palsu seperti `eviltelkomuniversity.ac.id`.
   - Verifikasi OTP 6 digit acak dengan masa berlaku 10 menit (via SMTP Nodemailer jika dikonfigurasi, atau mode dev lokal di server log).
   - Alur **Lupa Kata Sandi** 2 langkah dengan OTP dan pembaruan password di database.
   - Isolasi data akun baru: pengguna baru tidak lagi mewarisi listing, pesanan, atau notifikasi milik akun demo `s1`.
3. **CRUD Produk, Upload Multi-Foto, Edit Listing, & AI Partner Berbasis Database**
   - Upload hingga 4 foto asli (`multipart/form-data` via Multer v2 ke `uploads/products/`), galeri multi-foto di detail produk, dan tombol hapus foto di form jual/edit.
   - Fitur **Edit Listing** nyata (`#/seller/edit/:id` → `PUT /api/products/:id`).
   - Pembayaran biaya listing (5%–7%) dicatat ke tabel `listing_payments`.
   - Estimator AI Partner (`POST /api/ai/estimate`) dan Insight Penjual dihitung dari data pembanding dan statistik nyata di database.
4. **Alur COD Pembeli ↔ Penjual Terpadu, Ulasan, Poin & Voucher**
   - Satu tabel `orders` menghubungkan pengajuan pembeli dan dashboard penjual secara sinkron.
   - Penjual dapat **Terima** (`Dijadwalkan`, otomatis mengubah status stok menjadi `Dipesan`), **Usulkan Waktu Lain** (tersimpan di DB), **Tolak**, atau **Selesai**.
   - Transaksi **Selesai** otomatis mengubah stok barang menjadi `Terjual` dan menambah poin loyalitas pembeli.
   - Ulasan pembeli tersimpan ke database, memperbarui rating & distribusi bintang penjual secara dinamis, dan memberi +5 poin.
   - Penukaran poin menghasilkan **Voucher aktif** yang tersimpan dan bisa dipilih langsung saat mengajukan COD.
5. **Keamanan Produksi, Validasi Ketat, & Siap Render.com (Tahap 1)**
   - Rate limiter terstruktur (`auth`, `OTP`, `login`, write APIs), header keamanan HTTP/CSP (`server/middleware/security.js`), dan guard secret JWT produksi.
   - Verifikasi magic bytes foto yang diunggah (PNG/JPEG/WebP), ukuran ketat, serta pembersihan file gagal.
   - Blueprint siap deploy ke **Render.com** via `render.yaml` & `.env.example` dengan persistent disk untuk SQLite & `uploads/`.
6. **Integritas Transaksi COD & Pembayaran Listing (Tahap 2)**
   - Soft-delete produk agar riwayat pesanan tetap aman, snapshot `agreed_price`, pembatalan berserta alasan, dan PIN serah terima COD 4 digit (`handover_code`).
   - Penolakan otomatis permintaan COD kompetitor saat salah satu diterima, jadwal ulang 2 arah (`confirm-schedule`), serta top-up selisih biaya listing (`402 topUpRequired`) saat harga dinaikkan.
7. **Performa Query, Pencarian Cerdas, & Panel Admin Moderasi (Tahap 3)**
   - Batch SQL hydration (`hydrateProducts`), 11 indeks database, paginasi katalog (`limit`/`page`/`hasMore`), parser titik harga & guard rentang terbalik, deduplikasi view 15 menit, auto-expire voucher, dan panel **Admin Moderasi** (`#/admin`).
8. **Poles UX User Awam & Keandalan Frontend (Tahap 4)**
   - Statistik nyata beranda (`GET /api/stats`), Hero card dapat diklik, lightbox galeri foto penuh (`Escape`/panah), dan kolom **Diskusi & Tanya Penjual** (`POST /api/products/:id/comments`).
   - Eye-toggle kata sandi, **Ubah Kata Sandi** di profil (`POST /api/auth/change-password`), opsi angkatan `2018–2026`, paste OTP 6 digit + persistensi `sessionStorage`, lonceng notifikasi mobile dengan deep-link, WA wajib saat jual barang, serta guard anti-double-submit (`withBusy`).

9. **Migrasi Frontend React + Vite + Animasi React Bits**
   - Frontend SPA berbasis **React 19 + Vite + React Router (`HashRouter`)** di folder `client/` yang di-bundle ke `dist/` dan dilayani langsung oleh Express.
   - Integrasi 10+ komponen animasi **React Bits (`https://reactbits.dev/`)** menggunakan `motion/react`, `lucide-react`, HTML5 Canvas, dan CSS GPU-composited (`ClickSpark`, `Aurora`, `BlurText`, `GradientText`, `ShinyText`, `CountUp`, `TiltedCard`, `SpotlightCard`, `AnimatedContent`, `Magnet`, dan `StarBorder`).

---

## Deployment Produksi (VPS Ubuntu + Nginx)

Aplikasi live aktif di **https://prelovecampus.kijul.tech** pada VPS Ubuntu 24.04 LTS (region Southeast Asia) di balik reverse proxy **Nginx** (HTTPS). Database SQLite (`./data/prelove.db`) dan unggahan foto (`./uploads/`) tersimpan persisten di disk server.

*(Opsional: repositori ini juga tetap menyertakan `render.yaml` bila ingin men-deploy ke platform PaaS lain).*

### Mengaktifkan Pengiriman OTP Asli ke Email Kampus (HTTPS)
Untuk pengiriman email OTP yang cepat dan andal melalui HTTPS (`port 443`) tanpa bergantung pada port SMTP (`25`, `465`, `587`):
1. Buka [docs/google-apps-script-otp.gs](docs/google-apps-script-otp.gs) dan deploy ke `script.google.com` sebagai Web App (`Execute as: Me`, `Who has access: Anyone`).
2. Tambahkan Environment Variables di `.env` server:
   - `GAS_MAIL_WEBHOOK_URL` = URL Web App `/exec`
   - `GAS_MAIL_SECRET` = `SECRET_TOKEN` yang kamu pasang di skrip
   - `ALLOW_DEV_OTP` = `false` (agar OTP hanya dikirim ke email, tidak tampil di UI web)

---

## Menjalankan Secara Lokal

Prasyarat: **Node.js >= 22.5.0** (menggunakan modul bawaan `node:sqlite`).

```bash
npm install
cp .env.example .env
npm run build
npm start
```

Untuk mode development terpisah (Vite HMR pada port `5174` dengan proxy ke backend `5173`):
```bash
npm run dev        # backend API & SQLite (:5173)
npm run dev:client # React Vite dev server (:5174)
```

Buka **http://localhost:5173** di browser.  
Database SQLite (`./data/prelove.db`) akan dibuat dan di-seed otomatis saat server pertama kali dijalankan.

### Menjalankan Tes End-to-End (5 Suite)

```bash
npm test
```

### Akun Demo (hasil seed)
- **Pembeli Demo**: `raditya@student.telkomuniversity.ac.id` / `password123` (atau klik **Demo Pembeli** di `#/login`)
- **Penjual Demo**: `alifmaulana@student.telkomuniversity.ac.id` / `password123` (atau klik **Demo Penjual** di `#/login`)
- **Admin Moderasi Demo**: `admin@telkomuniversity.ac.id` / `admin12345` (atau klik **Demo Admin Moderasi** di `#/login`)

---

## Ringkasan API Endpoints

| Modul | Endpoint | Keterangan |
|---|---|---|
| Auth & Stats | `GET /api/stats`, `POST /api/auth/register`, `verify-otp`, `resend-otp`, `login`, `demo`, `forgot-password`, `reset-password`, `change-password` | Statistik pasar nyata, JWT, OTP 6 digit, reset & ubah sandi |
| Profil | `GET /api/auth/me`, `PATCH /api/auth/role`, `PATCH /api/auth/profile` | Sesi, ganti mode Pembeli/Penjual, edit profil |
| Produk & Q&A | `GET /api/products`, `GET/POST/PUT/PATCH/DELETE /api/products/*`, `POST /api/products/:id/report`, `POST /api/products/:id/comments` | Katalog terpaginasi, detail, upload foto, edit, hapus, lapor, diskusi |
| AI Partner | `POST /api/ai/estimate` | Estimasi harga wajar dari data pasar SQLite |
| Toko & Seller | `GET /api/sellers/:id`, `GET /api/seller/dashboard`, `GET /api/seller/listings`, `GET /api/seller/payments` | Profil toko publik, statistik seller, & riwayat biaya listing |
| Order COD | `POST /api/orders`, `GET /api/orders/buyer`, `GET /api/orders/seller`, `PATCH /api/orders/:id/status`, `PATCH /api/orders/:id/reschedule`, `POST /api/orders/:id/confirm-schedule`, `POST /api/orders/:id/review` | Siklus lengkap COD, PIN serah terima, reschedule 2 arah, & ulasan |
| Admin | `GET /api/admin/overview`, `PATCH /api/admin/reports/:id`, `PATCH /api/admin/tickets/:id` | Panel moderasi laporan & tanggapan tiket pengaduan |
| Wishlist | `GET /api/wishlist`, `POST /api/wishlist/:productId`, `DELETE /api/wishlist/:productId` | Wishlist per pengguna |
| Poin & Voucher | `GET /api/points`, `POST /api/points/redeem` | Saldo, riwayat poin, & voucher COD (auto-expire) |
| Tiket & Notif | `GET /api/tickets`, `POST /api/tickets`, `GET /api/notifications`, `PATCH /api/notifications/read` | Pengaduan dengan lampiran & notifikasi real-time DB |
