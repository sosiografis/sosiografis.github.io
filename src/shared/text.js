// Utilitas teks & tanggal — dipakai bersama oleh build (Node) dan dashboard admin (browser).

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape teks untuk HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}

/** Escape untuk atribut yang diapit tanda petik ganda. */
export const attr = esc;

/**
 * Format sebaris: **tebal** dan *miring*. Teks di-escape lebih dulu.
 * Tanda bintang tunggal yang tidak berpasangan dibiarkan apa adanya.
 */
export function inline(value) {
  let t = esc(value);
  t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
  return t;
}

/** Ubah teks polos menjadi paragraf HTML. Baris kosong memisahkan paragraf. */
export function paragraphs(value, className = '') {
  const cls = className ? ` class="${className}"` : '';
  return String(value ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p${cls}>${inline(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Paragraf pertama saja (untuk ringkasan pendek). */
export function firstParagraph(value) {
  const parts = String(value ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[0] ?? '';
}

/** Slug URL dari judul. */
export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
export const DAYS_LONG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Tanggal "YYYY-MM-DD" → Date dalam UTC (tanpa geseran zona waktu). */
export function parseDate(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "30 Nov 2026" */
export function formatDateShort(value) {
  const d = parseDate(value);
  if (!d) return '';
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "30 November 2026" */
export function formatDateMedium(value) {
  const d = parseDate(value);
  if (!d) return '';
  return `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Kamis, 26 November 2026" */
export function formatDateLong(value) {
  const d = parseDate(value);
  if (!d) return '';
  return `${DAYS_LONG[d.getUTCDay()]}, ${formatDateMedium(value)}`;
}

/** Tanggal hari ini dalam format "YYYY-MM-DD" (waktu lokal). */
export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Angka dengan pemisah desimal koma ala Indonesia. */
export function formatNumber(value, maxFraction = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('id-ID', { maximumFractionDigits: maxFraction });
}

/** Angka dua digit dengan nol di depan. */
export function pad(value, length = 2) {
  return String(value ?? '').padStart(length, '0');
}

export function countWords(value) {
  const t = String(value ?? '').trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Estimasi menit baca. */
export function readingMinutes(text) {
  const words = countWords(text);
  return Math.max(1, Math.ceil(words / 120));
}

const NUMBER_WORDS = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'];
export function numberWord(n) {
  return NUMBER_WORDS[n] ?? String(n);
}

/** Huruf pertama menjadi kapital: "tujuh rubrik" → "Tujuh rubrik". */
export function capitalize(value) {
  const s = String(value ?? '');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** "01", "02", … */
export function padNumber(value, length = 2) {
  const n = parseInt(String(value ?? '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? String(n).padStart(length, '0') : '';
}

/** Tanggal ISO untuk sitemap/feed dari "YYYY-MM-DD". */
export function isoDateTime(value) {
  const d = parseDate(value);
  return d ? d.toISOString() : new Date().toISOString();
}
