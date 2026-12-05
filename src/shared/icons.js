// Ikon garis 24×24 sebagai SVG sebaris — dipakai build (Node) dan dashboard admin (pratinjau).
//
// Font kit (Fraunces, Space Grotesk, Space Mono) tidak memuat panah dan tanda
// centang. Kalau simbol seperti → ↗ ☆ ✓ dibiarkan sebagai teks, tampilnya
// bergantung pada font pengganti sistem. Ikon di bawah menggantinya agar
// selalu tajam dan sewarna dengan teks di sekitarnya.

const PATHS = {
  'arrow-right': '<path d="M4 12h15M13 6l6 6-6 6"/>',
  'arrow-left': '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  'arrow-down': '<path d="M12 4v15M6 13l6 6 6-6"/>',
  'arrow-up-right': '<path d="M6 18 18 6M8 6h10v10"/>',
  'arrow-down-right': '<path d="M6 6l12 12M18 8v10H8"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
  'star-solid': '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z" fill="currentColor"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>',
};

/** Satu ikon. `className` ditambahkan di samping kelas dasar "icon". */
export function icon(name, className = '') {
  const cls = className ? `icon ${className}` : 'icon';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name] ?? ''}</svg>`;
}

/**
 * Ikon dua keadaan (mis. ☆ → ★, ○ → ✓). Keadaan aktif diatur lewat CSS dari
 * `aria-pressed` atau kelas `is-on` pada tombol induk, jadi tidak perlu JS
 * untuk menukar isi.
 */
export function stateIcon(on, off, className = '') {
  const cls = className ? `state-icon ${className}` : 'state-icon';
  return `<span class="${cls}" aria-hidden="true">${icon(on, 'icon--on')}${icon(off, 'icon--off')}</span>`;
}
