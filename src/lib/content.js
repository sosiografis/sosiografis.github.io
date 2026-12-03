// Memuat dan memvalidasi content/*.json untuk build.

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  normalizeEdition,
  sortEditions,
  cleanLetter,
  sortLetters,
  validateEdition,
  validateLetter,
  normalizeLesson,
  sortLessons,
  validateLesson,
} from '../shared/model.js';

export const CONTENT_FILES = {
  site: 'site.json',
  rubrics: 'rubrics.json',
  editions: 'editions.json',
  letters: 'letters.json',
  lessons: 'lessons.json',
};

export async function loadContent(root) {
  const dir = path.join(root, 'content');
  const read = async (name) => JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
  const readOptional = async (name) => {
    try {
      return await read(name);
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  };
  let raw;
  try {
    raw = await Promise.all([
      read(CONTENT_FILES.site),
      read(CONTENT_FILES.rubrics),
      read(CONTENT_FILES.editions),
      read(CONTENT_FILES.letters),
      readOptional(CONTENT_FILES.lessons),
    ]);
  } catch (err) {
    throw new Error(`Gagal membaca content/: ${err.message}`);
  }
  const [site, rubricsRaw, editionsRaw, lettersRaw, lessonsRaw] = raw;
  return {
    site,
    rubrics: Array.isArray(rubricsRaw?.rubrics) ? rubricsRaw.rubrics : [],
    editions: sortEditions((editionsRaw?.editions ?? []).map(normalizeEdition)),
    letters: sortLetters((lettersRaw?.letters ?? []).map(cleanLetter)),
    lessons: sortLessons((lessonsRaw?.lessons ?? []).map(normalizeLesson)),
    lessonsMissing: lessonsRaw === null,
  };
}

export function validateContent({ site, rubrics, editions, letters, lessons = [] }) {
  const errors = [];
  const warnings = [];
  if (!site?.name) errors.push('site.json: "name" wajib diisi.');
  if (!site?.tagline) errors.push('site.json: "tagline" wajib diisi.');
  if (!site?.url) errors.push('site.json: "url" wajib diisi (mis. https://sosiografis.github.io).');
  if (!Array.isArray(rubrics) || !rubrics.length) errors.push('rubrics.json: minimal satu rubrik.');
  const ids = new Set();
  for (const r of rubrics) {
    if (!r.id || !r.name) errors.push('rubrics.json: setiap rubrik wajib punya "id" dan "name".');
    else if (ids.has(r.id)) errors.push(`rubrics.json: id rubrik “${r.id}” duplikat.`);
    ids.add(r.id);
  }
  editions.forEach((ed, i) => {
    const label = ed.title || ed.slug || `#${i + 1}`;
    const res = validateEdition(ed, { rubrics, editions: editions.filter((_, j) => j !== i) });
    res.errors.forEach((m) => errors.push(`Edisi “${label}”: ${m}`));
    res.warnings.forEach((m) => warnings.push(`Edisi “${label}”: ${m}`));
  });
  letters.forEach((l, i) => {
    const label = l.question || l.name || `#${i + 1}`;
    const res = validateLetter(l, { letters: letters.filter((_, j) => j !== i) });
    res.errors.forEach((m) => errors.push(`Surat “${label}”: ${m}`));
    res.warnings.forEach((m) => warnings.push(`Surat “${label}”: ${m}`));
  });
  lessons.forEach((lesson, i) => {
    const label = lesson.title || lesson.slug || `#${i + 1}`;
    const res = validateLesson(lesson, { lessons: lessons.filter((_, j) => j !== i) });
    res.errors.forEach((m) => errors.push(`Materi “${label}”: ${m}`));
    res.warnings.forEach((m) => warnings.push(`Materi “${label}”: ${m}`));
  });
  return { errors, warnings };
}

/** Kumpulkan path gambar lokal yang dipakai, lalu pastikan berkasnya ada. */
export async function checkImages(root, content) {
  const used = new Set();
  const add = (src) => {
    if (src && !/^(https?:|data:)/.test(src)) used.add(src);
  };
  for (const ed of content.editions) add(ed.cover?.image);
  add(content.site?.about?.image);
  add(content.site?.lettersPage?.image);
  const missing = [];
  for (const src of used) {
    const file = path.join(root, 'assets', src.replace(/^\/?(img\/)?/, 'img/'));
    try {
      await fs.access(file);
    } catch {
      missing.push(src);
    }
  }
  return { used: [...used], missing };
}
