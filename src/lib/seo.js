// Berkas SEO: RSS, sitemap, robots.txt.

import { esc, isoDateTime } from '../shared/text.js';
import { getRubric } from '../shared/model.js';

const xml = (s) => esc(String(s ?? ''));

export function rssFeed(ctx, editions) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  const items = editions
    .map((ed) => {
      const r = getRubric(ctx.rubrics, ed.rubric);
      const link = `${base}/edisi/${ed.slug}/`;
      return `    <item>
      <title>${xml(ed.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <pubDate>${new Date(isoDateTime(ed.date)).toUTCString()}</pubDate>
      <description>${xml(ed.summary)}</description>
      <category>${xml(r.name)}</category>
    </item>`;
    })
    .join('\n');
  const last = editions[0]?.date;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(`${site.name} — ${site.tagline}`)}</title>
    <link>${xml(`${base}/`)}</link>
    <description>${xml(site.description)}</description>
    <language>id-ID</language>
    <lastBuildDate>${new Date(isoDateTime(last)).toUTCString()}</lastBuildDate>
    <atom:link href="${xml(`${base}/feed.xml`)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}

export function sitemapXml(entries) {
  const urls = entries
    .map(
      (e) => `  <url>
    <loc>${xml(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${xml(e.lastmod)}</lastmod>` : ''}
    <changefreq>${xml(e.changefreq ?? 'weekly')}</changefreq>
    <priority>${xml(e.priority ?? '0.7')}</priority>
  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function robotsTxt(siteUrl, basePath = '/') {
  const base = siteUrl.replace(/\/$/, '');
  const path = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `User-agent: *
Allow: /
Disallow: ${path}admin/

Sitemap: ${base}/sitemap.xml
`;
}
