// Path dasar situs. Dashboard berada di <basis>/admin/, sehingga "../" dari
// dokumen ini adalah akar situs: "/" untuk domain sendiri, "/nama-repo/"
// untuk GitHub Pages proyek.

function computeBase() {
  try {
    let p = new URL('../', document.baseURI).pathname;
    if (!p.endsWith('/')) p += '/';
    return p;
  } catch {
    return '/';
  }
}

export const BASE = computeBase();

/** URL internal situs: sitePath('edisi/slug/') → "/basis/edisi/slug/". */
export function sitePath(path = '') {
  return `${BASE}${String(path).replace(/^\/+/, '')}`;
}
