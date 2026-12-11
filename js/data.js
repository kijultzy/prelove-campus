// Data dummy untuk prototipe UI Prelove Campus.
// Nanti diganti dengan data dari backend/API.

const CATEGORIES = [
  { id: 'kost', name: 'Perlengkapan Kost', icon: 'bed-double', color: '#E9F3EC' },
  { id: 'kuliah', name: 'Perlengkapan Kuliah', icon: 'backpack', color: '#FFF3E0' },
  { id: 'elektronik', name: 'Elektronik', icon: 'laptop', color: '#E8F0FB' },
  { id: 'fashion', name: 'Fashion', icon: 'shirt', color: '#FCEBF0' },
  { id: 'buku', name: 'Buku & Modul', icon: 'book-open', color: '#F1ECFB' },
  { id: 'hobi', name: 'Hobi & Lainnya', icon: 'music', color: '#FFF8DB' },
];

const MEETING_POINTS = [
  'Gerbang Utama Kampus',
  'Gedung Kuliah Umum (GKU)',
  'Perpustakaan Pusat',
  'Masjid Syamsul Ulum',
  'Kantin Asrama Putra',
  'Danau Kampus',
];

const CONDITIONS = ['Seperti Baru', 'Baik', 'Cukup Baik'];

const SELLERS = {
  s1: { id: 's1', name: 'Alif Maulana', prodi: 'Teknik Telekomunikasi', angkatan: 2024, rating: 4.9, reviews: 32, sold: 41, joined: 'Feb 2026', response: '± 10 menit' },
  s2: { id: 's2', name: 'Nadia Putri', prodi: 'Desain Komunikasi Visual', angkatan: 2023, rating: 4.8, reviews: 19, sold: 24, joined: 'Mar 2026', response: '± 30 menit' },
  s3: { id: 's3', name: 'Azkal Azkiya', prodi: 'Teknik Informatika', angkatan: 2025, rating: 4.6, reviews: 11, sold: 13, joined: 'Mei 2026', response: '± 1 jam' },
  s4: { id: 's4', name: 'Salsa Ramadhani', prodi: 'Manajemen Bisnis', angkatan: 2023, rating: 5.0, reviews: 27, sold: 30, joined: 'Jan 2026', response: '± 15 menit' },
  s5: { id: 's5', name: 'Bima Pratama', prodi: 'Teknik Industri', angkatan: 2024, rating: 4.4, reviews: 7, sold: 8, joined: 'Jul 2026', response: '± 2 jam' },
};

const PRODUCTS = [
  { id: 'p1', title: 'Meja Belajar Lipat Kayu', cat: 'kost', price: 85000, newPrice: 180000, aiMin: 75000, aiMax: 95000, cond: 'Baik', defects: 'Ada goresan halus di sudut kanan, tidak mempengaruhi fungsi.', size: '60 x 40 x 30 cm', usage: '1 tahun', reason: 'Pindah kost, sudah dapat meja permanen.', mp: 'Kantin Asrama Putra', seller: 's1', status: 'Tersedia', posted: '2 jam lalu', ad: true, icon: 'table-2', views: 128 },
  { id: 'p2', title: 'Mouse Wireless Logitech M331', cat: 'elektronik', price: 95000, newPrice: 230000, aiMin: 90000, aiMax: 120000, cond: 'Seperti Baru', defects: 'Tidak ada. Klik normal, tidak double click. Bisa dites saat COD.', size: 'Standar', usage: '5 bulan', reason: 'Ganti ke mouse gaming.', mp: 'Gedung Kuliah Umum (GKU)', seller: 's3', status: 'Tersedia', posted: '5 jam lalu', ad: false, icon: 'mouse', views: 87 },
  { id: 'p3', title: 'Jaket Varsity Navy', cat: 'fashion', price: 120000, newPrice: 320000, aiMin: 110000, aiMax: 150000, cond: 'Baik', defects: 'Resleting agak seret di bagian bawah.', size: 'L (lebar dada 56 cm)', usage: '1,5 tahun', reason: 'Sudah tidak muat.', mp: 'Gerbang Utama Kampus', seller: 's2', status: 'Tersedia', posted: '1 hari lalu', ad: true, icon: 'shirt', views: 210 },
  { id: 'p4', title: 'Buku Kalkulus Purcell Edisi 9', cat: 'buku', price: 60000, newPrice: 150000, aiMin: 50000, aiMax: 70000, cond: 'Cukup Baik', defects: 'Ada stabilo di bab 1–3, sampul sedikit tertekuk.', size: 'A4', usage: '2 semester', reason: 'Mata kuliah sudah lulus.', mp: 'Perpustakaan Pusat', seller: 's4', status: 'Tersedia', posted: '1 hari lalu', ad: false, icon: 'book-open', views: 64 },
  { id: 'p5', title: 'Rak Sepatu 4 Susun', cat: 'kost', price: 45000, newPrice: 99000, aiMin: 40000, aiMax: 55000, cond: 'Baik', defects: 'Satu baut pengganti (masih kokoh).', size: '60 x 30 x 80 cm', usage: '1 tahun', reason: 'Merapikan kamar kost.', mp: 'Kantin Asrama Putra', seller: 's5', status: 'Dipesan', posted: '2 hari lalu', ad: false, icon: 'layers', views: 45 },
  { id: 'p6', title: 'Keyboard Bluetooth Logitech K380', cat: 'elektronik', price: 250000, newPrice: 499000, aiMin: 230000, aiMax: 280000, cond: 'Seperti Baru', defects: 'Tidak ada, lengkap dengan dus.', size: '28 x 12 cm', usage: '6 bulan', reason: 'Jarang dipakai.', mp: 'Gedung Kuliah Umum (GKU)', seller: 's1', status: 'Tersedia', posted: '2 hari lalu', ad: true, icon: 'keyboard', views: 302 },
  { id: 'p7', title: 'Kalkulator Casio fx-991ID Plus', cat: 'kuliah', price: 110000, newPrice: 245000, aiMin: 100000, aiMax: 130000, cond: 'Baik', defects: 'Tutup belakang lecet.', size: 'Standar', usage: '2 tahun', reason: 'Sudah tidak ada mata kuliah hitungan.', mp: 'Gedung Kuliah Umum (GKU)', seller: 's4', status: 'Tersedia', posted: '3 hari lalu', ad: false, icon: 'calculator', views: 98 },
  { id: 'p8', title: 'Kalimba 17 Tuts', cat: 'hobi', price: 70000, newPrice: 150000, aiMin: 65000, aiMax: 85000, cond: 'Seperti Baru', defects: 'Tidak ada. Bonus palu stem.', size: '18 x 13 cm', usage: '4 bulan', reason: 'Kurang sempat main.', mp: 'Danau Kampus', seller: 's3', status: 'Tersedia', posted: '3 hari lalu', ad: false, icon: 'music', views: 51 },
  { id: 'p9', title: 'Pen Tablet Wacom One S', cat: 'elektronik', price: 480000, newPrice: 900000, aiMin: 450000, aiMax: 550000, cond: 'Baik', defects: 'Nib pena sudah diganti sekali (ada cadangan 2).', size: 'Small', usage: '1 tahun', reason: 'Upgrade ke tablet layar.', mp: 'Perpustakaan Pusat', seller: 's2', status: 'Tersedia', posted: '4 hari lalu', ad: true, icon: 'pen-tool', views: 176 },
  { id: 'p10', title: 'Lampu Belajar LED Lipat', cat: 'kost', price: 40000, newPrice: 89000, aiMin: 35000, aiMax: 50000, cond: 'Baik', defects: 'Kabel USB agak kusam.', size: '35 cm', usage: '1 tahun', reason: 'Pindah ke kost dengan lampu meja.', mp: 'Masjid Syamsul Ulum', seller: 's5', status: 'Tersedia', posted: '4 hari lalu', ad: false, icon: 'lamp-desk', views: 39 },
  { id: 'p11', title: 'Kemeja Formal Putih (Sidang/PKL)', cat: 'fashion', price: 55000, newPrice: 160000, aiMin: 50000, aiMax: 70000, cond: 'Seperti Baru', defects: 'Tidak ada, baru dipakai 2x.', size: 'M', usage: '3 bulan', reason: 'Salah ukuran.', mp: 'Gerbang Utama Kampus', seller: 's4', status: 'Tersedia', posted: '5 hari lalu', ad: false, icon: 'shirt', views: 73 },
  { id: 'p12', title: 'Blender Mini Portable', cat: 'kost', price: 75000, newPrice: 169000, aiMin: 70000, aiMax: 90000, cond: 'Baik', defects: 'Baterai tahan ± 8x blender per cas.', size: '350 ml', usage: '8 bulan', reason: 'Jarang dipakai.', mp: 'Kantin Asrama Putra', seller: 's1', status: 'Terjual', posted: '6 hari lalu', ad: false, icon: 'cup-soda', views: 140 },
  { id: 'p13', title: 'Monitor 22" Full HD', cat: 'elektronik', price: 650000, newPrice: 1300000, aiMin: 600000, aiMax: 720000, cond: 'Baik', defects: 'Ada 1 dead pixel kecil di pojok kiri atas.', size: '22 inci', usage: '2 tahun', reason: 'Mau pulang kampung, tidak bisa dibawa.', mp: 'Gerbang Utama Kampus', seller: 's3', status: 'Tersedia', posted: '1 minggu lalu', ad: false, icon: 'monitor', views: 260 },
  { id: 'p14', title: 'Modul Praktikum Fisika Dasar', cat: 'buku', price: 25000, newPrice: 50000, aiMin: 20000, aiMax: 30000, cond: 'Baik', defects: 'Beberapa halaman ada catatan pensil.', size: 'A4', usage: '1 semester', reason: 'Praktikum sudah selesai.', mp: 'Perpustakaan Pusat', seller: 's5', status: 'Tersedia', posted: '1 minggu lalu', ad: false, icon: 'notebook', views: 22 },
  { id: 'p15', title: 'Tas Ransel Laptop 15"', cat: 'kuliah', price: 130000, newPrice: 299000, aiMin: 120000, aiMax: 150000, cond: 'Baik', defects: 'Tali bahu kiri sedikit pudar.', size: '15,6 inci', usage: '1 tahun', reason: 'Dapat tas baru dari kantor magang.', mp: 'Gedung Kuliah Umum (GKU)', seller: 's2', status: 'Tersedia', posted: '1 minggu lalu', ad: false, icon: 'backpack', views: 81 },
  { id: 'p16', title: 'Cermin Berdiri Full Body', cat: 'kost', price: 90000, newPrice: 210000, aiMin: 80000, aiMax: 100000, cond: 'Seperti Baru', defects: 'Tidak ada.', size: '30 x 120 cm', usage: '7 bulan', reason: 'Pindah ke kost yang sudah ada cermin.', mp: 'Kantin Asrama Putra', seller: 's4', status: 'Tersedia', posted: '1 minggu lalu', ad: true, icon: 'square-user', views: 117 },
];

// Foto barang (sumber & lisensi: img/CREDITS.md)
PRODUCTS.forEach((p) => { p.photo = `img/${p.id}.jpg`; });

const REVIEWS = [
  { seller: 's1', from: 'Raditya K.', rating: 5, text: 'Barang sesuai foto, COD di GKU tepat waktu. Penjual ramah.', date: '3 Nov 2026' },
  { seller: 's1', from: 'Davin A.', rating: 5, text: 'Mouse dites langsung waktu ketemu, aman banget.', date: '28 Okt 2026' },
  { seller: 's1', from: 'Fikri Z.', rating: 4, text: 'Kondisi oke, cuma telat 10 menit.', date: '20 Okt 2026' },
  { seller: 's2', from: 'Rani S.', rating: 5, text: 'Jaketnya masih bagus, minus dijelaskan dengan jujur.', date: '1 Nov 2026' },
  { seller: 's2', from: 'Tegar P.', rating: 4, text: 'Respon cepat, harga sesuai rekomendasi AI.', date: '25 Okt 2026' },
  { seller: 's3', from: 'Yuda F.', rating: 5, text: 'Monitor normal, dead pixel memang kecil sesuai deskripsi.', date: '30 Okt 2026' },
  { seller: 's4', from: 'Dika M.', rating: 5, text: 'Buku masih rapi, stabilonya membantu belajar haha.', date: '2 Nov 2026' },
  { seller: 's4', from: 'Azmi L.', rating: 5, text: 'Ketemu di perpus, prosesnya cepat.', date: '18 Okt 2026' },
  { seller: 's5', from: 'Raihan P.', rating: 4, text: 'Barang oke, balasnya agak lama.', date: '27 Okt 2026' },
];

// Permintaan COD yang masuk ke seller (contoh untuk dashboard seller)
const INCOMING_COD = [
  { id: 'c1', product: 'p1', buyer: 'Raditya K.', mp: 'Kantin Asrama Putra', time: 'Rab, 12 Nov · 13.00', note: 'Saya bawa uang pas ya kak.', status: 'Menunggu' },
  { id: 'c2', product: 'p6', buyer: 'Davin A.', mp: 'Gedung Kuliah Umum (GKU)', time: 'Kam, 13 Nov · 10.30', note: 'Boleh dites dulu?', status: 'Menunggu' },
  { id: 'c3', product: 'p12', buyer: 'Rani S.', mp: 'Kantin Asrama Putra', time: 'Sen, 10 Nov · 16.00', note: '', status: 'Selesai' },
  { id: 'c4', product: 'p1', buyer: 'Tegar P.', mp: 'Gerbang Utama Kampus', time: 'Sel, 11 Nov · 09.00', note: 'Kalau bisa pagi kak.', status: 'Dijadwalkan' },
];
