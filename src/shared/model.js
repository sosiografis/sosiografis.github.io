// Model konten — dipakai bersama oleh build (Node) dan dashboard admin (browser).
// Satu-satunya sumber kebenaran ada di content/*.json.

import { readingMinutes, padNumber, parseDate, slugify } from './text.js';

export const EDITION_TYPES = [
  { value: 'slides', label: 'Slide — artikel bergambar' },
  { value: 'data', label: 'Data Bicara — grafik + slide' },
  { value: 'quote', label: 'Kutipan Redaksi' },
];

export const STATUSES = [
  { value: 'published', label: 'Terbit' },
  { value: 'draft', label: 'Draf' },
];

export const CHART_TYPES = [
  { value: 'bar', label: 'Batang' },
  { value: 'line', label: 'Garis' },
  { value: 'number', label: 'Angka tunggal' },
];

const FALLBACK_RUBRIC = { id: 'lainnya', name: 'Lainnya', monogram: '•', description: '' };

/**
 * Rubrik khusus: di luar rubrik tetap. Edisinya tampil di beranda dan arsip,
 * tetapi rubrik ini tidak masuk kisi "rubrik tetap" di beranda dan halaman Tentang.
 */
export const SPECIAL_RUBRICS = [
  { id: 'perkenalan', name: 'Perkenalan', monogram: 'P', description: 'Edisi pengantar Sosiografis: siapa kami, kenapa ada, dan cara kami membaca masyarakat.', special: true },
];

/** Rubrik Pelajaran: materinya disimpan di content/lessons.json, bukan di editions.json. */
export const LESSON_RUBRIC_ID = 'pelajaran';

/**
 * Urutan kategori bawaan (mengikuti alur kurikulum). Kategori lain yang ditambahkan
 * redaksi tetap bisa dipakai: tampil setelah kategori bawaan, urut abjad.
 */
export const LESSON_CATEGORIES = [
  { id: 'pengantar', name: 'Pengantar', description: 'Sosiologi sebagai ilmu: hakikat, sejarah, cara pandang, dan metode penelitiannya.' },
  { id: 'konsep-dasar', name: 'Konsep Dasar', description: 'Tindakan, interaksi, sosialisasi, kelompok, lembaga, struktur, dan mobilitas sosial.' },
  { id: 'sosiologi-tematik', name: 'Sosiologi Tematik', description: 'Permasalahan sosial dibaca dengan teori: kemiskinan, kriminalitas, dan gejala lain.' },
  { id: 'sosiologi-agama', name: 'Sosiologi Agama', description: 'Agama sebagai fakta sosial: fungsi, bentuk, dan perubahannya.' },
];

export function rubricMap(rubrics = []) {
  return new Map(rubrics.map((r) => [r.id, r]));
}

export function getRubric(rubrics, id) {
  return rubricMap([...SPECIAL_RUBRICS, ...rubrics]).get(id) ?? FALLBACK_RUBRIC;
}

/** Rubrik yang isinya berupa edisi (punya halaman arsip). */
export function isEditionRubric(rubric) {
  return Boolean(rubric) && !rubric.external && !rubric.special && rubric.id !== 'surat-pembaca' && rubric.id !== LESSON_RUBRIC_ID;
}

/**
 * Rubrik yang boleh dipakai sebuah edisi: rubrik tetap (yang punya halaman arsip),
 * rubrik Pelajaran (halamannya sendiri), dan rubrik khusus.
 */
export function editionRubrics(rubrics = []) {
  return [...rubrics.filter((r) => isEditionRubric(r) || r.id === LESSON_RUBRIC_ID), ...SPECIAL_RUBRICS];
}

/**
 * Halaman utama sebuah rubrik, relatif terhadap akar situs.
 * Rubrik khusus (mis. Perkenalan) tidak punya halaman arsip sendiri:
 * arahkan ke arsip dengan filter nama rubriknya.
 */
export function rubricHref(rubric) {
  if (!rubric) return 'arsip/';
  if (rubric.id === LESSON_RUBRIC_ID) return 'pelajaran/';
  if (rubric.external || rubric.id === 'surat-pembaca') return 'surat-pembaca/';
  if (rubric.special) return `arsip/?q=${encodeURIComponent(rubric.name)}`;
  return `arsip/${rubric.id}/`;
}

export function categoryId(value) {
  return slugify(value);
}

/** Kategori bawaan bila cocok; selain itu kategori baru apa adanya. */
export function categoryInfo(value) {
  const id = categoryId(value);
  return LESSON_CATEGORIES.find((c) => c.id === id) ?? { id, name: String(value ?? '').trim() || 'Lainnya', description: '' };
}

/** Jumlah slide yang tampil: sampul + slide isi. Kutipan dihitung 1. */
export function slideCount(edition) {
  if (!edition) return 0;
  if (edition.type === 'quote') return 1;
  return 1 + (Array.isArray(edition.slides) ? edition.slides.length : 0);
}

/** Seluruh teks edisi untuk menghitung waktu baca. */
export function editionText(edition) {
  if (!edition) return '';
  const parts = [edition.title, edition.summary];
  for (const s of edition.slides ?? []) {
    parts.push(s.heading, s.body);
    for (const p of s.pairs ?? []) parts.push(p.label, p.title, p.text);
  }
  if (edition.quote) {
    parts.push(edition.quote.text, edition.quote.meaning, edition.quote.everyday);
  }
  return parts.filter(Boolean).join(' ');
}

export function readingTime(edition) {
  return readingMinutes(editionText(edition));
}

function timeValue(date) {
  const d = parseDate(date);
  return d ? d.getTime() : 0;
}

/** Urut dari yang terbaru. */
export function sortEditions(list = []) {
  return [...list].sort((a, b) => {
    const t = timeValue(b.date) - timeValue(a.date);
    if (t !== 0) return t;
    const e = (parseInt(b.edition, 10) || 0) - (parseInt(a.edition, 10) || 0);
    if (e !== 0) return e;
    return (parseInt(b.number, 10) || 0) - (parseInt(a.number, 10) || 0);
  });
}

export function publishedEditions(list = []) {
  return sortEditions(list.filter((e) => e.status !== 'draft'));
}

/** Nomor edisi tertinggi, tiga digit ("003"). */
export function latestEditionNumber(list = []) {
  const max = list.reduce((m, e) => Math.max(m, parseInt(e.edition, 10) || 0), 0);
  return padNumber(max, 3) || '001';
}

/**
 * Saran nomor "Edisi": pekan berjalan sejak unggahan pertama.
 * Contoh: unggahan pertama 16 Nov 2026 → 23 Nov = Edisi 002.
 */
export function suggestEditionNo(date, list = []) {
  const target = parseDate(date);
  if (!target) return '001';
  const dates = list.map((e) => parseDate(e.date)).filter(Boolean).map((d) => d.getTime());
  const first = dates.length ? Math.min(...dates) : target.getTime();
  const diffDays = Math.floor((target.getTime() - first) / 86400000);
  return padNumber(Math.floor(diffDays / 7) + 1, 3) || '001';
}

/** Saran nomor rubrik: jumlah unggahan pada rubrik itu + 1. */
export function suggestRubricNo(rubricId, list = []) {
  const max = list
    .filter((e) => e.rubric === rubricId)
    .reduce((m, e) => Math.max(m, parseInt(e.number, 10) || 0), 0);
  return padNumber(max + 1, 2) || '01';
}

export function emptyEdition(overrides = {}) {
  return {
    slug: '',
    type: 'slides',
    rubric: '',
    edition: '001',
    number: '01',
    date: '',
    title: '',
    kicker: '',
    summary: '',
    status: 'published',
    featured: false,
    cover: { image: '', alt: '', caption: '', wide: false },
    slides: [{ heading: '', body: '' }],
    quote: { text: '', author: '', source: '', note: 'Terjemahan redaksi', meaning: '', everyday: '' },
    chart: { type: 'bar', title: '', unit: '', series: [{ label: '', value: 0, display: '' }], source: '' },
    references: [{ text: '', url: '' }],
    tags: [],
    ...overrides,
  };
}

export function emptyLetter(overrides = {}) {
  return {
    id: '',
    number: '01',
    status: 'draft',
    name: '',
    from: '',
    question: '',
    answer: '',
    reference: '',
    publishedAt: '',
    issueNumber: null,
    ...overrides,
  };
}

/** Lengkapi field yang kosong supaya template aman dipakai. */
export function normalizeEdition(raw = {}) {
  const base = emptyEdition();
  const type = EDITION_TYPES.some((t) => t.value === raw.type) ? raw.type : 'slides';
  const ed = {
    ...base,
    ...raw,
    type,
    cover: { ...base.cover, ...(raw.cover || {}) },
    quote: { ...base.quote, ...(raw.quote || {}) },
    chart: { ...base.chart, ...(raw.chart || {}) },
    slides: Array.isArray(raw.slides)
      ? raw.slides.map((s) => ({
          heading: s?.heading ?? '',
          body: s?.body ?? '',
          label: s?.label ?? '',
          marginalia: s?.marginalia ?? '',
          pronounce: s?.pronounce ?? '',
          tag: s?.tag ?? '',
          tagEn: s?.tagEn ?? '',
          pairs: Array.isArray(s?.pairs)
            ? s.pairs.map((p) => ({ label: p?.label ?? '', title: p?.title ?? '', text: p?.text ?? '' }))
            : [],
        }))
      : [],
    references: Array.isArray(raw.references) ? raw.references.map((r) => ({ text: r?.text ?? '', url: r?.url ?? '' })) : [],
    tags: Array.isArray(raw.tags) ? raw.tags.filter(Boolean) : [],
  };
  if (!Array.isArray(ed.chart.series)) ed.chart.series = [];
  ed.chart.series = ed.chart.series.map((s) => ({
    label: s?.label ?? '',
    value: Number(s?.value) || 0,
    display: s?.display ?? '',
  }));
  ed.edition = padNumber(ed.edition, 3) || ed.edition;
  ed.number = padNumber(ed.number, 2) || ed.number;
  return ed;
}

/** Rapikan edisi sebelum disimpan (buang field yang tidak dipakai). */
export function cleanEdition(raw) {
  const ed = normalizeEdition(raw);
  const out = {
    slug: ed.slug.trim(),
    type: ed.type,
    rubric: ed.rubric,
    edition: ed.edition,
    number: ed.number,
    date: ed.date,
    title: ed.title.trim(),
    kicker: (ed.kicker || '').trim(),
    summary: ed.summary.trim(),
    status: ed.status === 'draft' ? 'draft' : 'published',
    featured: Boolean(ed.featured),
    cover: {
      image: (ed.cover.image || '').trim(),
      alt: (ed.cover.alt || '').trim(),
      caption: (ed.cover.caption || '').trim(),
      ...(ed.cover.wide ? { wide: true } : {}),
    },
    slides: ed.slides.map((s) => {
      const slide = { heading: s.heading.trim(), body: s.body.trim() };
      if (s.label) slide.label = s.label.trim();
      if (s.marginalia) slide.marginalia = s.marginalia.trim();
      if (s.pronounce) slide.pronounce = s.pronounce.trim();
      if (s.tag) slide.tag = s.tag.trim();
      if (s.tagEn) slide.tagEn = s.tagEn.trim();
      const pairs = (s.pairs ?? [])
        .map((p) => ({ label: p.label.trim(), title: p.title.trim(), text: p.text.trim() }))
        .filter((p) => p.label || p.title || p.text);
      if (pairs.length) slide.pairs = pairs;
      return slide;
    }),
    quote: null,
    chart: null,
    references: ed.references
      .map((r) => ({ text: r.text.trim(), url: (r.url || '').trim() }))
      .filter((r) => r.text || r.url),
    tags: ed.tags.map((t) => String(t).trim()).filter(Boolean),
  };
  if (out.type === 'quote') {
    out.slides = [];
    out.quote = {
      text: (ed.quote.text || '').trim(),
      author: (ed.quote.author || '').trim(),
      source: (ed.quote.source || '').trim(),
      note: (ed.quote.note || '').trim(),
      meaning: (ed.quote.meaning || '').trim(),
      everyday: (ed.quote.everyday || '').trim(),
    };
  } else if (out.type === 'data') {
    out.chart = {
      type: ed.chart.type || 'bar',
      title: (ed.chart.title || '').trim(),
      unit: (ed.chart.unit || '').trim(),
      series: ed.chart.series
        .map((s) => ({ label: String(s.label).trim(), value: Number(s.value) || 0, display: String(s.display || '').trim() }))
        .filter((s) => s.label),
      source: (ed.chart.source || '').trim(),
    };
  }
  return out;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateEdition(raw, { rubrics = [], editions = [] } = {}) {
  const ed = cleanEdition(raw);
  const errors = [];
  const warnings = [];
  if (!ed.title) errors.push('Judul wajib diisi.');
  if (!ed.slug) errors.push('Slug (alamat URL) wajib diisi.');
  else if (!SLUG_RE.test(ed.slug)) errors.push('Slug hanya boleh huruf kecil, angka, dan tanda hubung.');
  else if (editions.some((e) => e.slug === ed.slug)) errors.push(`Slug “${ed.slug}” sudah dipakai edisi lain.`);
  if (!ed.rubric) errors.push('Rubrik wajib dipilih.');
  else if (!editionRubrics(rubrics).some((r) => r.id === ed.rubric)) errors.push('Rubrik tidak dikenal.');
  if (!ed.date || !DATE_RE.test(ed.date) || !parseDate(ed.date)) errors.push('Tanggal wajib diisi (format YYYY-MM-DD).');
  if (!/^\d+$/.test(String(ed.edition ?? ''))) errors.push('Nomor edisi harus berupa angka.');
  if (!/^\d+$/.test(String(ed.number ?? ''))) errors.push('Nomor rubrik harus berupa angka.');
  if (!ed.summary) errors.push('Ringkasan wajib diisi.');
  if (ed.type === 'quote') {
    if (!ed.quote.text) errors.push('Teks kutipan wajib diisi.');
    if (!ed.quote.author) errors.push('Nama tokoh kutipan wajib diisi.');
    if (!ed.quote.meaning) warnings.push('“Maksudnya” belum diisi.');
    if (!ed.quote.everyday) warnings.push('“Sehari-harinya” belum diisi.');
  } else {
    if (!ed.slides.length) errors.push('Minimal satu slide isi.');
    ed.slides.forEach((s, i) => {
      if (!s.heading) errors.push(`Slide ${i + 2}: judul slide wajib diisi.`);
      if (!s.body) errors.push(`Slide ${i + 2}: isi slide wajib diisi.`);
    });
  }
  if (ed.type === 'data') {
    if (!ed.chart.title) errors.push('Judul grafik wajib diisi.');
    if (!ed.chart.series.length) errors.push('Grafik harus punya minimal satu titik data.');
    if (!ed.chart.source) warnings.push('Sumber data grafik belum diisi.');
  }
  if (!ed.references.length) warnings.push('Belum ada rujukan. Sosiografis selalu bersumber.');
  if (ed.cover.image && !ed.cover.alt) warnings.push('Gambar sampul belum punya teks alternatif.');
  return { errors, warnings, edition: ed };
}

export function cleanLetter(raw = {}) {
  return {
    id: String(raw.id || '').trim() || slugify(raw.question || raw.name || 'surat'),
    number: padNumber(raw.number, 2) || String(raw.number ?? ''),
    status: raw.status === 'published' ? 'published' : 'draft',
    name: String(raw.name || '').trim(),
    from: String(raw.from || '').trim(),
    question: String(raw.question || '').trim(),
    answer: String(raw.answer || '').trim(),
    reference: String(raw.reference || '').trim(),
    publishedAt: String(raw.publishedAt || '').trim(),
    issueNumber: raw.issueNumber ? Number(raw.issueNumber) : null,
  };
}

export function validateLetter(raw, { letters = [] } = {}) {
  const letter = cleanLetter(raw);
  const errors = [];
  const warnings = [];
  if (!letter.name) errors.push('Nama pengirim wajib diisi.');
  if (!letter.question) errors.push('Pertanyaan wajib diisi.');
  if (!/^\d+$/.test(String(letter.number ?? ''))) errors.push('Nomor surat harus berupa angka.');
  if (letters.some((l) => l.number === letter.number && l.id !== letter.id)) {
    errors.push(`Nomor surat ${letter.number} sudah dipakai.`);
  }
  if (letter.status === 'published') {
    if (!letter.answer) errors.push('Jawaban redaksi wajib diisi sebelum diterbitkan.');
    if (!letter.publishedAt || !parseDate(letter.publishedAt)) errors.push('Tanggal terbit wajib diisi (YYYY-MM-DD).');
    if (!letter.reference) warnings.push('Rujukan belum diisi.');
  }
  return { errors, warnings, letter };
}

export function sortLetters(list = []) {
  return [...list].sort((a, b) => (parseInt(b.number, 10) || 0) - (parseInt(a.number, 10) || 0));
}

export function publishedLetters(list = []) {
  return sortLetters(list.filter((l) => l.status === 'published'));
}

/** Edisi terkait: dari rubrik yang sama dulu, lalu edisi terbaru lainnya. */
export function relatedEditions(edition, list = [], count = 3) {
  const others = sortEditions(list).filter((e) => e.slug !== edition.slug && e.status !== 'draft');
  const same = others.filter((e) => e.rubric === edition.rubric);
  const rest = others.filter((e) => e.rubric !== edition.rubric);
  return [...same, ...rest].slice(0, count);
}

/* ---------- Pelajaran ---------- */

const text = (value) => (typeof value === 'string' ? value : value == null ? '' : String(value));

export function emptyLesson(overrides = {}) {
  return {
    slug: '',
    status: 'draft',
    category: 'Pengantar',
    order: 1,
    level: '',
    date: '',
    title: '',
    summary: '',
    objectives: [],
    sections: [{ heading: '', body: '' }],
    keyTerms: [],
    quiz: [],
    references: [],
    tags: [],
    ...overrides,
  };
}

/** Lengkapi field yang kosong supaya template aman dipakai. */
export function normalizeLesson(raw = {}) {
  const base = emptyLesson();
  const order = raw.order === '' || raw.order == null ? base.order : Number(raw.order);
  return {
    ...base,
    ...raw,
    slug: text(raw.slug).trim(),
    status: raw.status === 'published' ? 'published' : 'draft',
    category: text(raw.category).trim(),
    order: Number.isFinite(order) ? order : 0,
    level: text(raw.level).trim(),
    date: text(raw.date).trim(),
    title: text(raw.title),
    summary: text(raw.summary),
    objectives: Array.isArray(raw.objectives) ? raw.objectives.map(text) : [],
    sections: Array.isArray(raw.sections) ? raw.sections.map((s) => ({ heading: text(s?.heading), body: text(s?.body) })) : [],
    keyTerms: Array.isArray(raw.keyTerms) ? raw.keyTerms.map((t) => ({ term: text(t?.term), definition: text(t?.definition) })) : [],
    quiz: Array.isArray(raw.quiz)
      ? raw.quiz.map((q) => ({
          question: text(q?.question),
          options: Array.isArray(q?.options) ? q.options.map(text) : [],
          answer: q?.answer == null ? -1 : Number.isInteger(q.answer) ? q.answer : Number.isFinite(Number(q.answer)) ? Math.trunc(Number(q.answer)) : -1,
          explanation: text(q?.explanation),
        }))
      : [],
    references: Array.isArray(raw.references) ? raw.references.map((r) => ({ text: text(r?.text), url: text(r?.url) })) : [],
    tags: Array.isArray(raw.tags) ? raw.tags.map(text).filter(Boolean) : [],
  };
}

/** Rapikan materi sebelum disimpan (buang field yang tidak dipakai). */
export function cleanLesson(raw) {
  const l = normalizeLesson(raw);
  return {
    slug: l.slug,
    status: l.status,
    category: l.category,
    order: l.order,
    level: l.level,
    date: l.date,
    title: l.title.trim(),
    summary: l.summary.trim(),
    objectives: l.objectives.map((s) => s.trim()).filter(Boolean),
    sections: l.sections.map((s) => ({ heading: s.heading.trim(), body: s.body.trim() })),
    keyTerms: l.keyTerms.map((t) => ({ term: t.term.trim(), definition: t.definition.trim() })).filter((t) => t.term || t.definition),
    quiz: l.quiz
      .map((q) => {
        // Pilihan kosong dibuang; jawaban benar ikut digeser supaya tetap menunjuk pilihan yang sama.
        const options = [];
        let answer = q.answer;
        q.options.forEach((option, i) => {
          const value = option.trim();
          if (value) {
            options.push(value);
            return;
          }
          if (i < answer) answer -= 1;
          else if (i === answer) answer = -1;
        });
        return { question: q.question.trim(), options, answer, explanation: q.explanation.trim() };
      })
      .filter((q) => q.question || q.options.length),
    references: l.references.map((r) => ({ text: r.text.trim(), url: r.url.trim() })).filter((r) => r.text || r.url),
    tags: l.tags.map((t) => t.trim()).filter(Boolean),
  };
}

export function validateLesson(raw, { lessons = [] } = {}) {
  const lesson = cleanLesson(raw);
  const errors = [];
  const warnings = [];
  if (!lesson.title) errors.push('Judul wajib diisi.');
  if (!lesson.slug) errors.push('Slug (alamat URL) wajib diisi.');
  else if (!SLUG_RE.test(lesson.slug)) errors.push('Slug hanya boleh huruf kecil, angka, dan tanda hubung.');
  else if (lesson.slug === 'kategori') errors.push('Slug “kategori” dipakai untuk halaman kategori.');
  else if (lessons.some((l) => l.slug === lesson.slug)) errors.push(`Slug “${lesson.slug}” sudah dipakai materi lain.`);
  if (!lesson.category) errors.push('Kategori wajib diisi.');
  if (!Number.isInteger(lesson.order) || lesson.order < 1) errors.push('Urutan harus berupa angka bulat minimal 1.');
  if (!lesson.date || !DATE_RE.test(lesson.date) || !parseDate(lesson.date)) errors.push('Tanggal wajib diisi (format YYYY-MM-DD).');
  if (!lesson.summary) errors.push('Ringkasan wajib diisi.');
  if (!lesson.sections.length) errors.push('Minimal satu bagian materi.');
  lesson.sections.forEach((s, i) => {
    if (!s.heading) errors.push(`Bagian ${i + 1}: judul bagian wajib diisi.`);
    if (!s.body) errors.push(`Bagian ${i + 1}: isi bagian wajib diisi.`);
  });
  if (!lesson.quiz.length) {
    if (lesson.status === 'published') errors.push('Kuis wajib berisi minimal satu soal sebelum diterbitkan.');
    else warnings.push('Kuis belum diisi.');
  }
  lesson.quiz.forEach((q, i) => {
    const label = `Soal ${i + 1}`;
    if (!q.question) errors.push(`${label}: pertanyaan wajib diisi.`);
    if (q.options.length < 2) errors.push(`${label}: minimal dua pilihan jawaban.`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) errors.push(`${label}: jawaban benar belum dipilih.`);
    if (!q.explanation) warnings.push(`${label}: penjelasan jawaban belum diisi.`);
  });
  if (!lesson.objectives.length) warnings.push('Tujuan belajar belum diisi.');
  if (!lesson.references.length) warnings.push('Belum ada rujukan. Sosiografis selalu bersumber.');
  return { errors, warnings, lesson };
}

/** Urut menurut kategori (bawaan dulu), lalu urutan dalam kategori, tanggal, dan judul. */
export function sortLessons(list = []) {
  const rank = (id) => {
    const i = LESSON_CATEGORIES.findIndex((c) => c.id === id);
    return i < 0 ? LESSON_CATEGORIES.length : i;
  };
  return [...list].sort((a, b) => {
    const ca = categoryId(a.category);
    const cb = categoryId(b.category);
    const ra = rank(ca);
    const rb = rank(cb);
    if (ra !== rb) return ra - rb;
    if (ra === LESSON_CATEGORIES.length && ca !== cb) return ca.localeCompare(cb, 'id');
    const oa = Number(a.order) || 0;
    const ob = Number(b.order) || 0;
    if (oa !== ob) return oa - ob;
    const ta = timeValue(a.date);
    const tb = timeValue(b.date);
    if (ta !== tb) return ta - tb;
    return String(a.title ?? '').localeCompare(String(b.title ?? ''), 'id');
  });
}

export function publishedLessons(list = []) {
  return sortLessons(list.filter((l) => l.status !== 'draft'));
}

/** Kelompokkan materi per kategori, mengikuti urutan kurikulum. */
export function groupLessonsByCategory(list = []) {
  const groups = new Map();
  for (const lesson of sortLessons(list)) {
    const info = categoryInfo(lesson.category);
    if (!groups.has(info.id)) groups.set(info.id, { category: info, lessons: [] });
    groups.get(info.id).lessons.push(lesson);
  }
  return [...groups.values()];
}

/** Materi berikutnya dalam urutan kurikulum untuk "Baca juga" (berputar ke awal bila habis). */
export function relatedLessons(lesson, list = [], count = 3) {
  const sorted = publishedLessons(list);
  const i = sorted.findIndex((l) => l.slug === lesson.slug);
  if (i < 0) return sorted.slice(0, count);
  const out = [];
  for (let step = 1; out.length < count && step < sorted.length; step += 1) {
    out.push(sorted[(i + step) % sorted.length]);
  }
  return out;
}

/** Posisi materi di dalam kategorinya (1-based). */
export function lessonPosition(lesson, list = []) {
  const id = categoryId(lesson.category);
  const same = publishedLessons(list).filter((l) => categoryId(l.category) === id);
  return same.findIndex((l) => l.slug === lesson.slug) + 1;
}

/** Saran urutan berikutnya dalam sebuah kategori. */
export function suggestLessonOrder(category, list = []) {
  const id = categoryId(category);
  const max = list.filter((l) => categoryId(l.category) === id).reduce((m, l) => Math.max(m, parseInt(l.order, 10) || 0), 0);
  return max + 1;
}

/** Seluruh teks materi untuk menghitung waktu baca (kuis tidak dihitung). */
export function lessonText(lesson) {
  if (!lesson) return '';
  const parts = [lesson.title, lesson.summary, ...(lesson.objectives ?? [])];
  for (const s of lesson.sections ?? []) parts.push(s.heading, s.body);
  for (const t of lesson.keyTerms ?? []) parts.push(t.term, t.definition);
  return parts.filter(Boolean).join(' ');
}

export function lessonReadingTime(lesson) {
  return readingMinutes(lessonText(lesson));
}
