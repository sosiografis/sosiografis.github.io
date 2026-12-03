// Komponen HTML untuk rubrik Pelajaran — dipakai build (Node) dan dashboard admin (pratinjau).

import { esc, inline, paragraphs, pad, formatDateShort } from './text.js';
import { url, referenceList } from './cards.js';
import { categoryInfo, lessonReadingTime } from './model.js';

/** Keterangan ringkas sebuah materi: jenjang, waktu baca, jumlah bagian, jumlah soal. */
export function lessonMeta(lesson) {
  const parts = [];
  if (lesson.level) parts.push(lesson.level);
  parts.push(`${lessonReadingTime(lesson)} menit baca`);
  parts.push(`${lesson.sections?.length ?? 0} bagian`);
  if (lesson.quiz?.length) parts.push(`kuis ${lesson.quiz.length} soal`);
  return parts;
}

export function lessonDescription(lesson) {
  const quiz = lesson.quiz?.length ? ` · kuis ${lesson.quiz.length} soal` : '';
  return `${lesson.summary} ${lesson.sections?.length ?? 0} bagian · ${lessonReadingTime(lesson)} menit baca${quiz}.`;
}

/** Satu materi di daftar /pelajaran/. Status progres diisi oleh JS. */
export function lessonCard(lesson, ctx, { index = 1 } = {}) {
  const info = categoryInfo(lesson.category);
  const search = [
    lesson.title,
    lesson.summary,
    info.name,
    lesson.level,
    lesson.slug,
    ...(lesson.keyTerms ?? []).map((t) => t.term),
    ...(lesson.tags ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return `<li class="lesson-card" data-lesson="${esc(lesson.slug)}" data-category="${esc(info.id)}" data-search="${esc(search)}" data-state="todo">
    <a class="lesson-card__link" href="${esc(url(ctx, `pelajaran/${lesson.slug}/`))}">
      <span class="lesson-card__num" aria-hidden="true">${pad(index)}</span>
      <span class="lesson-card__main">
        <span class="lesson-card__meta">${lessonMeta(lesson).map(esc).join(' · ')}</span>
        <strong class="lesson-card__title">${inline(lesson.title)}</strong>
        <span class="lesson-card__summary">${inline(lesson.summary)}</span>
        <span class="lesson-card__progress">
          <span class="meter" aria-hidden="true"><span class="meter__fill"></span></span>
          <span class="lesson-card__status" data-status>Belum dibaca</span>
          <span class="lesson-card__quiz" data-quiz-status></span>
        </span>
      </span>
      <span class="lesson-card__arrow" aria-hidden="true">→</span>
    </a>
  </li>`;
}

function quizQuestion(q, i) {
  const options = q.options
    .map(
      (option, k) => `<label class="quiz__opt">
          <input type="radio" name="soal-${i + 1}" value="${k}">
          <span class="quiz__opt-text">${inline(option)}</span>
        </label>`,
    )
    .join('\n');
  return `<fieldset class="quiz__q" data-quiz-q data-answer="${q.answer}">
      <legend class="quiz__question"><span class="quiz__num">${pad(i + 1)}</span><span>${inline(q.question)}</span></legend>
      <div class="quiz__options">
        ${options}
      </div>
      <p class="quiz__feedback" data-quiz-feedback hidden><span class="quiz__verdict" data-quiz-verdict></span> <span class="quiz__explain">${inline(q.explanation)}</span></p>
    </fieldset>`;
}

/** Kuis ringan di akhir bacaan. Tanpa JS, kunci jawaban dibuka lewat <details>. */
export function lessonQuiz(lesson) {
  if (!lesson.quiz?.length) return '';
  const questions = lesson.quiz.map(quizQuestion).join('\n');
  const key = lesson.quiz
    .map((q, i) => `<li><strong>${pad(i + 1)}.</strong> ${inline(q.options[q.answer] ?? '')}${q.explanation ? ` — ${inline(q.explanation)}` : ''}</li>`)
    .join('');
  return `<section class="quiz" id="kuis" data-quiz>
    <header class="quiz__head">
      <p class="eyebrow">Kuis ringan</p>
      <h2 class="quiz__title">Uji pemahamanmu</h2>
      <p class="quiz__lead">${lesson.quiz.length} soal pilihan ganda. Jawab semuanya, lalu periksa — penjelasan muncul setelah kamu menjawab.</p>
    </header>
    <form class="quiz__form" data-quiz-form novalidate>
      ${questions}
      <div class="quiz__actions">
        <button type="submit" class="btn btn--primary" data-quiz-submit>Periksa jawaban</button>
        <button type="button" class="btn btn--ghost" data-quiz-reset hidden>Ulangi kuis</button>
      </div>
      <p class="quiz__result" data-quiz-result role="status" aria-live="polite" hidden></p>
    </form>
    <details class="quiz__key" data-quiz-key>
      <summary>Lihat kunci jawaban</summary>
      <ol class="quiz__key-list">${key}</ol>
    </details>
  </section>`;
}

function tocItem(href, label, { num = '•', section = '' } = {}) {
  const attr = section ? ` data-toc="${esc(section)}"` : '';
  return `<li${attr}><a href="#${esc(href)}"><span class="toc__num" aria-hidden="true">${esc(num)}</span><span>${inline(label)}</span></a></li>`;
}

function finishBlock() {
  return `<section class="lesson-finish" id="selesai" data-lesson-finish>
      <p class="eyebrow">Akhir bacaan</p>
      <h2 class="lesson-finish__title">Sudah selesai membaca?</h2>
      <p class="lesson-finish__text">Tandai selesai supaya progresmu tercatat di perangkat ini. Tandanya bisa kamu cabut kapan saja.</p>
      <button type="button" class="btn btn--primary" data-lesson-done aria-pressed="false">
        <span class="done-icon" aria-hidden="true">○</span>
        <span data-done-label data-off="Tandai selesai dibaca" data-on="Selesai dibaca">Tandai selesai dibaca</span>
      </button>
      <p class="lesson-finish__note" data-done-note></p>
    </section>`;
}

function sideBlock(toc) {
  return `<aside class="lesson__side" aria-label="Daftar isi dan progres membaca">
      <div class="lesson__side-inner">
        <nav aria-label="Daftar isi">
          <p class="eyebrow">Daftar isi</p>
          <ol class="toc">${toc}</ol>
        </nav>
        <div class="lesson__progress">
          <p class="lesson__progress-label"><span data-progress-label>0</span>% dibaca</p>
          <div class="meter" role="progressbar" aria-label="Progres membaca materi ini" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-meter><span class="meter__fill"></span></div>
          <button type="button" class="btn btn--ghost btn--sm" data-lesson-done aria-pressed="false">
            <span class="done-icon" aria-hidden="true">○</span>
            <span data-done-label data-off="Tandai selesai" data-on="Selesai">Tandai selesai</span>
          </button>
        </div>
      </div>
    </aside>`;
}

function refsBlock(lesson, ctx) {
  const tags = (lesson.tags ?? []).length
    ? `<ul class="tags" aria-label="Tagar">${lesson.tags
        .map((t) => `<li><a href="${esc(url({ base: '/' }, `pelajaran/?q=${encodeURIComponent(t)}`))}">#${esc(t)}</a></li>`)
        .join('')}</ul>`
    : '';
  const refs = lesson.references?.length
    ? `<header class="edisi__refs-head">
        <p class="eyebrow">Rujukan</p>
        <h2>Selalu bersumber</h2>
      </header>
      ${referenceList(lesson.references)}`
    : '';
  if (!refs && !tags) return '';
  return `<section class="lesson__refs">${refs}${tags}</section>`;
}

function navBlock(prev, next, ctx) {
  const item = (lesson, kind) => {
    if (!lesson) return '';
    const info = categoryInfo(lesson.category);
    const label = kind === 'prev' ? '← Materi sebelumnya' : 'Materi berikutnya →';
    return `<a class="lesson-nav__item lesson-nav__item--${kind}" href="${esc(url(ctx, `pelajaran/${lesson.slug}/`))}">
      <span class="lesson-nav__label">${label}</span>
      <strong>${inline(lesson.title)}</strong>
      <span class="lesson-nav__meta">${esc(info.name)}</span>
    </a>`;
  };
  const fallback = (kind) =>
    `<a class="lesson-nav__item lesson-nav__item--${kind}" href="${esc(url(ctx, 'pelajaran/'))}">
      <span class="lesson-nav__label">${kind === 'prev' ? '← Daftar materi' : 'Semua materi →'}</span>
      <strong>Pelajaran</strong>
      <span class="lesson-nav__meta">Lihat semua kategori</span>
    </a>`;
  return `<nav class="lesson-nav" aria-label="Materi sekitar">
    ${prev ? item(prev, 'prev') : fallback('prev')}
    ${next ? item(next, 'next') : fallback('next')}
  </nav>`;
}

/** Halaman materi lengkap: kepala, isi, akhir bacaan, kuis, rujukan, dan navigasi. */
export function lessonArticle(lesson, ctx, { prev = null, next = null, position = 1 } = {}) {
  const info = categoryInfo(lesson.category);
  const objectives = (lesson.objectives ?? []).length
    ? `<section class="objectives" id="tujuan">
        <h2 class="objectives__title">Tujuan belajar</h2>
        <ul class="objectives__list">${lesson.objectives.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>
      </section>`
    : '';
  const sections = (lesson.sections ?? [])
    .map(
      (s, i) => `<section class="lesson-section" id="bagian-${i + 1}" data-lesson-section>
        <p class="lesson-section__num">Bagian ${pad(i + 1)}</p>
        <h2 class="lesson-section__title">${inline(s.heading)}</h2>
        ${paragraphs(s.body, 'lesson-section__text')}
      </section>`,
    )
    .join('\n');
  const keyTerms = (lesson.keyTerms ?? []).length
    ? `<section class="keyterms" id="istilah">
        <h2 class="keyterms__title">Istilah kunci</h2>
        <dl class="keyterms__list">${lesson.keyTerms
          .map((t) => `<div class="keyterms__item"><dt>${inline(t.term)}</dt><dd>${inline(t.definition)}</dd></div>`)
          .join('')}</dl>
      </section>`
    : '';
  const toc = [
    objectives ? tocItem('tujuan', 'Tujuan belajar') : '',
    ...(lesson.sections ?? []).map((s, i) => tocItem(`bagian-${i + 1}`, s.heading, { num: pad(i + 1), section: `bagian-${i + 1}` })),
    keyTerms ? tocItem('istilah', 'Istilah kunci') : '',
    tocItem('selesai', 'Tandai selesai'),
    lesson.quiz?.length ? tocItem('kuis', 'Kuis ringan') : '',
  ].join('');
  const meta = [...lessonMeta(lesson), `Terbit ${formatDateShort(lesson.date)}`].filter(Boolean);

  return `<article class="lesson" data-lesson-page="${esc(lesson.slug)}">
    <div class="readbar" aria-hidden="true"><span class="readbar__fill" data-readbar></span></div>
    <header class="page-head lesson__head">
      <p class="eyebrow">Pelajaran · ${esc(info.name)} · Materi ${pad(position)}</p>
      <h1 class="page-title lesson__title">${inline(lesson.title)}</h1>
      <p class="page-lead">${inline(lesson.summary)}</p>
      <ul class="lesson__meta" aria-label="Keterangan materi">${meta.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <p class="lesson__state" data-lesson-state data-state="todo"><span class="lesson__state-dot" aria-hidden="true"></span><span data-state-label>Belum dibaca</span></p>
    </header>
    <div class="lesson__layout">
      <div class="lesson__main">
        <div class="lesson__read" data-lesson-read>
          ${objectives}
          ${sections}
          ${keyTerms}
        </div>
        ${finishBlock()}
        ${lessonQuiz(lesson)}
        ${refsBlock(lesson, ctx)}
      </div>
      ${sideBlock(toc)}
    </div>
    ${navBlock(prev, next, ctx)}
  </article>`;
}

