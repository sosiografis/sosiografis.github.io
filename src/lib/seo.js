// Berkas SEO: RSS, sitemap, robots.txt.

import { esc, isoDateTime, parseDate } from '../shared/text.js';
import { getRubric, categoryInfo } from '../shared/model.js';

const xml = (s) => esc(String(s ?? ''));

const time = (date) => parseDate(date)?.getTime() ?? 0;

export function rssFeed(ctx, editions, lessons = []) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  const sorted = [
    ...editions.map((ed) => ({
      date: ed.date,
      title: ed.title,
      link: `${base}/edisi/${ed.slug}/`,
      description: ed.summary,
      category: getRubric(ctx.rubrics, ed.rubric).name,
    })),
    ...lessons.map((lesson) => ({
      date: lesson.date,
      title: lesson.title,
      link: `${base}/pelajaran/${lesson.slug}/`,
      description: lesson.summary,
      category: `Pelajaran · ${categoryInfo(lesson.category).name}`,
    })),
  ].sort((a, b) => time(b.date) - time(a.date));
  const items = sorted
    .map(
      (item) => `    <item>
      <title>${xml(item.title)}</title>
      <link>${xml(item.link)}</link>
      <guid isPermaLink="true">${xml(item.link)}</guid>
      <pubDate>${new Date(isoDateTime(item.date)).toUTCString()}</pubDate>
      <description>${xml(item.description)}</description>
      <category>${xml(item.category)}</category>
    </item>`,
    )
    .join('\n');
  const last = sorted[0]?.date;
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
