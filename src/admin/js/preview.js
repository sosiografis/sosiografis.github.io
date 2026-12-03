// Pratinjau langsung: markup situs ditampilkan di iframe dengan CSS situs yang asli.

import { h } from './ui.js';
import { mediaUrl } from './store.js';
import { BASE } from './base.js';

const IMG_PREFIX = `${BASE}img/`;
const imgRe = new RegExp(`src="${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}img/([^"]+)"`, 'g');

const SHELL = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="../css/site.css">
<style>
  html { scroll-behavior: auto; }
  body { margin: 0; padding: 1.25rem 1rem 2rem; background: var(--paper); overflow-x: hidden; }
  .pv-chart { max-width: 34rem; margin: 0 auto 1.5rem; }
  .deck { padding: 0; }
  .deck__viewport { overflow: visible; }
  .deck__track { flex-direction: column; align-items: center; gap: 1.25rem; padding: 0; }
  .slide { flex: none; scroll-snap-align: none; }
  .slide__hint--button { pointer-events: none; }
  .letter { max-width: 34rem; margin: 0 auto; }
  .readbar { display: none; }
  .lesson__side { position: static; }
  .lesson__layout { padding-right: 0; padding-left: 0; }
  .pv-note { max-width: 34rem; margin: 0 auto; padding: 2rem 1rem; text-align: center; color: var(--ink-3); font-size: .9rem; }
</style>
</head>
<body>
<div id="pv"></div>
<script type="module">
import { fitBands, watchBands } from '../shared/dom.js';
const root = document.getElementById('pv');
watchBands(document);
document.addEventListener('error', (event) => {
  const img = event.target;
  if (!img || img.tagName !== 'IMG' || img.dataset.retried) return;
  img.dataset.retried = '1';
  parent.postMessage({ type: 'pv:img-error', src: img.getAttribute('src') }, '*');
}, true);
window.addEventListener('message', (event) => {
  if (event.source !== parent || !event.data) return;
  if (event.data.type === 'pv:img-fix') {
    for (const img of document.querySelectorAll('img')) {
      if (img.dataset.retried && img.getAttribute('src') === event.data.src) img.src = event.data.url;
    }
    return;
  }
  if (event.data.type !== 'pv:update') return;
  root.innerHTML = event.data.html;
  fitBands(document);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitBands(document));
  window.scrollTo(0, 0);
});
parent.postMessage({ type: 'pv:ready' }, '*');
</script>
</body>
</html>`;

/** Ganti path gambar repo dengan URL blob agar pratinjau tidak bergantung pada situs publik. */
async function localizeImages(html) {
  const names = [...html.matchAll(imgRe)].map((m) => m[1]);
  if (!names.length) return html;
  const urls = await Promise.all([...new Set(names)].map((name) => mediaUrl(`img/${name}`).catch(() => '')));
  const map = new Map([...new Set(names)].map((name, i) => [name, urls[i]]));
  return html.replace(imgRe, (match, name) => {
    const url = map.get(name);
    return url ? `src="${url}"` : match;
  });
}

export function createPreview(label = 'Pratinjau') {
  const frame = h('iframe', { class: 'adm-preview__frame', title: label });
  const el = h(
    'div',
    { class: 'adm-preview' },
    h('div', { class: 'adm-preview__head' }, h('span', { class: 'adm-eyebrow' }, 'Pratinjau'), h('span', { class: 'adm-preview__note' }, 'Gaya situs sebenarnya')),
    frame,
  );
  let ready = false;
  let pending = null;
  let seq = 0;

  const onMessage = (event) => {
    if (event.source !== frame.contentWindow) return;
    if (event.data?.type === 'pv:ready') {
      ready = true;
      if (pending !== null) frame.contentWindow.postMessage({ type: 'pv:update', html: pending }, '*');
      return;
    }
    if (event.data?.type === 'pv:img-error') {
      const src = String(event.data.src || '');
      if (!src.startsWith(IMG_PREFIX)) return;
      mediaUrl(`img/${src.slice(IMG_PREFIX.length)}`, { repo: true })
        .then((url) => {
          if (url) frame.contentWindow.postMessage({ type: 'pv:img-fix', src, url }, '*');
        })
        .catch(() => {});
    }
  };
  window.addEventListener('message', onMessage);
  frame.srcdoc = SHELL;

  return {
    el,
    /** Tampilkan markup baru (HTML dari modul cards/chart). */
    update(html) {
      const id = ++seq;
      pending = html;
      localizeImages(html)
        .then((resolved) => {
          if (id !== seq) return;
          pending = resolved;
          if (ready) frame.contentWindow.postMessage({ type: 'pv:update', html: resolved }, '*');
        })
        .catch(() => {});
    },
    destroy() {
      window.removeEventListener('message', onMessage);
      seq += 1;
    },
  };
}
