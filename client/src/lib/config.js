export const CAMPUS_DOMAIN = 'telkomuniversity.ac.id';
export const CAMPUS_EMAIL_RE = /^[^\s@]+@([a-z0-9-]+\.)?telkomuniversity\.ac\.id$/i;

export const CATEGORIES = [
  { id: 'kost', name: 'Perlengkapan Kost', icon: 'bed-double', color: '#E9F3EC' },
  { id: 'kuliah', name: 'Perlengkapan Kuliah', icon: 'backpack', color: '#FFF3E0' },
  { id: 'elektronik', name: 'Elektronik', icon: 'laptop', color: '#E8F0FB' },
  { id: 'fashion', name: 'Fashion', icon: 'shirt', color: '#FCEBF0' },
  { id: 'buku', name: 'Buku & Modul', icon: 'book-open', color: '#F1ECFB' },
  { id: 'hobi', name: 'Hobi & Lainnya', icon: 'music', color: '#FFF8DB' },
];

export const MEETING_POINTS = [
  'Gerbang Utama Kampus',
  'Gedung Kuliah Umum (GKU)',
  'Perpustakaan Pusat',
  'Masjid Syamsul Ulum',
  'Kantin Asrama Putra',
  'Danau Kampus',
];

export const CONDITIONS = ['Seperti Baru', 'Baik', 'Cukup Baik'];
export const ANGKATAN_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];
export const OTP_STORAGE_KEY = 'pc_pending_otp';

export function listingFee(price) {
  const num = Number(price) || 0;
  const rate = num < 100000 ? 0.05 : num <= 500000 ? 0.06 : 0.07;
  return { rate, fee: Math.round(num * rate) };
}

export function priceVerdict(p) {
  if (p.price < p.aiMin) return { label: 'Di bawah pasaran', cls: 'badge-green', icon: 'trending-down' };
  if (p.price > p.aiMax) return { label: 'Di atas pasaran', cls: 'badge-warn', icon: 'trending-up' };
  return { label: 'Harga wajar', cls: 'badge-ai', icon: 'sparkles' };
}

export const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
export const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');

export const initials = (name) =>
  String(name || 'PC')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export function waLink(waDigits, text) {
  const clean = String(waDigits || '').replace(/\D/g, '').replace(/^0/, '');
  if (!clean) return '';
  const full = clean.startsWith('62') ? clean : '62' + clean;
  return `https://wa.me/${full}?text=${encodeURIComponent(text || '')}`;
}
