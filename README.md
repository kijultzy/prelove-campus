# Prelove Campus — Frontend (prototipe UI)

Marketplace barang preloved khusus mahasiswa. Versi ini **hanya frontend**: belum ada backend, data memakai contoh di `js/data.js`, dan sesi/aksi disimpan sementara di `localStorage` browser.

Live: https://prelove-campus.vercel.app — setiap push ke branch `main` otomatis tayang di sana.

## Cara kerja bareng

1. Terima undangan collaborator dari GitHub, lalu clone repo ini (paling mudah lewat **GitHub Desktop → Clone repository**).
2. Sebelum mulai, selalu **Pull** dulu supaya dapat perubahan terbaru teman.
3. Kerjakan di branch sendiri (mis. `fitur-katalog`), lalu **Commit** dan **Push**.
4. Buka **Pull Request** ke `main` di GitHub. Setelah digabung, web otomatis ter-update.
5. Bagi tugas per file/halaman supaya tidak saling bentrok.

## Menjalankan

```bash
python3 -m http.server 5173
```

Lalu buka http://localhost:5173. (Bisa juga langsung membuka `index.html` di browser.)

## Struktur

- `index.html`: kerangka halaman
- `css/style.css`: semua gaya (warna di `:root`)
- `js/data.js`: data dummy (kategori, meeting point, penjual, barang, ulasan, permintaan COD)
- `js/app.js`: router berbasis hash, render halaman, dan aksi UI (`App.*`)
- `img/`: foto barang (sumber & lisensi di `img/CREDITS.md`)
- `tutorial/`: perekam video tutorial otomatis (tidak ikut tayang di web)

## Video tutorial

Hasil: `tutorial/tutorial-prelove-campus.mp4`. Untuk merekam ulang (butuh Google Chrome dan ffmpeg):

```bash
cd tutorial
npm install
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
node record.js
```

Naskah narasi dan kamus pengucapan (AI, COD, meeting point, dll.) ada di bagian atas `tutorial/record.js`. Suara default `id-ID-ArdiNeural`; ganti dengan `VOICE=id-ID-GadisNeural node record.js`.

## Halaman

| Rute | Untuk | Isi |
|---|---|---|
| `#/` | Semua | Beranda, kategori, barang unggulan, cara kerja, meeting point |
| `#/login`, `#/daftar` | Tamu | Login/daftar dengan pilihan **Pembeli / Penjual**, validasi email kampus, OTP |
| `#/katalog` | Semua | Pencarian, filter kategori/kondisi/harga/meeting point, filter "harga wajar AI", status stok |
| `#/produk/:id` | Semua | Detail barang, cek harga AI, ajukan COD, chat, lapor iklan, rekomendasi barang sejenis |
| `#/toko/:id` | Semua | Profil penjual, rating, ulasan, riwayat |
| `#/pesanan`, `#/wishlist`, `#/poin` | Pembeli | Pesanan COD + ulasan, wishlist, poin loyalitas & tukar voucher |
| `#/seller`, `/listing`, `/jual`, `/cod`, `/ulasan` | Penjual | Dashboard, kelola listing & status stok, form jual + AI Partner + biaya listing 5–7%, permintaan COD |
| `#/profil`, `#/pengaduan` | Login | Profil & ganti mode, formulir pengaduan (respons 1×24 jam) |

Satu akun bisa beralih mode Pembeli ↔ Penjual dari menu avatar.

## Untuk backend nanti

Titik yang perlu diganti dengan API: `App.login`, `App.register`/`verifyOtp`, `App.submitCod`, `App.publishListing`, `App.runAi` (saat ini `aiEstimate()` hanya simulasi), `App.submitTicket`, dan semua data di `js/data.js`.
