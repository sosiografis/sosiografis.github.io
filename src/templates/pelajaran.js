// Halaman rubrik Pelajaran: /pelajaran/, /pelajaran/kategori/<id>/, dan /pelajaran/<slug>/.
// Daftar materinya memakai tata letak arsip; halaman materinya memakai kerangka halaman edisi.

import { esc, inline } from '../shared/text.js';
import { url } from '../shared/cards.js';
import { categoryInfo, groupLessonsByCategory, publishedEditions, publishedLessons, lessonPosition, relatedLessons, LESSON_RUBRIC_ID } from '../shared/model.js';
import { editionRow } from '../shared/cards.js';
import { lessonCard, lessonArticle } from '../shared/lessons.js';
import { icon } from '../shared/icons.js';

function summaryBlock(total, scoped = false) {
  return `<div class="lesson-progress" data-lesson-summary>
    <p class="lesson-progress__text"><strong data-done-count>0</strong> dari <strong data-total-count>${total}</strong> materi selesai dibaca</p>
    <div class="meter" role="progressbar" aria-label="Progres membaca materi yang tampil" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-summary-meter><span class="meter__fill"></span></div>
    <p class="lesson-progress__sub">Progres baca rata-rata <span data-summary-percent>0%</span> · <span data-summary-scope>${scoped ? 'materi kategori ini' : 'seluruh materi'}</span> · tersimpan di perangkat ini</p>
    <button type="button" class="lesson-progress__reset" data-reset-progress hidden>Atur ulang progres</button>
  </div>`;
}

export function renderPelajaran(ctx, activeCategory = '') {
  const lessons = publishedLessons(ctx.lessons);
  const groups = groupLessonsByCategory(lessons);
  const active = activeCategory ? groups.find((g) => g.category.id === activeCategory) : null;
  const shown = active ? active.lessons : lessons;

  const head = active
    ? `<p class="eyebrow">Pelajaran · ${lessons.length} materi</p>
    <h1 class="page-title">${esc(active.category.name)}</h1>
    <p class="page-lead">${inline(active.category.description || 'Materi sosiologi pada kategori ini.')}</p>`
    : `<p class="eyebrow">Rubrik Pelajaran · ${lessons.length} materi · ${groups.length} kategori</p>
    <h1 class="page-title">Pelajaran</h1>
    <p class="page-lead">Materi sosiologi yang disusun sistematis sesuai kurikulum. Baca satu materi, tandai selesai, lalu uji pemahamanmu lewat kuis ringan di akhir bacaan.</p>`;

  // Chip kategori (tag materi) — sama bentuknya dengan chip rubrik di arsip.
  const chips = [
    `<a class="chip${active ? '' : ' is-active'}" href="${esc(url(ctx, 'pelajaran/'))}" data-filter="all"${active ? '' : ' aria-current="page"'}>Semua <span>${lessons.length}</span></a>`,
    ...groups.map((g) => {
      const on = g.category.id === activeCategory;
      return `<a class="chip${on ? ' is-active' : ''}" href="${esc(url(ctx, `pelajaran/kategori/${g.category.id}/`))}" data-filter="${esc(g.category.id)}"${on ? ' aria-current="page"' : ''}>${esc(g.category.name)} <span>${g.lessons.length}</span></a>`;
    }),
  ].join('');

  // Semua materi dimuat di setiap halaman (seperti arsip); yang di luar kategori disembunyikan.
  const items = lessons
    .map((lesson) => {
      const html = lessonCard(lesson, ctx, { index: lessonPosition(lesson, lessons) || 1 });
      return active && categoryInfo(lesson.category).id !== active.category.id ? html.replace('<article ', '<article hidden ') : html;
    })
    .join('\n');

  // Edisi yang membahas Pelajaran (mis. Pengantar Sosiologi) tampil di atas daftar materi.
  const editions = publishedEditions(ctx.editions).filter((ed) => ed.rubric === LESSON_RUBRIC_ID);
  const editionBlock = editions.length
    ? `<section class="section section--tight lessons-editions">
    <header class="section__head">
      <p class="eyebrow">Edisi Pelajaran</p>
      <h2 class="section__title">Pengantar lewat grafis</h2>
      <p class="section__lead">Edisi bergambar yang membuka jalan sebelum masuk ke materi.</p>
    </header>
    <div class="rows">${editions.map((ed) => editionRow(ed, ctx)).join('')}</div>
  </section>`
    : '';

  return `<section class="page-head">
    ${head}
    ${lessons.length ? summaryBlock(shown.length, Boolean(active)) : ''}
  </section>
  ${active ? '' : editionBlock}
  <section class="archive" data-lessons data-active="${esc(active ? active.category.id : 'all')}">
    <div class="archive__controls">
      <nav class="chips" aria-label="Filter kategori">${chips}</nav>
      <div class="archive__tools">
        <label class="search">
          <span class="sr-only">Cari materi</span>
          <span class="search__icon">${icon('search')}</span>
          <input type="search" id="pelajaran-cari" placeholder="Cari materi" autocomplete="off" spellcheck="false">
        </label>
        <button type="button" class="chip chip--saved" data-filter-status aria-pressed="false">Belum selesai</button>
        <button type="button" class="chip chip--saved" data-filter="saved" aria-pressed="false">Tersimpan <span data-saved-count="pelajaran">0</span></button>
      </div>
    </div>
    <p class="archive__count"><span data-visible-count>${shown.length}</span> materi</p>
    ${
      lessons.length
        ? `<div class="cards cards--archive" id="pelajaran-daftar">
${items}
    </div>
    <p class="archive__empty" data-lessons-empty hidden>Tidak ada materi yang cocok dengan pilihanmu.</p>`
        : '<p class="archive__empty">Belum ada materi. Materi baru ditambahkan lewat dashboard redaksi.</p>'
    }
  </section>`;
}

export function renderLesson(lesson, ctx) {
  const position = lessonPosition(lesson, ctx.lessons) || 1;
  const related = relatedLessons(lesson, ctx.lessons, 3).map((item) => ({ ...item, position: lessonPosition(item, ctx.lessons) || 1 }));
  return lessonArticle(lesson, ctx, { position, related });
}

export function pelajaranTitle(ctx, activeCategory = '') {
  return activeCategory ? `Pelajaran · ${categoryInfo(activeCategory).name}` : 'Pelajaran';
}

