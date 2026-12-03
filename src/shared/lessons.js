// Komponen HTML untuk rubrik Pelajaran — dipakai build (Node) dan dashboard admin (pratinjau).
//
// Penyajiannya mengikuti rubrik lain: kartu arsip di daftar, dan kerangka halaman edisi
// (remah roti, kepala halaman, aksi, rujukan, "Baca juga") di halaman materi. Yang berbeda
// hanya fitur tambahannya: progres membaca, tag kategori, dan kuis ringan.

import { esc, inline, paragraphs, pad, formatDateShort } from './text.js';
import { url, monogram, referenceList } from './cards.js';
import { LESSON_RUBRIC_ID, categoryInfo, getRubric, lessonReadingTime } from './model.js';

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

/** Kunci simpanan sebuah materi (dipakai tombol "Simpan" seperti edisi). */
export function lessonSaveKey(slug) {
  return `${LESSON_RUBRIC_ID}:${slug}`;
}

/**
 * Satu materi sebagai kartu — bentuknya sama dengan kartu arsip, ditambah
 * keterangan progres. `plain` dipakai untuk "Baca juga" (tanpa tombol simpan
 * dan tanpa atribut filter). Status progres diisi oleh JS.
 */
export function lessonCard(lesson, ctx, { index = 1, plain = false } = {}) {
  const info = categoryInfo(lesson.category);
  const rubric = getRubric(ctx.rubrics, LESSON_RUBRIC_ID);
  const search = [
    lesson.title,
    lesson.summary,
    rubric.name,
    info.name,
    lesson.level,
    lesson.slug,
    ...(lesson.keyTerms ?? []).map((t) => t.term),
    ...(lesson.tags ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const inner = `<a class="card__link" href="${esc(url(ctx, `pelajaran/${lesson.slug}/`))}">
      <span class="card__thumb">${monogram(rubric, 'monogram--card')}</span>
      <span class="card__main">
        <span class="card__rubric">${esc(rubric.name)}<span class="card__edition">${esc(info.name)}${lesson.level ? ` · ${esc(lesson.level)}` : ''}</span></span>
        <strong class="card__title">${inline(lesson.title)}</strong>
        <span class="card__summary">${inline(lesson.summary)}</span>
        <span class="card__meta">Materi ${pad(index)} · ${lessonReadingTime(lesson)} menit baca${lesson.quiz?.length ? ` · kuis ${lesson.quiz.length} soal` : ''} · ${esc(formatDateShort(lesson.date))}</span>
        <span class="card__progress">
          <span class="meter" aria-hidden="true"><span class="meter__fill"></span></span>
          <span class="card__progress-status" data-status>Belum dibaca</span>
          <span class="card__progress-quiz" data-quiz-status></span>
        </span>
      </span>
      <span class="card__arrow" aria-hidden="true">→</span>
    </a>`;
  if (plain) return `<article class="card" data-lesson="${esc(lesson.slug)}" data-state="todo">${inner}</article>`;
  return `<article class="card card--archive" data-lesson="${esc(lesson.slug)}" data-slug="${esc(lesson.slug)}" data-category="${esc(info.id)}" data-search="${esc(search)}" data-state="todo">
    ${inner}
    <button type="button" class="card__save" data-save="${esc(lessonSaveKey(lesson.slug))}" aria-pressed="false" aria-label="Simpan “${esc(lesson.title)}”">
      <span class="card__save-icon" aria-hidden="true">☆</span>
    </button>
  </article>`;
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

function refsBlock(lesson, ctx) {
  const tags = (lesson.tags ?? []).length
    ? `<ul class="tags" aria-label="Tagar">${lesson.tags
        .map((t) => `<li><a href="${esc(url(ctx, `pelajaran/?q=${encodeURIComponent(t)}`))}">#${esc(t)}</a></li>`)
        .join('')}</ul>`
    : '';
  return `<section class="edisi__refs">
      <header class="edisi__refs-head">
        <p class="eyebrow">Rujukan</p>
        <h2>Selalu bersumber</h2>
        <p>Nama, tahun, judul. Setiap klaim di materi ini bisa kamu telusuri sendiri.</p>
      </header>
      ${referenceList(lesson.references)}
      ${tags}
    </section>`;
}

/**
 * Halaman materi: kerangkanya sama dengan halaman edisi (remah roti, kepala halaman,
 * aksi simpan/bagikan, rujukan, "Baca juga"). Isi bacanya berupa teks, dengan progres
 * membaca di kepala halaman, tanda selesai di akhir bacaan, dan kuis ringan.
 */
export function lessonArticle(lesson, ctx, { position = 1, related = [] } = {}) {
  const info = categoryInfo(lesson.category);
  const rubric = getRubric(ctx.rubrics, LESSON_RUBRIC_ID);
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
  const relatedCards = related.map((item) => lessonCard(item, ctx, { index: item.position ?? 1, plain: true })).join('\n');

  return `<article class="edisi lesson" data-lesson-page="${esc(lesson.slug)}">
    <div class="readbar" aria-hidden="true"><span class="readbar__fill" data-readbar></span></div>
    <nav class="crumb" aria-label="Remah roti">
      <a href="${esc(url(ctx, 'pelajaran/'))}">${esc(rubric.name)}</a>
      <span aria-hidden="true">/</span>
      <a href="${esc(url(ctx, `pelajaran/kategori/${info.id}/`))}">${esc(info.name)}</a>
      <span class="crumb__date">Materi ${pad(position)} · ${esc(formatDateShort(lesson.date))}</span>
    </nav>
    <header class="page-head lesson__head">
      <p class="eyebrow">${esc(rubric.name)} · ${esc(info.name)} · Materi ${pad(position)}</p>
      <h1 class="page-title lesson__title">${inline(lesson.title)}</h1>
      <p class="page-lead">${inline(lesson.summary)}</p>
      <ul class="lesson__meta" aria-label="Keterangan materi">${lessonMeta(lesson).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <div class="lesson-progress" data-lesson-state data-state="todo">
        <p class="lesson-progress__text" data-state-label>Belum dibaca</p>
        <div class="meter" role="progressbar" aria-label="Progres membaca materi ini" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-meter><span class="meter__fill"></span></div>
        <p class="lesson-progress__sub"><span data-progress-label>0</span>% dibaca · tersimpan di perangkat ini</p>
      </div>
    </header>
    <div class="lesson__body">
      <div class="lesson__read" data-lesson-read>
        ${objectives}
        ${sections}
        ${keyTerms}
      </div>
      ${finishBlock()}
      ${lessonQuiz(lesson)}
    </div>
    <div class="edisi__actions">
      <button type="button" class="btn btn--ghost" data-save="${esc(lessonSaveKey(lesson.slug))}" aria-pressed="false">
        <span class="save-icon" aria-hidden="true">☆</span> <span data-save-label data-off="Simpan materi" data-on="Tersimpan">Simpan materi</span>
      </button>
      <button type="button" class="btn btn--ghost" data-share>Bagikan <span aria-hidden="true">↗</span></button>
    </div>
    ${refsBlock(lesson, ctx)}
    ${
      related.length
        ? `<section class="related">
      <header class="section__head">
        <p class="eyebrow">Baca juga</p>
        <h2 class="section__title">Materi lain di rubrik ${esc(rubric.name)}</h2>
      </header>
      <div class="cards">
${relatedCards}
      </div>
    </section>`
        : ''
    }
  </article>`;
}
