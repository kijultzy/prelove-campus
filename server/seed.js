const bcrypt = require('bcryptjs');
const { initDb } = require('./db');

function hoursAgo(h) {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function ensureAdminSeeded(db) {
  const adminEmail = 'admin@telkomuniversity.ac.id';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
  if (existing) {
    db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(existing.id);
    return;
  }
  const adminHash = bcrypt.hashSync('admin12345', 10);
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, nim, prodi, angkatan, wa, mp, role, points, is_verified, is_admin, joined_label, response_time, created_at)
    VALUES ('u_admin', 'Admin Prelove Campus', ?, ?, '1000000001', 'Kemahasiswaan & Moderasi', 2026, '81100007711', 'Gedung Kuliah Umum (GKU)', 'buyer', 0, 1, 1, 'Jan 2026', '± 5 menit', ?)
  `).run(adminEmail, adminHash, hoursAgo(24 * 360));
}

function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (row.cnt > 0) {
    ensureAdminSeeded(db);
    return false;
  }

  const passwordHash = bcrypt.hashSync('password123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, nim, prodi, angkatan, wa, mp, role, points, is_verified, joined_label, response_time, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  const seedUsers = [
    ['s1', 'Alif Maulana', 'alifmaulana@student.telkomuniversity.ac.id', passwordHash, '104012400101', 'Teknik Telekomunikasi', 2024, '81234567890', 'Kantin Asrama Putra', 'seller', 40, 'Feb 2026', '± 10 menit', hoursAgo(24 * 300)],
    ['s2', 'Nadia Putri', 'nadiaputri@student.telkomuniversity.ac.id', passwordHash, '104012300202', 'Desain Komunikasi Visual', 2023, '81234567891', 'Gerbang Utama Kampus', 'seller', 30, 'Mar 2026', '± 30 menit', hoursAgo(24 * 270)],
    ['s3', 'Azkal Azkiya', 'azkal@student.telkomuniversity.ac.id', passwordHash, '104012500303', 'Teknik Informatika', 2025, '81234567892', 'Gedung Kuliah Umum (GKU)', 'seller', 20, 'Mei 2026', '± 1 jam', hoursAgo(24 * 210)],
    ['s4', 'Salsa Ramadhani', 'salsa@student.telkomuniversity.ac.id', passwordHash, '104012300404', 'Manajemen Bisnis', 2023, '81234567893', 'Perpustakaan Pusat', 'seller', 60, 'Jan 2026', '± 15 menit', hoursAgo(24 * 330)],
    ['s5', 'Bima Pratama', 'bima@student.telkomuniversity.ac.id', passwordHash, '104012400505', 'Teknik Industri', 2024, '81234567894', 'Masjid Syamsul Ulum', 'seller', 15, 'Jul 2026', '± 2 jam', hoursAgo(24 * 150)],
    ['u_raditya', 'Raditya Kemal', 'raditya@student.telkomuniversity.ac.id', passwordHash, '104012600213', 'Teknik Industri', 2026, '81298765432', 'Gedung Kuliah Umum (GKU)', 'buyer', 90, 'Okt 2026', '± 15 menit', hoursAgo(24 * 60)],
    ['u_davin', 'Davin Alfarizi', 'davin@student.telkomuniversity.ac.id', passwordHash, '104012500811', 'Sistem Informasi', 2025, '81311112222', 'Gedung Kuliah Umum (GKU)', 'buyer', 55, 'Sep 2026', '± 20 menit', hoursAgo(24 * 90)],
    ['u_rani', 'Rani Safira', 'rani@student.telkomuniversity.ac.id', passwordHash, '104012400922', 'Administrasi Bisnis', 2024, '81333334444', 'Gerbang Utama Kampus', 'buyer', 45, 'Agu 2026', '± 25 menit', hoursAgo(24 * 120)],
    ['u_tegar', 'Tegar Prakoso', 'tegar@student.telkomuniversity.ac.id', passwordHash, '104012400733', 'Teknik Elektro', 2024, '81355556666', 'Gerbang Utama Kampus', 'buyer', 35, 'Sep 2026', '± 30 menit', hoursAgo(24 * 100)],
  ];

  const seedProducts = [
    ['p1', 's1', 'Meja Belajar Lipat Kayu', 'kost', 85000, 180000, 75000, 95000, 'Baik', 'Ada goresan halus di sudut kanan, tidak mempengaruhi fungsi.', '60 x 40 x 30 cm', '1 tahun', 12, 'Pindah kost, sudah dapat meja permanen.', 'Kantin Asrama Putra', 'Tersedia', 1, 'table-2', 128, 2],
    ['p2', 's3', 'Mouse Wireless Logitech M331', 'elektronik', 95000, 230000, 90000, 120000, 'Seperti Baru', 'Tidak ada. Klik normal, tidak double click. Bisa dites saat COD.', 'Standar', '5 bulan', 5, 'Ganti ke mouse gaming.', 'Gedung Kuliah Umum (GKU)', 'Tersedia', 0, 'mouse', 87, 5],
    ['p3', 's2', 'Jaket Varsity Navy', 'fashion', 120000, 320000, 110000, 150000, 'Baik', 'Resleting agak seret di bagian bawah.', 'L (lebar dada 56 cm)', '1,5 tahun', 18, 'Sudah tidak muat.', 'Gerbang Utama Kampus', 'Tersedia', 1, 'shirt', 210, 24],
    ['p4', 's4', 'Buku Kalkulus Purcell Edisi 9', 'buku', 60000, 150000, 50000, 70000, 'Cukup Baik', 'Ada stabilo di bab 1–3, sampul sedikit tertekuk.', 'A4', '2 semester', 12, 'Mata kuliah sudah lulus.', 'Perpustakaan Pusat', 'Tersedia', 0, 'book-open', 64, 28],
    ['p5', 's5', 'Rak Sepatu 4 Susun', 'kost', 45000, 99000, 40000, 55000, 'Baik', 'Satu baut pengganti (masih kokoh).', '60 x 30 x 80 cm', '1 tahun', 12, 'Merapikan kamar kost.', 'Kantin Asrama Putra', 'Dipesan', 0, 'layers', 45, 48],
    ['p6', 's1', 'Keyboard Bluetooth Logitech K380', 'elektronik', 250000, 499000, 230000, 280000, 'Seperti Baru', 'Tidak ada, lengkap dengan dus.', '28 x 12 cm', '6 bulan', 6, 'Jarang dipakai.', 'Gedung Kuliah Umum (GKU)', 'Tersedia', 1, 'keyboard', 302, 52],
    ['p7', 's4', 'Kalkulator Casio fx-991ID Plus', 'kuliah', 110000, 245000, 100000, 130000, 'Baik', 'Tutup belakang lecet.', 'Standar', '2 tahun', 24, 'Sudah tidak ada mata kuliah hitungan.', 'Gedung Kuliah Umum (GKU)', 'Tersedia', 0, 'calculator', 98, 72],
    ['p8', 's3', 'Kalimba 17 Tuts', 'hobi', 70000, 150000, 65000, 85000, 'Seperti Baru', 'Tidak ada. Bonus palu stem.', '18 x 13 cm', '4 bulan', 4, 'Kurang sempat main.', 'Danau Kampus', 'Tersedia', 0, 'music', 51, 76],
    ['p9', 's2', 'Pen Tablet Wacom One S', 'elektronik', 480000, 900000, 450000, 550000, 'Baik', 'Nib pena sudah diganti sekali (ada cadangan 2).', 'Small', '1 tahun', 12, 'Upgrade ke tablet layar.', 'Perpustakaan Pusat', 'Tersedia', 1, 'pen-tool', 176, 96],
    ['p10', 's5', 'Lampu Belajar LED Lipat', 'kost', 40000, 89000, 35000, 50000, 'Baik', 'Kabel USB agak kusam.', '35 cm', '1 tahun', 12, 'Pindah ke kost dengan lampu meja.', 'Masjid Syamsul Ulum', 'Tersedia', 0, 'lamp-desk', 39, 100],
    ['p11', 's4', 'Kemeja Formal Putih (Sidang/PKL)', 'fashion', 55000, 160000, 50000, 70000, 'Seperti Baru', 'Tidak ada, baru dipakai 2x.', 'M', '3 bulan', 3, 'Salah ukuran.', 'Gerbang Utama Kampus', 'Tersedia', 0, 'shirt', 73, 120],
    ['p12', 's1', 'Blender Mini Portable', 'kost', 75000, 169000, 70000, 90000, 'Baik', 'Baterai tahan ± 8x blender per cas.', '350 ml', '8 bulan', 8, 'Jarang dipakai.', 'Kantin Asrama Putra', 'Terjual', 0, 'cup-soda', 140, 144],
    ['p13', 's3', 'Monitor 22" Full HD', 'elektronik', 650000, 1300000, 600000, 720000, 'Baik', 'Ada 1 dead pixel kecil di pojok kiri atas.', '22 inci', '2 tahun', 24, 'Mau pulang kampung, tidak bisa dibawa.', 'Gerbang Utama Kampus', 'Tersedia', 0, 'monitor', 260, 168],
    ['p14', 's5', 'Modul Praktikum Fisika Dasar', 'buku', 25000, 50000, 20000, 30000, 'Baik', 'Beberapa halaman ada catatan pensil.', 'A4', '1 semester', 6, 'Praktikum sudah selesai.', 'Perpustakaan Pusat', 'Tersedia', 0, 'notebook', 22, 172],
    ['p15', 's2', 'Tas Ransel Laptop 15"', 'kuliah', 130000, 299000, 120000, 150000, 'Baik', 'Tali bahu kiri sedikit pudar.', '15,6 inci', '1 tahun', 12, 'Dapat tas baru dari kantor magang.', 'Gedung Kuliah Umum (GKU)', 'Tersedia', 0, 'backpack', 81, 180],
    ['p16', 's4', 'Cermin Berdiri Full Body', 'kost', 90000, 210000, 80000, 100000, 'Seperti Baru', 'Tidak ada.', '30 x 120 cm', '7 bulan', 7, 'Pindah ke kost yang sudah ada cermin.', 'Kantin Asrama Putra', 'Tersedia', 1, 'square-user', 117, 192],
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (id, seller_id, title, cat, price, new_price, ai_min, ai_max, cond, defects, size, usage, months, reason, mp, status, is_ad, icon, views, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPhoto = db.prepare(`
    INSERT INTO product_photos (product_id, url, sort_order) VALUES (?, ?, ?)
  `);
  const insertOrder = db.prepare(`
    INSERT INTO orders (id, product_id, buyer_id, seller_id, mp, scheduled_time, note, status, agreed_price, handover_code, reviewed, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPayment = db.prepare(`
    INSERT INTO listing_payments (id, product_id, seller_id, amount, rate, method, payment_ref, note, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Lunas', ?)
  `);
  const insertReview = db.prepare(`
    INSERT INTO reviews (id, order_id, product_id, seller_id, buyer_id, reviewer_name, rating, text, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertWish = db.prepare(`
    INSERT INTO wishlists (user_id, product_id, created_at) VALUES (?, ?, ?)
  `);
  const insertPoints = db.prepare(`
    INSERT INTO points_history (user_id, title, delta, created_at) VALUES (?, ?, ?, ?)
  `);
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, icon, message, link, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const u of seedUsers) insertUser.run(...u);

    for (const p of seedProducts) {
      const ts = hoursAgo(p[19]);
      insertProduct.run(...p.slice(0, 19), ts, ts);
      insertPhoto.run(p[0], `img/${p[0]}.jpg`, 0);
    }

    // Unified orders (Buyer <-> Seller) with price snapshot & handover PIN for Dijadwalkan
    insertOrder.run('o1', 'p4', 'u_raditya', 's4', 'Perpustakaan Pusat', 'Sen, 3 Nov · 14.00', '', 'Selesai', 60000, null, 0, hoursAgo(24 * 10), hoursAgo(24 * 9));
    insertOrder.run('o2', 'p7', 'u_raditya', 's4', 'Gedung Kuliah Umum (GKU)', 'Kam, 13 Nov · 11.00', 'Saya pakai jaket hijau.', 'Dijadwalkan', 110000, '4821', 0, hoursAgo(12), hoursAgo(6));
    insertOrder.run('c1', 'p1', 'u_raditya', 's1', 'Kantin Asrama Putra', 'Rab, 12 Nov · 13.00', 'Saya bawa uang pas ya kak.', 'Menunggu konfirmasi', 85000, null, 0, hoursAgo(5), hoursAgo(5));
    insertOrder.run('c2', 'p6', 'u_davin', 's1', 'Gedung Kuliah Umum (GKU)', 'Kam, 13 Nov · 10.30', 'Boleh dites dulu?', 'Menunggu konfirmasi', 250000, null, 0, hoursAgo(4), hoursAgo(4));
    insertOrder.run('c3', 'p12', 'u_rani', 's1', 'Kantin Asrama Putra', 'Sen, 10 Nov · 16.00', '', 'Selesai', 75000, null, 1, hoursAgo(24 * 6), hoursAgo(24 * 5));
    insertOrder.run('c4', 'p1', 'u_tegar', 's1', 'Gerbang Utama Kampus', 'Sel, 11 Nov · 09.00', 'Maaf kak, saya ada jadwal bentrok.', 'Dibatalkan', 85000, null, 0, hoursAgo(24 * 2), hoursAgo(24));

    // Seed listing fee payments for s1
    insertPayment.run('pay_seed_p1', 'p1', 's1', 4250, 0.05, 'QRIS', 'QRIS-104101', 'Biaya tayang listing baru', hoursAgo(2));
    insertPayment.run('pay_seed_p6', 'p6', 's1', 15000, 0.06, 'GoPay', 'GOPAY-204512', 'Biaya tayang listing baru', hoursAgo(52));
    insertPayment.run('pay_seed_p12', 'p12', 's1', 3750, 0.05, 'DANA', 'DANA-309811', 'Biaya tayang listing baru', hoursAgo(144));

    // Seed reviews linked to sellers
    const seedReviews = [
      ['r1', null, 'p1', 's1', 'u_raditya', 'Raditya K.', 5, 'Barang sesuai foto, COD di GKU tepat waktu. Penjual ramah.', hoursAgo(24 * 8)],
      ['r2', null, 'p6', 's1', 'u_davin', 'Davin A.', 5, 'Mouse dites langsung waktu ketemu, aman banget.', hoursAgo(24 * 14)],
      ['r3', 'c3', 'p12', 's1', 'u_rani', 'Rani S.', 4, 'Kondisi oke, cuma telat 10 menit.', hoursAgo(24 * 5)],
      ['r4', null, 'p3', 's2', 'u_rani', 'Rani S.', 5, 'Jaketnya masih bagus, minus dijelaskan dengan jujur.', hoursAgo(24 * 11)],
      ['r5', null, 'p9', 's2', 'u_tegar', 'Tegar P.', 4, 'Respon cepat, harga sesuai rekomendasi AI.', hoursAgo(24 * 17)],
      ['r6', null, 'p13', 's3', 'u_raditya', 'Yuda F.', 5, 'Monitor normal, dead pixel memang kecil sesuai deskripsi.', hoursAgo(24 * 12)],
      ['r7', null, 'p4', 's4', 'u_davin', 'Dika M.', 5, 'Buku masih rapi, stabilonya membantu belajar haha.', hoursAgo(24 * 9)],
      ['r8', null, 'p11', 's4', 'u_rani', 'Azmi L.', 5, 'Ketemu di perpus, prosesnya cepat.', hoursAgo(24 * 22)],
      ['r9', null, 'p10', 's5', 'u_tegar', 'Raihan P.', 4, 'Barang oke, balasnya agak lama.', hoursAgo(24 * 15)],
    ];
    for (const r of seedReviews) insertReview.run(...r);

    // Demo buyer wishlist
    insertWish.run('u_raditya', 'p3', hoursAgo(24 * 3));
    insertWish.run('u_raditya', 'p9', hoursAgo(24 * 2));

    // Demo buyer points history (25 + 60 + 5 = 90)
    insertPoints.run('u_raditya', 'Bonus pendaftaran akun', 25, hoursAgo(24 * 50));
    insertPoints.run('u_raditya', 'Pembelian: Buku Kalkulus Purcell Edisi 9', 60, hoursAgo(24 * 9));
    insertPoints.run('u_raditya', 'Ulasan transaksi', 5, hoursAgo(24 * 8));

    // Notifications
    insertNotif.run('u_raditya', 'calendar-check', 'COD Kalkulator Casio fx-991ID Plus dijadwalkan Kam, 13 Nov · 11.00', '#/pesanan', hoursAgo(6));
    insertNotif.run('u_raditya', 'gift', 'Anda mendapat 60 poin dari transaksi Buku Kalkulus Purcell', '#/poin', hoursAgo(24 * 9));
    insertNotif.run('s1', 'handshake', 'Raditya Kemal mengajukan COD untuk Meja Belajar Lipat Kayu', '#/seller/cod', hoursAgo(5));
    insertNotif.run('s1', 'handshake', 'Davin Alfarizi mengajukan COD untuk Keyboard Bluetooth Logitech K380', '#/seller/cod', hoursAgo(4));

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  ensureAdminSeeded(db);
  return true;
}

if (require.main === module) {
  const db = initDb();
  const seeded = seedIfEmpty(db);
  console.log(seeded ? 'Database seeded successfully.' : 'Database already contains data (skipped).');
  db.close();
}

module.exports = { seedIfEmpty };
