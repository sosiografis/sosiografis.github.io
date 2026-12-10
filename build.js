#!/usr/bin/env node
// Build Sosiografis: content/*.json → situs statis di _site/.
// Tanpa dependensi. Jalankan: npm run build

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent, validateContent, checkImages } from './src/lib/content.js';
import { emptyDir, writeText, copyDir, exists, safeJson } from './src/lib/files.js';
import { rssFeed, sitemapXml, robotsTxt } from './src/lib/seo.js';
import { layout } from './src/templates/layout.js';
import { renderHome } from './src/templates/home.js';
import { renderArsip, arsipTitle } from './src/templates/arsip.js';
import { renderEdition } from './src/templates/edisi.js';
import { renderSurat } from './src/templates/surat.js';
import { renderTentang } from './src/templates/tentang.js';
import { renderPelajaran, renderLesson, pelajaranTitle } from './src/templates/pelajaran.js';
import {
  publishedEditions,
  latestEditionNumber,
  getRubric,
  slideCount,
  readingTime,
  publishedLessons,
  groupLessonsByCategory,
  categoryInfo,
  isEditionRubric,
} from './src/shared/model.js';
import { lessonDescription } from './src/shared/lessons.js';
import { esc } from './src/shared/text.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.SITE_OUT ? path.resolve(process.env.SITE_OUT) : path.join(ROOT, '_site');

// Basis path: "/" untuk domain sendiri, "/nama-repo/" untuk GitHub Pages proyek.
const BASE = (() => {
  let b = (process.env.SITE_BASE || '/').trim().replace(/\/{2,}/g, '/');
  if (!b.startsWith('/')) b = `/${b}`;
  if (!b.endsWith('/')) b += '/';
  return b;
})();
// URL publik yang sebenarnya (opsional): menimpa site.url di content/site.json.
const SITE_URL = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');

function homeJsonLd(ctx) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  return safeJson({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${base}/#organisasi`,
        name: site.name,
        url: `${base}/`,
        description: site.description,
      },
      {
        '@type': 'WebSite',
        '@id': `${base}/#situs`,
        url: `${base}/`,
        name: site.name,
        alternateName: site.tagline,
        inLanguage: 'id-ID',
        description: site.description,
        publisher: { '@id': `${base}/#organisasi` },
      },
    ],
  });
}

function editionJsonLd(ctx, ed) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  const r = getRubric(ctx.rubrics, ed.rubric);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: ed.title,
    description: ed.summary,
    datePublished: ed.date,
    dateModified: ed.date,
    inLanguage: 'id-ID',
    articleSection: r.name,
    keywords: (ed.tags ?? []).join(', '),
    author: { '@type': 'Organization', name: site.name, url: `${base}/` },
    publisher: { '@type': 'Organization', name: site.name, url: `${base}/` },
    mainEntityOfPage: `${base}/edisi/${ed.slug}/`,
    isPartOf: { '@type': 'WebSite', name: site.name, url: `${base}/` },
  };
  if (ed.cover?.image) data.image = [new URL(ed.cover.image, `${base}/`).toString()];
  if (ed.type === 'quote' && ed.quote?.text) {
    data.hasPart = {
      '@type': 'Quotation',
      text: ed.quote.text,
      creator: { '@type': 'Person', name: ed.quote.author },
    };
  }
  return safeJson(data);
}

function pelajaranJsonLd(ctx, lessons, category = null) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  const name = category ? `Pelajaran · ${category.name}` : 'Pelajaran';
  return safeJson({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description: category?.description || 'Materi sosiologi sesuai kurikulum, lengkap dengan progres membaca dan kuis ringan.',
    url: category ? `${base}/pelajaran/kategori/${category.id}/` : `${base}/pelajaran/`,
    inLanguage: 'id-ID',
    isPartOf: { '@type': 'WebSite', name: site.name, url: `${base}/` },
    hasPart: lessons.map((lesson) => ({
      '@type': 'LearningResource',
      name: lesson.title,
      description: lesson.summary,
      url: `${base}/pelajaran/${lesson.slug}/`,
      learningResourceType: 'Materi',
      about: categoryInfo(lesson.category).name,
    })),
  });
}

function lessonJsonLd(ctx, lesson) {
  const { site } = ctx;
  const base = site.url.replace(/\/$/, '');
  return safeJson({
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: lesson.title,
    description: lesson.summary,
    datePublished: lesson.date,
    dateModified: lesson.date,
    inLanguage: 'id-ID',
    learningResourceType: 'Materi',
    educationalLevel: lesson.level || undefined,
    about: categoryInfo(lesson.category).name,
    keywords: (lesson.tags ?? []).join(', '),
    author: { '@type': 'Organization', name: site.name, url: `${base}/` },
    publisher: { '@type': 'Organization', name: site.name, url: `${base}/` },
    mainEntityOfPage: `${base}/pelajaran/${lesson.slug}/`,
    isPartOf: { '@type': 'WebSite', name: site.name, url: `${base}/` },
    hasPart: lesson.quiz.length ? { '@type': 'Quiz', name: `Kuis: ${lesson.title}`, numberOfQuestions: lesson.quiz.length } : undefined,
  });
}

function notFound(ctx) {
  return `<section class="notfound">
    <p class="eyebrow">404</p>
    <h1 class="page-title">Halaman tidak ditemukan.</h1>
    <p class="page-lead">Edisi ini mungkin sudah pindah, atau tautannya keliru.</p>
    <div class="cta">
      <a class="btn btn--primary" href="${esc(ctx.base)}">Kembali ke beranda</a>
      <a class="btn btn--ghost" href="${esc(ctx.base)}arsip/">Buka arsip</a>
    </div>
  </section>`;
}

async function main() {
  const started = Date.now();
  const content = await loadContent(ROOT);
  if (SITE_URL) content.site = { ...content.site, url: SITE_URL };
  const { errors, warnings } = validateContent(content);
  if (content.lessonsMissing) warnings.push('content/lessons.json belum ada; rubrik Pelajaran kosong.');
  const images = await checkImages(ROOT, content);
  for (const src of images.missing) errors.push(`Gambar tidak ditemukan di assets/: ${src}`);

  if (warnings.length) {
    console.log(`\nPeringatan (${warnings.length}):`);
    for (const w of warnings) console.log(`  · ${w}`);
  }
  if (errors.length) {
    console.error(`\nBuild gagal — ${errors.length} masalah pada konten:`);
    for (const e of errors) console.error(`  ✗ ${e}`);
    process.exit(1);
  }

  const ctx = { ...content, base: BASE };
  const { site } = ctx;
  const published = publishedEditions(ctx.editions);
  const lessons = publishedLessons(ctx.lessons);
  const lessonGroups = groupLessonsByCategory(lessons);
  const latestEdition = published.length ? latestEditionNumber(published) : '';
  const base = site.url.replace(/\/$/, '');
  const lastmod = published[0]?.date ?? new Date().toISOString().slice(0, 10);

  await emptyDir(OUT);
  const written = [];
  const page = async (relPath, opts) => {
    await writeText(path.join(OUT, relPath), layout({ ctx, latestEdition, ...opts }));
    written.push(relPath);
  };

  // Beranda
  await page('index.html', {
    title: '',
    description: site.description,
    path: '/',
    active: 'beranda',
    bodyClass: 'page page--home',
    jsonLd: homeJsonLd(ctx),
    content: renderHome(ctx),
  });

  // Arsip (semua + per rubrik)
  await page('arsip/index.html', {
    title: arsipTitle(ctx),
    description: 'Arsip seluruh edisi Sosiografis: Kamus Saku, Bedah Gejala, Data Bicara, Jejak Pemikir, dan Kutipan Redaksi.',
    path: '/arsip/',
    active: 'arsip',
    bodyClass: 'page page--arsip',
    content: renderArsip(ctx),
  });
  for (const r of ctx.rubrics) {
    if (!isEditionRubric(r)) continue;
    await page(`arsip/${r.id}/index.html`, {
      title: arsipTitle(ctx, r.id),
      description: `${r.name} — ${r.description}`,
      path: `/arsip/${r.id}/`,
      active: 'arsip',
      bodyClass: 'page page--arsip',
      content: renderArsip(ctx, r.id),
    });
  }

  // Tentang
  await page('tentang/index.html', {
    title: 'Tentang',
    description: site.about?.lead ?? site.description,
    path: '/tentang/',
    active: 'tentang',
    bodyClass: 'page page--tentang',
    content: renderTentang(ctx),
  });

  // Surat Pembaca
  await page('surat-pembaca/index.html', {
    title: 'Surat Pembaca',
    description: site.lettersPage?.intro ?? site.description,
    path: '/surat-pembaca/',
    active: 'surat',
    bodyClass: 'page page--surat',
    ogImage: site.lettersPage?.image || '',
    content: renderSurat(ctx),
  });

  // Pelajaran (rubrik): daftar, per kategori, dan tiap materi
  await page('pelajaran/index.html', {
    title: 'Pelajaran',
    description: 'Materi sosiologi yang disusun sistematis sesuai kurikulum: pengantar, konsep dasar, sosiologi tematik, sosiologi agama. Lengkap dengan progres membaca dan kuis ringan.',
    path: '/pelajaran/',
    active: 'pelajaran',
    bodyClass: 'page page--pelajaran',
    jsonLd: pelajaranJsonLd(ctx, lessons),
    content: renderPelajaran(ctx),
  });
  for (const group of lessonGroups) {
    await page(`pelajaran/kategori/${group.category.id}/index.html`, {
      title: pelajaranTitle(ctx, group.category.id),
      description: group.category.description || `Materi Pelajaran kategori ${group.category.name}.`,
      path: `/pelajaran/kategori/${group.category.id}/`,
      active: 'pelajaran',
      bodyClass: 'page page--pelajaran',
      jsonLd: pelajaranJsonLd(ctx, group.lessons, group.category),
      content: renderPelajaran(ctx, group.category.id),
    });
  }
  for (const lesson of lessons) {
    await page(`pelajaran/${lesson.slug}/index.html`, {
      title: lesson.title,
      description: lessonDescription(lesson),
      path: `/pelajaran/${lesson.slug}/`,
      active: 'pelajaran',
      bodyClass: 'page page--materi',
      ogType: 'article',
      jsonLd: lessonJsonLd(ctx, lesson),
      content: renderLesson(lesson, ctx),
    });
  }

  // Edisi
  for (const ed of published) {
    const desc = `${ed.summary} ${slideCount(ed)} slide · ${readingTime(ed)} menit baca.`;
    await page(`edisi/${ed.slug}/index.html`, {
      title: ed.title,
      description: desc,
      path: `/edisi/${ed.slug}/`,
      bodyClass: 'page page--edisi',
      ogType: 'article',
      ogImage: ed.cover?.image || '',
      jsonLd: editionJsonLd(ctx, ed),
      content: renderEdition(ed, ctx),
    });
  }

  // 404
  await page('404.html', {
    title: 'Halaman tidak ditemukan',
    description: site.description,
    path: '/404.html',
    bodyClass: 'page page--404',
    content: notFound(ctx),
  });

  // Aset
  await copyDir(path.join(ROOT, 'src/styles'), path.join(OUT, 'css'));
  await copyDir(path.join(ROOT, 'src/scripts'), path.join(OUT, 'js'));
  await copyDir(path.join(ROOT, 'assets/img'), path.join(OUT, 'img'));
  // Aset Kantor Virtual (slide sosial + video) ikut terbit agar Buffer & Pages
  // bisa mengambilnya dari URL publik. Bila folder belum ada, lewati saja.
  if (await exists(path.join(ROOT, 'assets/social'))) {
    await copyDir(path.join(ROOT, 'assets/social'), path.join(OUT, 'assets/social'));
  }
  await copyDir(path.join(ROOT, 'assets/fonts'), path.join(OUT, 'fonts'));
  await copyDir(path.join(ROOT, 'assets/logo'), path.join(OUT, 'logo'));
  await copyDir(path.join(ROOT, 'src/shared'), path.join(OUT, 'shared'));
  if (await exists(path.join(ROOT, 'src/static'))) {
    await copyDir(path.join(ROOT, 'src/static'), OUT);
  }

  // Dashboard admin (statis) + modul bersama
  if (await exists(path.join(ROOT, 'src/admin'))) {
    await copyDir(path.join(ROOT, 'src/admin'), path.join(OUT, 'admin'));
  }

  // SEO
  await writeText(path.join(OUT, 'feed.xml'), rssFeed(ctx, published, lessons));
  const entries = [
    { loc: `${base}/`, lastmod, priority: '1.0' },
    { loc: `${base}/arsip/`, lastmod, priority: '0.9' },
    ...ctx.rubrics
      .filter(isEditionRubric)
      .map((r) => ({ loc: `${base}/arsip/${r.id}/`, lastmod, priority: '0.7' })),
    { loc: `${base}/pelajaran/`, lastmod, priority: '0.9' },
    ...lessonGroups.map((g) => ({ loc: `${base}/pelajaran/kategori/${g.category.id}/`, lastmod, priority: '0.7' })),
    ...lessons.map((l) => ({ loc: `${base}/pelajaran/${l.slug}/`, lastmod: l.date, priority: '0.8', changefreq: 'monthly' })),
    { loc: `${base}/tentang/`, lastmod, priority: '0.8', changefreq: 'monthly' },
    { loc: `${base}/surat-pembaca/`, lastmod, priority: '0.8' },
    ...published.map((ed) => ({ loc: `${base}/edisi/${ed.slug}/`, lastmod: ed.date, priority: '0.8', changefreq: 'monthly' })),
  ];
  await writeText(path.join(OUT, 'sitemap.xml'), sitemapXml(entries));
  await writeText(path.join(OUT, 'robots.txt'), robotsTxt(site.url, BASE));
  await writeText(path.join(OUT, '.nojekyll'), '');

  const ms = Date.now() - started;
  console.log(
    `\nBuild selesai: ${written.length} halaman · ${published.length} edisi terbit · ${lessons.length} materi pelajaran · ${ctx.letters.filter((l) => l.status === 'published').length} surat → ${path.relative(process.cwd(), OUT) || OUT} (${ms} ms)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
