// Kerangka halaman: <head>, masthead, footer.

import { esc } from '../shared/text.js';
import { url } from '../shared/cards.js';
import { logoUrl } from '../shared/brand.js';
import { icon } from '../shared/icons.js';
import { latestEditionNumber, rubricHref } from '../shared/model.js';

export const NAV = [
  { id: 'beranda', label: 'Beranda', path: '' },
  { id: 'arsip', label: 'Arsip', path: 'arsip/' },
  { id: 'pelajaran', label: 'Pelajaran', path: 'pelajaran/' },
  { id: 'surat', label: 'Surat Pembaca', path: 'surat-pembaca/' },
  { id: 'tentang', label: 'Tentang', path: 'tentang/' },
];

function masthead(ctx, active, latestEdition) {
  const { site } = ctx;
  const today = new Date();
  const dateText = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(today);
  const iso = today.toISOString().slice(0, 10);
  const links = NAV.map(
    (item) => `<li><a href="${esc(url(ctx, item.path))}"${item.id === active ? ' aria-current="page"' : ''}>${esc(item.label)}</a></li>`,
  ).join('');
  return `<header class="masthead">
    <div class="masthead__dateline">
      <span class="masthead__vol">Vol. ${esc(site.volume)}${latestEdition ? ` · Edisi ${esc(latestEdition)}` : ''}</span>
      <time class="masthead__date" datetime="${iso}">${esc(dateText)}</time>
    </div>
    <div class="masthead__brand">
      <a class="wordmark" href="${esc(url(ctx, ''))}"><img src="${esc(logoUrl(ctx, 'wordmark'))}" alt="${esc(site.name)}" width="743" height="186"></a>
      <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="nav-utama">
        <span>Menu</span>
        <span class="nav-toggle__bars" aria-hidden="true"></span>
      </button>
      <nav class="nav" id="nav-utama" aria-label="Navigasi utama">
        <ul>${links}</ul>
      </nav>
    </div>
  </header>`;
}

function footer(ctx) {
  const { site, rubrics, letters } = ctx;
  const year = new Date().getUTCFullYear();
  const nav = NAV.map((item) => `<li><a href="${esc(url(ctx, item.path))}">${esc(item.label)}</a></li>`).join('');
  const rubrik = rubrics
    .map((r) => {
      return `<li><a href="${esc(url(ctx, rubricHref(r)))}">${esc(r.name)}</a></li>`;
    })
    .join('');
  const socials = (site.socials ?? [])
    .filter((s) => s.url)
    .map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.platform)} <span class="footer__handle">${esc(s.handle)}</span></a></li>`)
    .join('');
  return `<footer class="footer">
    <div class="footer__top">
      <div class="footer__brand">
        <a class="footer__wordmark" href="${esc(url(ctx, ''))}"><img src="${esc(logoUrl(ctx, 'wordmarkReversed'))}" alt="${esc(site.name)}" width="743" height="186"></a>
        <p class="footer__note">${esc(site.footer?.note ?? '')}</p>
      </div>
      <nav class="footer__col" aria-label="Navigasi">
        <h2 class="footer__heading">Navigasi</h2>
        <ul>${nav}</ul>
      </nav>
      <nav class="footer__col footer__col--rubrik" aria-label="Rubrik">
        <h2 class="footer__heading">Rubrik</h2>
        <ul>${rubrik}</ul>
        <a class="footer__more" href="${esc(url(ctx, 'arsip/'))}">Semua rubrik ${icon('arrow-right', 'icon--sm')}</a>
      </nav>
      <div class="footer__col">
        <h2 class="footer__heading">Ikuti</h2>
        <ul>${socials}</ul>
      </div>
    </div>
    <div class="footer__mark" aria-hidden="true"><img src="${esc(logoUrl(ctx, 'lockupReversed'))}" alt="" width="1200" height="400" loading="lazy" decoding="async"></div>
    <div class="footer__bottom">
      <span>© ${year} ${esc(site.name)} · EST. ${esc(site.established)}</span>
      <span class="footer__links">
        <a href="${esc(url(ctx, 'feed.xml'))}">RSS</a>
        <a href="${esc(url(ctx, 'admin/'))}">Ruang Redaksi</a>
      </span>
    </div>
  </footer>`;
}

export function layout({
  ctx,
  title,
  description,
  path: pagePath,
  active = '',
  bodyClass = '',
  ogType = 'website',
  ogImage = '',
  jsonLd = '',
  content,
  latestEdition,
}) {
  const { site } = ctx;
  const fullTitle = title ? `${title} — ${site.name}` : `${site.name} — ${site.tagline}`;
  const desc = description || site.description;
  const siteUrl = `${site.url.replace(/\/+$/, '')}/`;
  const canonical = new URL(pagePath.replace(/^\//, ''), siteUrl).toString();
  const image = new URL((ogImage || 'img/kerumunan.webp').replace(/^\//, ''), siteUrl).toString();
  return `<!doctype html>
<html lang="id" class="no-js">
<head>
  <meta charset="utf-8">
  <script>document.documentElement.classList.replace("no-js","js")</script>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:site_name" content="${esc(site.name)}">
  <meta property="og:type" content="${esc(ogType)}">
  <meta property="og:title" content="${esc(fullTitle)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:locale" content="id_ID">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(fullTitle)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(image)}">
  <meta name="theme-color" content="#f4eee1">
  <link rel="icon" href="${esc(url(ctx, 'favicon.svg'))}" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${esc(site.name)}" href="${esc(url(ctx, 'feed.xml'))}">
  <link rel="preload" href="${esc(url(ctx, 'fonts/fraunces-900.woff2'))}" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${esc(url(ctx, 'fonts/space-grotesk-400.woff2'))}" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${esc(url(ctx, 'css/site.css'))}">
  ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
</head>
<body class="${esc(bodyClass)}">
  <a class="skip" href="#isi">Lompat ke isi</a>
  ${masthead(ctx, active, latestEdition)}
  <main id="isi">
${content}
  </main>
  ${footer(ctx)}
  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
  <script type="module" src="${esc(url(ctx, 'js/site.js'))}"></script>
</body>
</html>
`;
}
