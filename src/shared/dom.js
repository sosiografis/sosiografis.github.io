// Utilitas DOM bersama (browser): dipakai situs dan dashboard admin.

/**
 * Menyesuaikan ukuran huruf blok wordmark (.band) supaya baris terpanjang
 * tepat selebar wadahnya. Pengukuran memakai elemen sonda tersembunyi
 * (tidak memicu overflow halaman). Tanpa JS, CSS memakai ukuran cadangan.
 */
export function fitBands(root = document) {
  const bands = root.querySelectorAll ? root.querySelectorAll('.band') : [];
  bands.forEach((band) => {
    const lines = Array.from(band.querySelectorAll('.band__line'));
    const width = band.clientWidth;
    if (!lines.length || !width) return;
    const cs = window.getComputedStyle(lines[0]);
    const base = parseFloat(cs.fontSize) || 16;
    const tracking = (parseFloat(cs.letterSpacing) || 0) / base;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;white-space:nowrap;';
    probe.style.font = `${cs.fontStyle} ${cs.fontWeight} 200px ${cs.fontFamily}`;
    probe.style.letterSpacing = `${(tracking * 200).toFixed(3)}px`;
    band.appendChild(probe);
    let widest = 0;
    for (const line of lines) {
      probe.textContent = line.textContent;
      widest = Math.max(widest, probe.getBoundingClientRect().width);
    }
    probe.remove();
    if (widest > 0) {
      band.style.setProperty('--band-size', `${((200 * width) / widest).toFixed(2)}px`);
    }
  });
}

/** Panggil fitBands saat ini, setelah font siap, dan saat ukuran layar berubah. */
export function watchBands(root = document) {
  fitBands(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitBands(root));
  let timer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fitBands(root), 150);
  });
}
