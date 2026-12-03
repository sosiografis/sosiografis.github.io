// Halaman rubrik Pelajaran: /pelajaran/, /pelajaran/kategori/<id>/, dan /pelajaran/<slug>/.

import { esc, inline, pad, formatDateShort } from '../shared/text.js';
import { url } from '../shared/cards.js';
import { categoryId, categoryInfo, groupLessonsByCategory, publishedLessons, lessonNeighbors, lessonPosition } from '../shared/model.js';
import { lessonCard, lessonArticle } from '../shared/lessons.js';

function summaryBlock(total, scoped = false) {
  return `<div class="lesson-progress" data-lesson-summary>
    <p class="lesson-progress__text"><strong data-done-count>0</strong> dari <strong data-total-count>${total}</strong> materi selesai dibaca</p>
    <div class="meter" role="progressbar" aria-label="Progres membaca materi yang tampil" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-summary-meter><span class="meter__fill"></span></div>
    <p class="lesson-progress__sub"><span data-summary-percent>0%</span> dari <span data-summary-scope>${scoped ? 'materi kategori ini' : 'seluruh materi'}</span> sudah dibaca · tersimpan di perangkat ini</p>
    <button type="button" class="lesson-progress__reset" data-reset-progress hidden>Atur ulang progres</button>
  </div>`;
}

export function renderPelajaran(ctx, activeCategory = '') {
  const lessons = publishedLessons(ctx.lessons);
  const groups = groupLessonsByCategory(lessons);
  const active = activeCategory ? groups.find((g) => g.category.id === activeCategory) : null;
  const shown = active ? active.lessons : lessons;

  const head = active
    ? `<p class="eyebrow">Pelajaran · ${shown.length} materi</p>
    <h1 class="page-title">${esc(active.category.name)}</h1>
    <p class="page-lead">${inline(active.category.description || 'Materi sosiologi pada kategori ini.')}</p>`
    : `<p class="eyebrow">Rubrik Pelajaran · ${lessons.length} materi · ${groups.length} kategori</p>
    <h1 class="page-title">Pelajaran</h1>
    <p class="page-lead">Materi sosiologi yang disusun sistematis sesuai kurikulum. Baca satu materi, tandai selesai, lalu uji pemahamanmu lewat kuis ringan di akhir bacaan.</p>`;

  const chips = [
    `<a class="chip${active ? '' : ' is-active'}" href="${esc(url(ctx, 'pelajaran/'))}" data-filter="all"${active ? '' : ' aria-current="page"'}>Semua <span>${lessons.length}</span></a>`,
    ...groups.map((g) => {
      const on = g.category.id === activeCategory;
      return `<a class="chip${on ? ' is-active' : ''}" href="${esc(url(ctx, `pelajaran/kategori/${g.category.id}/`))}" data-filter="${esc(g.category.id)}"${on ? ' aria-current="page"' : ''}>${esc(g.category.name)} <span>${g.lessons.length}</span></a>`;
    }),
  ].join('');

  const groupHtml = (g) => {
    const cards = g.lessons.map((lesson, i) => lessonCard(lesson, ctx, { index: i + 1 })).join('\n');
    if (active) return `<ol class="lesson-list">\n${cards}\n</ol>`;
    return `<section class="lesson-group" data-category-group="${esc(g.category.id)}">
      <header class="lesson-group__head">
        <h2 class="lesson-group__title">${esc(g.category.name)}</h2>
        <p class="lesson-group__count">${pad(g.lessons.length)} materi</p>
        ${g.category.description ? `<p class="lesson-group__desc">${inline(g.category.description)}</p>` : ''}
      </header>
      <ol class="lesson-list">
${cards}
      </ol>
    </section>`;
  };
  const body = shown.length
    ? (active ? [groupHtml(active)] : groups.map(groupHtml)).join('\n')
    : '<p class="archive__empty">Belum ada materi. Materi baru ditambahkan lewat Ruang Redaksi.</p>';

  return `<section class="page-head">
    ${head}
    ${summaryBlock(shown.length, Boolean(active))}
  </section>
  <section class="lessons" data-lessons data-active="${esc(active ? active.category.id : 'all')}">
    <div class="lessons__controls">
      <nav class="chips" aria-label="Filter kategori">${chips}</nav>
      <div class="archive__tools">
        <label class="search">
          <span class="sr-only">Cari materi</span>
          <span class="search__icon" aria-hidden="true">⌕</span>
          <input type="search" id="pelajaran-cari" placeholder="Cari materi" autocomplete="off" spellcheck="false">
        </label>
        <button type="button" class="chip" data-filter-status aria-pressed="false" hidden>Belum selesai</button>
      </div>
    </div>
    <p class="archive__count"><span data-visible-count>${shown.length}</span> materi</p>
${body}
    <p class="archive__empty" data-lessons-empty hidden>Tidak ada materi yang cocok dengan pilihanmu.</p>
  </section>`;
}

export function renderLesson(lesson, ctx) {
  const { prev, next } = lessonNeighbors(lesson, ctx.lessons);
  const position = lessonPosition(lesson, ctx.lessons) || 1;
  const info = categoryInfo(lesson.category);
  return `<nav class="crumb" aria-label="Remah roti">
    <a href="${esc(url(ctx, 'pelajaran/'))}">Pelajaran</a>
    <span aria-hidden="true">/</span>
    <a href="${esc(url(ctx, `pelajaran/kategori/${info.id}/`))}">${esc(info.name)}</a>
    <span class="crumb__date">Materi ${pad(position)} · ${esc(formatDateShort(lesson.date))}</span>
  </nav>
  ${lessonArticle(lesson, ctx, { prev, next, position })}`;
}

export function pelajaranTitle(ctx, activeCategory = '') {
  return activeCategory ? `Pelajaran · ${categoryInfo(activeCategory).name}` : 'Pelajaran';
}

export { categoryId };
