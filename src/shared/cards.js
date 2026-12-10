// Komponen HTML bersama — dipakai build (Node) dan dashboard admin (pratinjau).

import { esc, inline, paragraphs, formatDateShort, formatDateLong, pad } from './text.js';
import { getRubric, slideCount, publishedEditions, publishedLetters, publishedLessons, rubricHref, LESSON_RUBRIC_ID } from './model.js';
import { rubricMark, stamp } from './brand.js';
import { icon, stateIcon } from './icons.js';

/** Susun URL internal. ctx.base default "/" (akar domain). */
export function url(ctx, path) {
  const p = String(path ?? '');
  if (/^(https?:|mailto:|tel:|#)/.test(p)) return p;
  const base = ctx?.base ?? '/';
  return base + p.replace(/^\/+/, '');
}

/** Ukuran judul berdasarkan panjangnya: 'lg' | 'md' | 'sm'. */
export function titleSize(title) {
  const len = String(title ?? '').trim().length;
  return len > 34 ? 'sm' : len > 18 ? 'md' : 'lg';
}

/** Mark rubrik dari kit: cincin ganda + huruf + berlian (di bawah 48px: cincin tebal + huruf). */
export function monogram(rubric, className = '') {
  const cls = `monogram${className ? ` ${className}` : ''}`;
  return rubricMark(rubric.id, rubric.monogram, { className: cls, small: className.includes('--sm') });
}

/**
 * Kisi rubrik: mark, nama, deskripsi, jumlah isi, dan tautan ke arsip rubrik.
 * Dipakai di beranda dan halaman Tentang.
 */
export function rubricGrid(ctx) {
  const published = publishedEditions(ctx.editions);
  const items = (ctx.rubrics ?? [])
    .map((r) => {
      const isLetters = r.external || r.id === 'surat-pembaca';
      const isLessons = r.id === LESSON_RUBRIC_ID;
      // Rubrik Pelajaran menghitung materi sekaligus edisi bergambarnya.
      const lessonEditions = published.filter((e) => e.rubric === r.id).length;
      const n = isLessons
        ? publishedLessons(ctx.lessons).length + lessonEditions
        : isLetters
          ? publishedLetters(ctx.letters).length
          : published.filter((e) => e.rubric === r.id).length;
      const unit = !isLessons && !isLetters ? 'edisi' : n === 1 ? (isLessons ? 'materi' : 'surat') : isLessons ? 'materi' : 'surat';
      // Rubrik kosong tidak menampilkan "00" — lebih baik jadi ajakan.
      const count = n > 0 ? `<span class="rubric__count">${pad(n)} ${unit} ${icon('arrow-right')}</span>`
        : `<span class="rubric__count rubric__count--soon">Segera hadir ${icon('arrow-right')}</span>`;
      return `<li class="rubric${n > 0 ? ' rubric--has' : ''}">
        <a class="rubric__link" href="${esc(url(ctx, rubricHref(r)))}">
          ${monogram(r, 'monogram--lg')}
          <span class="rubric__name">${esc(r.name)}</span>
          <span class="rubric__desc">${inline(r.description)}</span>
          ${count}
        </a>
      </li>`;
    })
    .join('');
  return `<ul class="rubric-grid">${items}</ul>`;
}

export function figure(src, { alt = '', caption = '', number = 1, className = '', eager = false, base = '/', wide = false } = {}) {
  const cap = caption
    ? `<figcaption><span class="fig-num">Gbr. ${number}</span> — ${inline(caption)}</figcaption>`
    : '';
  return `<figure class="figure${wide ? ' figure--wide' : ''}${className ? ` ${className}` : ''}">
    <img src="${esc(url({ base }, src))}" alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
    ${cap}
  </figure>`;
}

/** Masthead slide: "SOSIOGRAFIS." di kiri atas, "EDISI nnn" di kanan, lalu garis ganda. */
function slideHead(ed, ctx) {
  return `<header class="slide__head">
    <span class="slide__brand">${esc(ctx.site.name)}<span class="slide__brand-dot">.</span></span>
    <span class="slide__edition">Edisi ${esc(ed.edition)}</span>
  </header>`;
}

/** Folio: nomor slide · handle · satu CTA merah. */
function slideFoot(ed, index, total, ctx, { last = false } = {}) {
  const hint = last
    ? `<button type="button" class="slide__hint slide__hint--button" data-save="${esc(ed.slug)}" aria-pressed="false"><span data-save-label data-off="SIMPAN" data-on="TERSIMPAN">SIMPAN</span>${stateIcon('check', 'arrow-down')}</button>`
    : `<span class="slide__hint">GESER ${icon('arrow-right')}</span>`;
  return `<footer class="slide__foot">
    <span class="slide__num">${pad(index)} / ${pad(total)}</span>
    <span class="slide__handle">${esc(ctx.site.handle)}</span>
    ${hint}
  </footer>`;
}

function slideKicker(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  return `<p class="slide__kicker">${esc(r.name)} · No. ${esc(ed.number)}</p>`;
}

/** Kicker slide isi: label slide ("01 · APA ITU SOSIOGRAFIS") bila ada, selain itu rubrik · no. */
function contentKicker(ed, slide, i, ctx) {
  return slide.label ? `<p class="slide__kicker">${pad(i + 1)} · ${esc(slide.label)}</p>` : slideKicker(ed, ctx);
}

const ITEM_RE = /^(\d{1,2})[.)]\s+\*\*(.+?)\*\*\s*(?:\|\s*([^|]+?)\s*\|\s*)?(.*)$/;
const TERM_RE = /^[-–—]\s+\*\*(.+?)\*\*\s+(.*)$/;
const NOTE_RE = /^!\s+([\s\S]*)$/;
const FOOTNOTE_RE = /^_\s+([\s\S]*)$/;
const BAND_RE = /^>\s*([\s\S]*)$/;
const BAND_LABEL_RE = /^\*\*(.+?)\*\*\s*([\s\S]*)$/;

/**
 * Isi slide menjadi blok HTML:
 * - paragraf biasa — baris kosong memisahkan paragraf;
 * - daftar bernomor — setiap baris "01. **LABEL** teks";
 * - baris istilah — setiap baris "- **LABEL** teks" (label mono di kiri);
 * - catatan redaksi merah — paragraf diawali "! ";
 * - catatan kaki miring — paragraf diawali "_ ";
 * - kotak penutup — paragraf yang diawali "> ", boleh berlabel "**LABEL**".
 */
export function slideBlocks(value) {
  const out = [];
  for (const block of String(value ?? '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)) {
    const items = block
      .split('\n')
      .map((line) => ITEM_RE.exec(line.trim()))
      .filter(Boolean);
    const lines = block.split('\n').filter((line) => line.trim());
    if (lines.length && items.length === lines.length) {
      out.push(
        `<ol class="slide__items">${items
          .map(
            (m) =>
              `<li class="slide__item"><span class="slide__item-num" aria-hidden="true">${pad(m[1])}</span><span class="slide__item-main"><span class="slide__item-label">${inline(m[2])}${
                m[3] ? `<span class="slide__item-en">${inline(m[3])}</span>` : ''
              }</span><span class="slide__item-text">${inline(m[4])}</span></span></li>`,
          )
          .join('')}</ol>`,
      );
      continue;
    }
    const terms = block
      .split('\n')
      .map((line) => TERM_RE.exec(line.trim()))
      .filter(Boolean);
    if (terms.length && terms.length === lines.length) {
      out.push(
        `<ul class="slide__terms">${terms
          .map((m) => `<li class="slide__term"><span class="slide__term-label">${inline(m[1])}</span><span class="slide__term-text">${inline(m[2])}</span></li>`)
          .join('')}</ul>`,
      );
      continue;
    }
    const note = NOTE_RE.exec(block);
    if (note) {
      out.push(`<p class="slide__note">${inline(note[1].trim()).replace(/\n/g, '<br>')}</p>`);
      continue;
    }
    const footnote = FOOTNOTE_RE.exec(block);
    if (footnote) {
      out.push(`<p class="slide__footnote">${inline(footnote[1].trim()).replace(/\n/g, '<br>')}</p>`);
      continue;
    }
    const band = BAND_RE.exec(block);
    if (band) {
      const labelled = BAND_LABEL_RE.exec(band[1].trim());
      const label = labelled ? `<span class="slide__band-label">${inline(labelled[1])}</span>` : '';
      const text = (labelled ? labelled[2] : band[1]).trim();
      out.push(`<p class="slide__band">${label}<span class="slide__band-text">${inline(text).replace(/\n/g, '<br>')}</span></p>`);
      continue;
    }
    out.push(`<p class="slide__text">${inline(block).replace(/\n/g, '<br>')}</p>`);
  }
  return out.join('');
}

/** Dua kartu berdampingan — dipakai slide "Sosiologi + Grafis". */
function slidePairs(pairs = []) {
  if (pairs.length > 2) {
    const items = pairs
      .map((p, i) => {
        const lead = i === 0 ? ' slide__pair--lead' : '';
        return `<li class="slide__pair${lead}"><span class="slide__pair-label">${esc(p.label || pad(i + 1))}</span><span class="slide__pair-title">${inline(p.title)}</span>${p.text ? `<span class="slide__pair-text">${inline(p.text)}</span>` : ''}</li>`;
      })
      .join('');
    return `<ol class="slide__grid${pairs.length > 4 ? ' slide__grid--dense' : ''}">${items}</ol>`;
  }
  const cards = pairs
    .map(
      (p) =>
        `<div class="slide__pair"><span class="slide__pair-label">${inline(p.label)}</span><span class="slide__pair-title">${inline(p.title)}</span>${p.text ? `<span class="slide__pair-text">${inline(p.text)}</span>` : ''}</div>`,
    )
    .join('<span class="slide__pair-plus" aria-hidden="true">+</span>');
  return `<div class="slide__pairs">${cards}</div>`;
}

/** Label tujuan + istilah aslinya, mis. "Tujuan 01 dari 04" dan "Cultural Sensitivity". */
function slideTag(slide) {
  if (!slide.tag && !slide.tagEn) return '';
  const tag = slide.tag ? `<span class="slide__tag">${inline(slide.tag)}</span>` : '';
  const tagEn = slide.tagEn ? `<span class="slide__tag-en">${inline(slide.tagEn)}</span>` : '';
  return `<p class="slide__tag-row">${tag}${tagEn}</p>`;
}

/** Slide sampul (slide 01). */
export function coverSlide(ed, ctx, { headingTag = 'h1' } = {}) {
  const total = slideCount(ed);
  const Tag = headingTag;
  const marginalia = ed.kicker
    ? `<p class="marginalia">${icon('arrow-down-right')}${inline(ed.kicker)}</p>`
    : '';
  const hasImage = Boolean(ed.cover?.image);
  const visual = hasImage
    ? figure(ed.cover.image, {
        alt: ed.cover.alt || ed.title,
        caption: ed.cover.caption,
        className: 'slide__figure',
        eager: true,
        base: ctx.base,
        wide: Boolean(ed.cover.wide),
      })
    : stamp({ className: 'stamp stamp--tilted' });
  return `<article class="slide slide--cover${hasImage ? '' : ' is-stamped'}" data-slide="1" aria-roledescription="slide" aria-label="Slide 1 dari ${total}">
    ${slideHead(ed, ctx)}
    <div class="slide__body">
      ${slideKicker(ed, ctx)}
      ${marginalia}
      <${Tag} class="slide__title slide__title--${titleSize(ed.title)}">${inline(ed.title)}</${Tag}>
      <p class="slide__summary">${inline(ed.summary)}</p>
      ${visual}
    </div>
    ${slideFoot(ed, 1, total, ctx)}
  </article>`;
}

/** Slide isi. i = indeks slide isi (0-based); nomor slide = i + 2. */
export function contentSlide(ed, slide, i, ctx, { headingTag = 'h2' } = {}) {
  const total = slideCount(ed);
  const index = i + 2;
  const last = index === total;
  const Tag = headingTag;
  const marginalia = slide.marginalia ? `<p class="marginalia">${icon('arrow-down-right')}${inline(slide.marginalia)}</p>` : '';
  const closing =
    last && ctx.site.closingLine ? `<p class="slide__closing">${inline(ctx.site.closingLine)}</p>` : '';
  return `<article class="slide${last ? ' slide--last' : ''}" data-slide="${index}" aria-roledescription="slide" aria-label="Slide ${index} dari ${total}">
    ${slideHead(ed, ctx)}
    <div class="slide__body">
      ${contentKicker(ed, slide, i, ctx)}
      ${slideTag(slide)}
      <${Tag} class="slide__heading">${inline(slide.heading)}</${Tag}>
      ${slide.pronounce ? `<p class="slide__pronounce">${inline(slide.pronounce)}</p>` : ''}
      ${marginalia}
      ${slideBlocks(slide.body)}
      ${slide.pairs?.length ? slidePairs(slide.pairs) : ''}
      ${closing}
    </div>
    ${slideFoot(ed, index, total, ctx, { last })}
  </article>`;
}

/** Kartu kutipan (rubrik Kutipan Redaksi). */
export function quoteCard(ed, ctx) {
  const q = ed.quote ?? {};
  const source = [q.source, q.note].filter(Boolean).join(' · ');
  return `<article class="slide slide--quote" data-slide="1" aria-roledescription="slide" aria-label="Kutipan redaksi">
    ${slideHead(ed, ctx)}
    <div class="slide__body quote">
      ${slideKicker(ed, ctx)}
      <span class="quote__mark" aria-hidden="true">“</span>
      <blockquote class="quote__text"><p>${inline(q.text)}</p></blockquote>
      <p class="quote__author">${esc(q.author)}</p>
      ${source ? `<p class="quote__source">${esc(source)}</p>` : ''}
      ${stamp({ className: 'stamp quote__stamp' })}
    </div>
    ${slideFoot(ed, 1, 1, ctx, { last: true })}
  </article>`;
}

/** Semua slide sebuah edisi. */
export function renderSlides(ed, ctx, opts = {}) {
  if (ed.type === 'quote') return quoteCard(ed, ctx);
  const parts = [coverSlide(ed, ctx, opts)];
  (ed.slides ?? []).forEach((slide, i) => parts.push(contentSlide(ed, slide, i, ctx, opts)));
  return parts.join('\n');
}

function cardInner(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  const thumb = ed.cover?.image
    ? `<img class="card__img" src="${esc(url(ctx, ed.cover.image))}" alt="" loading="lazy" decoding="async">`
    : monogram(r, 'monogram--card');
  return `<a class="card__link" href="${esc(url(ctx, `edisi/${ed.slug}/`))}">
      <span class="card__thumb${ed.cover?.wide ? ' card__thumb--wide' : ''}">${thumb}</span>
      <span class="card__main">
        <span class="card__rubric">${esc(r.name)}<span class="card__edition">Edisi ${esc(ed.edition)}</span></span>
        <strong class="card__title">${inline(ed.title)}</strong>
        <span class="card__summary">${inline(ed.summary)}</span>
        <span class="card__meta">No. ${esc(ed.number)} · ${esc(formatDateShort(ed.date))}</span>
      </span>
      <span class="card__arrow" aria-hidden="true">${icon('arrow-right')}</span>
    </a>`;
}

/** Kartu edisi untuk "Baca juga". */
export function editionCard(ed, ctx) {
  return `<article class="card">${cardInner(ed, ctx)}</article>`;
}

/** Item arsip dengan atribut untuk filter & pencarian. */
export function archiveItem(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  const search = [ed.title, ed.summary, r.name, ed.slug, ...(ed.tags ?? [])].join(' ').toLowerCase();
  return `<article class="card card--archive" data-rubric="${esc(ed.rubric)}" data-slug="${esc(ed.slug)}" data-search="${esc(search)}">
    ${cardInner(ed, ctx)}
    <button type="button" class="card__save" data-save="${esc(ed.slug)}" aria-pressed="false" aria-label="Simpan “${esc(ed.title)}”">
      ${stateIcon('star-solid', 'star')}
    </button>
  </article>`;
}

/** Baris ringkas untuk daftar "Dari arsip" di beranda. */
export function editionRow(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  return `<a class="row" href="${esc(url(ctx, `edisi/${ed.slug}/`))}">
    <span class="row__rubric">${monogram(r, 'monogram--sm')}<span>${esc(r.name)}</span></span>
    <span class="row__title">${inline(ed.title)}</span>
    <span class="row__meta">Edisi ${esc(ed.edition)} · No. ${esc(ed.number)}</span>
    <span class="row__arrow" aria-hidden="true">${icon('arrow-right')}</span>
  </a>`;
}

/** Artikel surat pembaca. */
export function letterArticle(letter, ctx, { headingTag = 'h3' } = {}) {
  const Tag = headingTag;
  const from = letter.from ? `, ${esc(letter.from)}` : '';
  return `<article class="letter" id="surat-${esc(letter.number)}">
    <p class="letter__label">Surat Pembaca · No. ${esc(letter.number)}</p>
    <${Tag} class="letter__question">“${inline(letter.question)}”</${Tag}>
    <p class="letter__from">— ${esc(letter.name)}${from}</p>
    <div class="letter__answer">
      <p class="letter__answer-label">Jawaban redaksi</p>
      ${paragraphs(letter.answer)}
      ${letter.reference ? `<p class="letter__ref">Rujukan: ${inline(letter.reference)}</p>` : ''}
    </div>
    ${letter.publishedAt ? `<p class="letter__date">Terbit ${esc(formatDateLong(letter.publishedAt))}</p>` : ''}
  </article>`;
}

/** Daftar rujukan bernomor. */
export function referenceList(references = []) {
  if (!references.length) return '';
  const items = references
    .map(
      (ref, i) => `<li class="refs__item">
        <span class="refs__num" aria-hidden="true">${pad(i + 1)}</span>
        <span class="refs__body">${inline(ref.text)}${
          ref.url
            ? ` <a class="refs__link" href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">Buka sumber ${icon('arrow-up-right')}<span class="sr-only"> (tab baru)</span></a>`
            : ''
        }</span>
      </li>`,
    )
    .join('');
  return `<ol class="refs">${items}</ol>`;
}
