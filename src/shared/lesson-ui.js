// Interaksi rubrik Pelajaran di browser: progres membaca, tanda selesai, kuis,
// dan filter di halaman daftar. Tanpa dependensi; logika penyimpanannya ada di
// lesson-progress.js supaya bisa diuji tanpa browser.
//
// Halaman daftar memakai kontrak yang sama dengan arsip (kartu .card--archive,
// chip [data-filter], pencarian, hitungan, pesan kosong). Yang tambahan hanya
// filter kategori, filter "Belum selesai", dan progres.

import { loadProgress, saveProgress, lessonState, recordProgress, setDone, recordQuiz, summarize, readFraction, gradeQuiz } from './lesson-progress.js';

const $$ = (sel, root) => Array.from(root.querySelectorAll(sel));
const LESSON_PREFIX = 'pelajaran:';

function statusText(entry) {
  if (entry.done) return 'Selesai dibaca';
  if (entry.progress > 0) return `${entry.progress}% dibaca`;
  return 'Belum dibaca';
}

/** Isi keterangan progres pada satu kartu materi. */
function paintCard(item, entry) {
  const percent = entry.done ? 100 : entry.progress;
  item.dataset.state = entry.done ? 'done' : percent > 0 ? 'reading' : 'todo';
  item.querySelector('.meter__fill')?.style.setProperty('--p', `${percent}%`);
  const status = item.querySelector('[data-status]');
  if (status) status.textContent = statusText(entry);
  const quiz = item.querySelector('[data-quiz-status]');
  if (quiz) quiz.textContent = entry.quiz ? `Kuis ${entry.quiz.score}/${entry.quiz.total}` : '';
}

function formatDoneAt(iso, win) {
  if (!iso) return '';
  const date = new win.Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new win.Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  } catch {
    return '';
  }
}

/* ---------- Halaman daftar: /pelajaran/ dan /pelajaran/kategori/<id>/ ---------- */

export function initLessonIndex({ root = document, storage = null, win = window, siteRoot = '', isSaved = () => false } = {}) {
  const section = root.querySelector('[data-lessons]');
  if (!section) return null;
  const state = loadProgress(storage);
  const items = $$('[data-lesson]', section);
  const chips = $$('[data-filter]', section);
  const statusChip = section.querySelector('[data-filter-status]');
  const search = section.querySelector('#pelajaran-cari');
  const count = section.querySelector('[data-visible-count]');
  const empty = section.querySelector('[data-lessons-empty]');
  const summary = root.querySelector('[data-lesson-summary]');
  let filter = section.getAttribute('data-active') || 'all';
  let onlyTodo = false;
  let query = '';
  let armed = 0;

  const pathFor = (f) => {
    try {
      return new win.URL(f === 'all' || f === 'saved' ? 'pelajaran/' : `pelajaran/kategori/${f}/`, siteRoot || win.location.href).pathname;
    } catch {
      return win.location.pathname;
    }
  };

  /** Materi yang masuk lingkup tampilan: semua, satu kategori, atau yang tersimpan. */
  const inScope = (item) => filter === 'all' || filter === 'saved' || item.getAttribute('data-category') === filter;

  /** Ringkasan progres untuk materi yang sedang ditampilkan. */
  const paintSummary = () => {
    if (!summary) return;
    const scoped = items.filter(inScope).map((item) => item.getAttribute('data-lesson'));
    const sum = summarize(state, scoped);
    const set = (sel, value) => {
      const el = summary.querySelector(sel);
      if (el) el.textContent = value;
    };
    set('[data-done-count]', String(sum.done));
    set('[data-total-count]', String(sum.total));
    set('[data-summary-percent]', `${sum.percent}%`);
    set('[data-summary-scope]', filter === 'all' || filter === 'saved' ? 'seluruh materi' : 'materi kategori ini');
    const meter = summary.querySelector('[data-summary-meter]');
    meter?.querySelector('.meter__fill')?.style.setProperty('--p', `${sum.percent}%`);
    meter?.setAttribute('aria-valuenow', String(sum.percent));
    const reset = summary.querySelector('[data-reset-progress]');
    if (reset) reset.hidden = !(sum.done || sum.percent || sum.quiz);
  };

  const paintProgress = () => {
    for (const item of items) paintCard(item, lessonState(state, item.getAttribute('data-lesson')));
    paintSummary();
  };

  const apply = () => {
    const q = query.trim().toLowerCase();
    let n = 0;
    for (const item of items) {
      const entry = lessonState(state, item.getAttribute('data-lesson'));
      let show = filter === 'all' || (filter === 'saved' ? isSaved(`${LESSON_PREFIX}${item.getAttribute('data-slug')}`) : item.getAttribute('data-category') === filter);
      if (show && onlyTodo) show = !entry.done;
      if (show && q) show = (item.getAttribute('data-search') || '').includes(q);
      item.hidden = !show;
      if (show) n += 1;
    }
    if (count) count.textContent = String(n);
    if (empty) empty.hidden = n > 0;
    for (const chip of chips) {
      const f = chip.getAttribute('data-filter');
      if (f === 'saved') {
        chip.setAttribute('aria-pressed', String(filter === 'saved'));
        continue;
      }
      const on = f === filter;
      chip.classList.toggle('is-active', on);
      if (on) chip.setAttribute('aria-current', 'page');
      else chip.removeAttribute('aria-current');
    }
    statusChip?.setAttribute('aria-pressed', String(onlyTodo));
    paintSummary();
  };

  for (const chip of chips) {
    chip.addEventListener('click', (event) => {
      const f = chip.getAttribute('data-filter');
      if (!f) return;
      event.preventDefault();
      filter = f;
      apply();
      const url = new win.URL(win.location.href);
      url.pathname = pathFor(f);
      if (query.trim()) url.searchParams.set('q', query.trim());
      else url.searchParams.delete('q');
      win.history.pushState({ filter: f }, '', url);
    });
  }

  statusChip?.addEventListener('click', () => {
    onlyTodo = !onlyTodo;
    apply();
  });

  search?.addEventListener('input', () => {
    query = search.value;
    apply();
  });

  // Tombol "Atur ulang progres": dua langkah, tanpa dialog.
  const reset = summary?.querySelector('[data-reset-progress]');
  const disarm = () => {
    win.clearTimeout(armed);
    armed = 0;
    if (reset) reset.textContent = 'Atur ulang progres';
  };
  reset?.addEventListener('click', () => {
    if (!armed) {
      reset.textContent = 'Klik lagi untuk menghapus semua progres';
      armed = win.setTimeout(disarm, 4000);
      return;
    }
    disarm();
    state.lessons = {};
    saveProgress(storage, state);
    onlyTodo = false;
    paintProgress();
    apply();
  });

  win.addEventListener('popstate', () => {
    const m = /\/pelajaran\/kategori\/([^/]+)\/?$/.exec(win.location.pathname);
    filter = m ? decodeURIComponent(m[1]) : 'all';
    apply();
  });

  const q = new win.URLSearchParams(win.location.search).get('q');
  if (q && search) {
    search.value = q;
    query = q;
  }

  paintProgress();
  apply();
  return { apply, paintProgress };
}

/* ---------- Halaman materi: /pelajaran/<slug>/ ---------- */

export function initLessonPage({ root = document, storage = null, win = window, toast = () => {} } = {}) {
  const article = root.querySelector('[data-lesson-page]');
  if (!article) return null;
  const slug = article.getAttribute('data-lesson-page');
  const state = loadProgress(storage);
  const raf = win.requestAnimationFrame ? win.requestAnimationFrame.bind(win) : (fn) => win.setTimeout(fn, 16);
  const readEl = article.querySelector('[data-lesson-read]');
  const readbar = article.querySelector('[data-readbar]');
  const meter = article.querySelector('[data-progress-meter]');
  const progressLabel = article.querySelector('[data-progress-label]');
  const stateEl = article.querySelector('[data-lesson-state]');
  const stateLabel = article.querySelector('[data-state-label]');
  const doneButtons = $$('[data-lesson-done]', article);
  const doneNote = article.querySelector('[data-done-note]');
  const finish = article.querySelector('[data-lesson-finish]');
  const cards = $$('[data-lesson]', article); // kartu "Baca juga"
  let saveTimer = 0;
  let ticking = false;

  /** Tampilan kumulatif: berapa persen materi yang sudah pernah dibaca. */
  const paint = () => {
    const entry = lessonState(state, slug);
    const percent = entry.done ? 100 : entry.progress;
    meter?.querySelector('.meter__fill')?.style.setProperty('--p', `${percent}%`);
    meter?.setAttribute('aria-valuenow', String(percent));
    if (progressLabel) progressLabel.textContent = String(percent);
    if (stateEl) stateEl.dataset.state = entry.done ? 'done' : percent > 0 ? 'reading' : 'todo';
    if (stateLabel) stateLabel.textContent = entry.done ? 'Selesai dibaca ✓' : percent > 0 ? `Sedang dibaca · ${percent}%` : 'Belum dibaca';
    for (const button of doneButtons) {
      button.setAttribute('aria-pressed', String(entry.done));
      const icon = button.querySelector('.done-icon');
      if (icon) icon.textContent = entry.done ? '✓' : '○';
      const label = button.querySelector('[data-done-label]');
      if (label) label.textContent = entry.done ? label.dataset.on : label.dataset.off;
    }
    if (doneNote) {
      const when = formatDoneAt(entry.doneAt, win);
      doneNote.textContent = entry.done ? `Ditandai selesai${when ? ` pada ${when}` : ''}.` : '';
    }
    for (const item of cards) paintCard(item, lessonState(state, item.getAttribute('data-lesson')));
  };

  const flush = () => {
    win.clearTimeout(saveTimer);
    saveTimer = 0;
    saveProgress(storage, state);
  };

  /** Pita di atas layar mengikuti posisi baca saat ini. */
  const updateLive = () => {
    if (!readEl) return;
    const height = win.innerHeight || 800;
    const line = height * 0.75;
    const rect = readEl.getBoundingClientRect();
    const live = Math.round(readFraction(rect, height) * 100);
    readbar?.style.setProperty('--p', `${live}%`);
    finish?.classList.toggle('is-reached', rect.bottom <= line + 8);
    if (recordProgress(state, slug, live)) {
      paint();
      if (!saveTimer) saveTimer = win.setTimeout(flush, 400);
    }
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    raf(() => {
      ticking = false;
      updateLive();
    });
  };

  for (const button of doneButtons) {
    button.addEventListener('click', () => {
      const next = !lessonState(state, slug).done;
      setDone(state, slug, next);
      flush();
      paint();
      toast(next ? 'Materi ditandai selesai dibaca.' : 'Tanda selesai dicabut.');
    });
  }

  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onScroll);
  win.addEventListener('pagehide', flush);
  root.addEventListener?.('visibilitychange', flush);

  paint();
  updateLive();
  initQuiz({ article, state, slug, storage, toast });
  return { state, paint };
}

/* ---------- Kuis ringan ---------- */

function quizMessage(score, total) {
  if (score === total) return 'Bagus sekali — semua jawabanmu tepat.';
  if (score * 2 >= total) return 'Cukup baik. Tinjau lagi penjelasan yang belum tepat, lalu coba ulangi.';
  return 'Belum banyak yang tepat. Baca sekali lagi bagian yang berkaitan, lalu coba ulangi.';
}

function initQuiz({ article, state, slug, storage, toast }) {
  const quiz = article.querySelector('[data-quiz]');
  if (!quiz) return;
  const form = quiz.querySelector('[data-quiz-form]');
  const fields = $$('[data-quiz-q]', quiz);
  const submit = quiz.querySelector('[data-quiz-submit]');
  const reset = quiz.querySelector('[data-quiz-reset]');
  const result = quiz.querySelector('[data-quiz-result]');
  if (!form || !fields.length) return;

  const questions = fields.map((field) => ({
    answer: Number(field.getAttribute('data-answer')),
    options: $$('.quiz__opt-text', field).map((el) => el.textContent.trim()),
  }));
  const inputs = (field) => $$('input[type="radio"]', field);
  const labels = (field) => $$('.quiz__opt', field);

  // Tanpa JS kunci jawaban dibuka lewat <details>; dengan JS, kuis yang memeriksa.
  quiz.querySelector('[data-quiz-key]')?.remove();

  const collect = () => fields.map((field) => {
    const checked = inputs(field).find((input) => input.checked);
    return checked ? Number(checked.value) : -1;
  });

  const show = (answers) => {
    const graded = gradeQuiz(questions, answers);
    fields.forEach((field, i) => {
      const ok = graded.results[i];
      field.classList.toggle('is-correct', ok);
      field.classList.toggle('is-wrong', !ok);
      labels(field).forEach((label, k) => {
        label.classList.toggle('is-picked', k === answers[i]);
        label.classList.toggle('is-answer', k === questions[i].answer);
      });
      const verdict = field.querySelector('[data-quiz-verdict]');
      if (verdict) verdict.textContent = ok ? 'Benar.' : `Belum tepat. Jawaban yang benar: “${questions[i].options[questions[i].answer] ?? ''}”.`;
      const feedback = field.querySelector('[data-quiz-feedback]');
      if (feedback) feedback.hidden = false;
      for (const input of inputs(field)) input.disabled = true;
    });
    if (result) {
      result.classList.remove('is-warning');
      result.textContent = `Kamu menjawab benar ${graded.score} dari ${graded.total} soal. ${quizMessage(graded.score, graded.total)}`;
      result.hidden = false;
    }
    if (submit) submit.hidden = true;
    if (reset) reset.hidden = false;
    return graded;
  };

  const clear = () => {
    fields.forEach((field) => {
      field.classList.remove('is-correct', 'is-wrong');
      for (const label of labels(field)) label.classList.remove('is-picked', 'is-answer');
      for (const input of inputs(field)) {
        input.checked = false;
        input.disabled = false;
      }
      const feedback = field.querySelector('[data-quiz-feedback]');
      if (feedback) feedback.hidden = true;
    });
    if (result) {
      result.hidden = true;
      result.textContent = '';
    }
    if (submit) submit.hidden = false;
    if (reset) reset.hidden = true;
  };

  form.addEventListener('change', (event) => {
    const field = event.target.closest?.('[data-quiz-q]');
    if (!field) return;
    const picked = inputs(field).findIndex((input) => input.checked);
    labels(field).forEach((label, k) => label.classList.toggle('is-picked', k === picked));
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const answers = collect();
    const missing = answers.filter((a) => a < 0).length;
    if (missing) {
      if (result) {
        result.classList.add('is-warning');
        result.textContent = `Masih ada ${missing} soal yang belum dijawab.`;
        result.hidden = false;
      }
      inputs(fields[answers.indexOf(-1)])[0]?.focus();
      return;
    }
    const graded = show(answers);
    recordQuiz(state, slug, { answers, score: graded.score, total: graded.total });
    saveProgress(storage, state);
    toast(`Kuis selesai: ${graded.score} dari ${graded.total} benar.`);
  });

  reset?.addEventListener('click', () => {
    clear();
    const entry = lessonState(state, slug);
    if (entry.quiz) {
      entry.quiz = null;
      saveProgress(storage, state);
    }
    inputs(fields[0])[0]?.focus();
  });

  // Pulihkan hasil kuis terakhir bila jumlah soalnya masih sama.
  const saved = lessonState(state, slug).quiz;
  const valid = saved && saved.answers.length === questions.length && saved.answers.every((a, i) => a >= 0 && a < questions[i].options.length);
  if (valid) {
    fields.forEach((field, i) => {
      const input = inputs(field)[saved.answers[i]];
      if (input) input.checked = true;
    });
    show(saved.answers);
  }
}
