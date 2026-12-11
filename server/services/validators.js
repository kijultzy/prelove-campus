const CAMPUS_EMAIL_RE = /^[^\s@]+@([a-z0-9-]+\.)?telkomuniversity\.ac\.id$/i;

const VALID_CATEGORIES = new Set(['kost', 'kuliah', 'elektronik', 'fashion', 'buku', 'hobi']);
const VALID_CONDITIONS = new Set(['Seperti Baru', 'Baik', 'Cukup Baik']);
const VALID_MEETING_POINTS = new Set([
  'Gerbang Utama Kampus',
  'Gedung Kuliah Umum (GKU)',
  'Perpustakaan Pusat',
  'Masjid Syamsul Ulum',
  'Kantin Asrama Putra',
  'Danau Kampus',
]);
const VALID_PAYMENT_METHODS = new Set(['QRIS', 'GoPay', 'OVO', 'DANA', 'Transfer Virtual Account']);
const VALID_TICKET_TYPES = new Set(['Transaksi', 'Penipuan', 'Barang tidak sesuai', 'Akun', 'Lainnya']);
const VALID_REPORT_REASONS = new Set([
  'Indikasi penipuan',
  'Foto bukan foto asli',
  'Barang sudah terjual tapi masih tayang',
  'Harga tidak masuk akal',
  'Barang terlarang',
  'Lainnya',
]);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

function isValidCampusEmail(email) {
  return typeof email === 'string' && email.trim().length <= 120 && CAMPUS_EMAIL_RE.test(email.trim());
}

function cleanWa(raw, { required = false } = {}) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('62')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!digits) {
    if (required) throw httpError(400, 'Nomor WhatsApp wajib diisi.');
    return '';
  }
  if (!/^8\d{8,12}$/.test(digits)) {
    throw httpError(400, 'Nomor WhatsApp tidak valid (gunakan 9–13 digit diawali angka 8, cth. 81234567890).');
  }
  return digits;
}

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) {
    throw httpError(400, 'Kata sandi minimal 8 karakter.');
  }
  if (pw.length > 128) {
    throw httpError(400, 'Kata sandi maksimal 128 karakter.');
  }
  return pw;
}

function validateNim(nim) {
  const clean = String(nim ?? '').trim();
  if (!/^\d{5,20}$/.test(clean)) {
    throw httpError(400, 'NIM harus berupa 5–20 digit angka.');
  }
  return clean;
}

function validateAngkatan(val) {
  const year = Number(val);
  if (!Number.isInteger(year) || year < 2015 || year > 2035) {
    throw httpError(400, 'Tahun angkatan harus antara 2015 dan 2035.');
  }
  return year;
}

function validateProductInput(fields, { partial = false } = {}) {
  const out = {};

  if (!partial || fields.title !== undefined) {
    const title = String(fields.title ?? '').trim();
    if (!title) throw httpError(400, 'Nama barang wajib diisi.');
    if (title.length < 3 || title.length > 120) {
      throw httpError(400, 'Nama barang harus antara 3 hingga 120 karakter.');
    }
    out.title = title;
  }

  if (!partial || fields.cat !== undefined) {
    const cat = String(fields.cat ?? '').trim();
    if (!VALID_CATEGORIES.has(cat)) {
      throw httpError(400, 'Kategori barang tidak valid.');
    }
    out.cat = cat;
  }

  if (!partial || fields.cond !== undefined) {
    const cond = String(fields.cond ?? '').trim();
    if (!VALID_CONDITIONS.has(cond)) {
      throw httpError(400, 'Kondisi barang tidak valid.');
    }
    out.cond = cond;
  }

  if (!partial || fields.mp !== undefined) {
    const mp = String(fields.mp ?? '').trim();
    if (!VALID_MEETING_POINTS.has(mp)) {
      throw httpError(400, 'Meeting point tidak valid.');
    }
    out.mp = mp;
  }

  if (!partial || fields.defects !== undefined) {
    const defects = String(fields.defects ?? '').trim();
    if (!defects) throw httpError(400, 'Keterangan kekurangan / minus wajib diisi.');
    if (defects.length < 3 || defects.length > 1000) {
      throw httpError(400, 'Keterangan kekurangan / minus harus 3–1000 karakter.');
    }
    out.defects = defects;
  }

  if (!partial || fields.size !== undefined) {
    const size = String(fields.size ?? '').trim() || '-';
    if (size.length > 80) throw httpError(400, 'Ukuran / spesifikasi maksimal 80 karakter.');
    out.size = size;
  }

  if (!partial || fields.reason !== undefined) {
    const reason = String(fields.reason ?? '').trim() || '-';
    if (reason.length > 200) throw httpError(400, 'Alasan dijual maksimal 200 karakter.');
    out.reason = reason;
  }

  if (!partial || fields.price !== undefined) {
    const price = Number(String(fields.price ?? '').replace(/\D/g, ''));
    if (!Number.isInteger(price) || price < 1000 || price > 50_000_000) {
      throw httpError(400, 'Harga jual harus antara Rp1.000 dan Rp50.000.000.');
    }
    out.price = price;
  }

  if (!partial || fields.newPrice !== undefined) {
    const rawNew = String(fields.newPrice ?? '').replace(/\D/g, '');
    if (!rawNew || Number(rawNew) === 0) {
      out.newPrice = null;
    } else {
      const np = Number(rawNew);
      if (!Number.isInteger(np) || np < 1000 || np > 100_000_000) {
        throw httpError(400, 'Harga beli baru harus antara Rp1.000 dan Rp100.000.000.');
      }
      out.newPrice = np;
    }
  }

  if (!partial || fields.months !== undefined) {
    const rawM = String(fields.months ?? '').trim();
    const months = rawM === '' ? 6 : Number(rawM.replace(/\D/g, ''));
    if (!Number.isInteger(months) || months < 0 || months > 240) {
      throw httpError(400, 'Lama pemakaian harus antara 0 hingga 240 bulan.');
    }
    out.months = months;
  }

  if (!partial || fields.paymentMethod !== undefined) {
    const method = String(fields.paymentMethod ?? 'QRIS').trim();
    if (!VALID_PAYMENT_METHODS.has(method)) {
      throw httpError(400, 'Metode pembayaran biaya listing tidak valid.');
    }
    out.paymentMethod = method;
  }

  return out;
}

module.exports = {
  CAMPUS_EMAIL_RE,
  VALID_CATEGORIES,
  VALID_CONDITIONS,
  VALID_MEETING_POINTS,
  VALID_PAYMENT_METHODS,
  VALID_TICKET_TYPES,
  VALID_REPORT_REASONS,
  httpError,
  isValidCampusEmail,
  cleanWa,
  validatePassword,
  validateNim,
  validateAngkatan,
  validateProductInput,
};
