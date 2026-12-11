# Prelove Campus — Full-Stack End-to-End Marketplace

Marketplace barang preloved khusus mahasiswa Telkom University. Versi ini adalah **implementasi full-stack end-to-end** dengan backend **Node.js + Express + SQLite** (`node:sqlite`), autentikasi JWT, verifikasi OTP email kampus, upload multi-foto, alur transaksi COD terpadu antara pembeli & penjual, ulasan nyata, poin & voucher, serta AI Partner berbasis data pasar.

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
5. **Pengaduan, Laporan Iklan, WhatsApp Nyata, & Perbaikan UI/Keamanan**
   - Pusat pengaduan menyimpan tiket + lampiran bukti gambar (`uploads/tickets/`); laporan iklan tersimpan di tabel `reports`.
   - Tombol WhatsApp membuka tautan `https://wa.me/62...` dengan pesan otomatis (nomor WA hanya dibuka untuk pengguna login).
   - Perbaikan bug UI: navigasi tablet (`641px–1100px`) kini menampilkan bottom nav, email panjang tidak overflow di dropdown, guard diskon negatif di detail produk, dan sanitasi XSS di `toast()`.

---

## Menjalankan Secara Lokal

Prasyarat: **Node.js >= 22.5.0** (menggunakan modul bawaan `node:sqlite`).

```bash
npm install
cp .env.example .env
npm start
```

Buka **http://localhost:5173** di browser.  
Database SQLite (`./data/prelove.db`) akan dibuat dan di-seed otomatis saat server pertama kali dijalankan.

### Menjalankan Tes End-to-End

```bash
npm test
```

### Akun Demo (hasil seed)
- **Pembeli Demo**: `raditya@student.telkomuniversity.ac.id` / `password123` (atau klik **Demo Pembeli** di `#/login`)
- **Penjual Demo**: `alifmaulana@student.telkomuniversity.ac.id` / `password123` (atau klik **Demo Penjual** di `#/login`)

---

## Ringkasan API Endpoints

| Modul | Endpoint | Keterangan |
|---|---|---|
| Auth | `POST /api/auth/register`, `verify-otp`, `resend-otp`, `login`, `demo`, `forgot-password`, `reset-password` | Autentikasi JWT, OTP 6 digit, & reset sandi |
| Profil | `GET /api/auth/me`, `PATCH /api/auth/role`, `PATCH /api/auth/profile` | Sesi, ganti mode Pembeli/Penjual, edit profil |
| Produk | `GET /api/products`, `GET /api/products/:id`, `POST /api/products`, `PUT /api/products/:id`, `PATCH /api/products/:id/status`, `DELETE /api/products/:id`, `POST /api/products/:id/report` | Katalog, detail, multi-foto upload, edit, hapus, lapor |
| AI Partner | `POST /api/ai/estimate` | Estimasi harga wajar dari data pasar SQLite |
| Toko & Seller | `GET /api/sellers/:id`, `GET /api/seller/dashboard`, `GET /api/seller/listings` | Profil toko publik & statistik seller dinamis |
| Order COD | `POST /api/orders`, `GET /api/orders/buyer`, `GET /api/orders/seller`, `PATCH /api/orders/:id/status`, `PATCH /api/orders/:id/reschedule`, `POST /api/orders/:id/review` | Siklus lengkap COD & ulasan |
| Wishlist | `GET /api/wishlist`, `POST /api/wishlist/:productId`, `DELETE /api/wishlist/:productId` | Wishlist per pengguna |
| Poin & Voucher | `GET /api/points`, `POST /api/points/redeem` | Saldo, riwayat poin, & voucher COD |
| Tiket & Notif | `GET /api/tickets`, `POST /api/tickets`, `GET /api/notifications`, `PATCH /api/notifications/read` | Pengaduan dengan lampiran & notifikasi real-time DB |
