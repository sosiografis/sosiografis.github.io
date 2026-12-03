// Progres membaca rubrik Pelajaran — logika murni, dipakai bersama oleh situs
// (browser) dan pengujian. Data disimpan di localStorage perangkat pembaca.

export const PROGRESS_KEY = 'sosiografis:pelajaran';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function emptyProgress() {
  return { version: 1, lessons: {} };
}

const emptyEntry = () => ({ progress: 0, done: false, doneAt: '', quiz: null });

function parseQuiz(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.answers)) return null;
  return {
    answers: value.answers.map((a) => (Number.isInteger(a) ? a : -1)),
    score: Math.max(0, Math.trunc(Number(value.score) || 0)),
    total: Math.max(0, Math.trunc(Number(value.total) || 0)),
    at: typeof value.at === 'string' ? value.at : '',
  };
}

/** Terima data mentah (objek atau JSON) dan kembalikan bentuk yang selalu aman. */
export function parseProgress(raw) {
  const state = emptyProgress();
  if (!raw || typeof raw !== 'object' || !raw.lessons || typeof raw.lessons !== 'object') return state;
  for (const [slug, entry] of Object.entries(raw.lessons)) {
    if (!slug || !entry || typeof entry !== 'object') continue;
    state.lessons[slug] = {
      progress: clamp(Math.round(Number(entry.progress) || 0), 0, 100),
      done: entry.done === true,
      doneAt: typeof entry.doneAt === 'string' ? entry.doneAt : '',
      quiz: parseQuiz(entry.quiz),
    };
  }
  return state;
}

export function loadProgress(storage) {
  try {
    return parseProgress(JSON.parse(storage?.getItem(PROGRESS_KEY) || 'null'));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(storage, state) {
  if (!storage) return false;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // penyimpanan penuh atau diblokir
  }
}

export function lessonState(state, slug) {
  return state?.lessons?.[slug] ?? emptyEntry();
}

/** Catat progres baru; tidak pernah turun. Mengembalikan true bila ada perubahan. */
export function recordProgress(state, slug, percent) {
  const current = lessonState(state, slug);
  const next = clamp(Math.round(Number(percent) || 0), 0, 100);
  if (next <= current.progress) return false;
  state.lessons[slug] = { ...current, progress: current.done ? 100 : next };
  return true;
}

export function setDone(state, slug, done, at = new Date().toISOString()) {
  const current = lessonState(state, slug);
  state.lessons[slug] = { ...current, done: Boolean(done), doneAt: done ? at : '', progress: done ? 100 : current.progress };
  return state.lessons[slug];
}

export function recordQuiz(state, slug, { answers = [], score = 0, total = 0 }, at = new Date().toISOString()) {
  const current = lessonState(state, slug);
  state.lessons[slug] = { ...current, quiz: { answers: [...answers], score, total, at } };
  return state.lessons[slug];
}

/** Ringkasan progres untuk sekumpulan materi. */
export function summarize(state, slugs = []) {
  let done = 0;
  let quiz = 0;
  let sum = 0;
  for (const slug of slugs) {
    const entry = lessonState(state, slug);
    if (entry.done) done += 1;
    if (entry.quiz) quiz += 1;
    sum += entry.done ? 100 : entry.progress;
  }
  const total = slugs.length;
  return { total, done, quiz, percent: total ? Math.round(sum / total) : 0 };
}

/**
 * Seberapa jauh materi sudah dibaca, 0–1.
 * 0 saat awal materi masih di bawah layar, 1 saat akhir materi menyentuh
 * "garis baca" (75% tinggi layar). rect = getBoundingClientRect() materi.
 */
export function readFraction(rect, viewportHeight, line = 0.75) {
  if (!rect || !rect.height || !(viewportHeight > 0)) return 0;
  const distance = rect.height - viewportHeight * line;
  if (distance <= 0) return rect.top <= 0 ? 1 : 0; // materi lebih pendek dari satu layar
  return clamp(-rect.top / distance, 0, 1);
}

/** Nilai kuis: jawaban adalah indeks pilihan yang dipilih untuk setiap soal. */
export function gradeQuiz(questions = [], answers = []) {
  const results = questions.map((q, i) => Number.isInteger(answers[i]) && answers[i] === q.answer);
  return { results, score: results.filter(Boolean).length, total: questions.length };
}
