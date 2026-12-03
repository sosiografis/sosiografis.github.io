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

export function rubricMap(rubrics = []) {
  return new Map(rubrics.map((r) => [r.id, r]));
}

export function getRubric(rubrics, id) {
  return rubricMap(rubrics).get(id) ?? FALLBACK_RUBRIC;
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
  for (const s of edition.slides ?? []) parts.push(s.heading, s.body);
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
    cover: { image: '', alt: '', caption: '' },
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
    slides: Array.isArray(raw.slides) ? raw.slides.map((s) => ({ heading: s?.heading ?? '', body: s?.body ?? '' })) : [],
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
    },
    slides: ed.slides.map((s) => ({ heading: s.heading.trim(), body: s.body.trim() })),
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
  else if (!rubrics.some((r) => r.id === ed.rubric)) errors.push('Rubrik tidak dikenal.');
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
