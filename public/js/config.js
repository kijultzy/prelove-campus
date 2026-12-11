// Konfigurasi statis UI Prelove Campus
const CAMPUS_DOMAIN = 'telkomuniversity.ac.id';
const CAMPUS_EMAIL_RE = /^[^\s@]+@([a-z0-9-]+\.)?telkomuniversity\.ac\.id$/i;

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

function listingFee(price) {
  const num = Number(price) || 0;
  const rate = num < 100000 ? 0.05 : num <= 500000 ? 0.06 : 0.07;
  return { rate, fee: Math.round(num * rate) };
}

function priceVerdict(p) {
  if (p.price < p.aiMin) return { label: 'Di bawah pasaran', cls: 'badge-green', icon: 'trending-down' };
  if (p.price > p.aiMax) return { label: 'Di atas pasaran', cls: 'badge-warn', icon: 'trending-up' };
  return { label: 'Harga wajar', cls: 'badge-ai', icon: 'sparkles' };
}
