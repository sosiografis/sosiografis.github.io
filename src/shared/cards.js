// Komponen HTML bersama — dipakai build (Node) dan dashboard admin (pratinjau).

import { esc, inline, paragraphs, formatDateShort, formatDateLong, pad } from './text.js';
import { getRubric, slideCount } from './model.js';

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

export function monogram(rubric, className = '') {
  return `<span class="monogram${className ? ` ${className}` : ''}" aria-hidden="true">${esc(rubric.monogram)}</span>`;
}

/** Blok tipografi "SOSIOGRAFIS / MEMBACA / MASYARAKAT / SEST. 2026". */
export function band(ctx) {
  const lines = [ctx.site.name, ...(ctx.site.slogan ?? [])].filter(Boolean);
  return `<div class="band" aria-hidden="true">
    ${lines.map((line) => `<span class="band__line">${esc(line)}</span>`).join('')}
    <span class="band__est">SEST. ${esc(ctx.site.established)}</span>
  </div>`;
}

export function figure(src, { alt = '', caption = '', number = 1, className = '', eager = false, base = '/' } = {}) {
  const cap = caption
    ? `<figcaption><span class="fig-num">Gbr. ${number}</span> — ${inline(caption)}</figcaption>`
    : '';
  return `<figure class="figure${className ? ` ${className}` : ''}">
    <img src="${esc(url({ base }, src))}" alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
    ${cap}
  </figure>`;
}

function slideHead(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  return `<header class="slide__head">
    <span class="slide__brand">${esc(ctx.site.name)}</span>
    <span class="slide__meta">
      <span class="slide__edition">Edisi ${esc(ed.edition)}</span>
      <span class="slide__rubric">${esc(r.name)} · No. ${esc(ed.number)}</span>
    </span>
  </header>`;
}

function slideFoot(ed, index, total, ctx, { last = false } = {}) {
  const hint = last
    ? `<button type="button" class="slide__hint slide__hint--button" data-save="${esc(ed.slug)}" aria-pressed="false">SIMPAN ↓</button>`
    : '<span class="slide__hint">GESER →</span>';
  return `<footer class="slide__foot">
    <span class="slide__num">${pad(index)} / ${pad(total)}</span>
    <span class="slide__handle">${esc(ctx.site.handle)}</span>
    ${hint}
  </footer>`;
}

/** Slide sampul (slide 01). */
export function coverSlide(ed, ctx, { headingTag = 'h1' } = {}) {
  const total = slideCount(ed);
  const Tag = headingTag;
  const kicker = ed.kicker
    ? `<p class="slide__kicker"><span class="slide__kicker-arrow" aria-hidden="true">↘</span> ${inline(ed.kicker)}</p>`
    : '';
  const visual = ed.cover?.image
    ? figure(ed.cover.image, {
        alt: ed.cover.alt || ed.title,
        caption: ed.cover.caption,
        className: 'slide__figure',
        eager: true,
        base: ctx.base,
      })
    : band(ctx);
  return `<article class="slide slide--cover" data-slide="1" aria-roledescription="slide" aria-label="Slide 1 dari ${total}">
    ${slideHead(ed, ctx)}
    <div class="slide__body">
      ${kicker}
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
  const closing =
    last && ctx.site.closingLine ? `<p class="slide__closing">${inline(ctx.site.closingLine)}</p>` : '';
  return `<article class="slide${last ? ' slide--last' : ''}" data-slide="${index}" aria-roledescription="slide" aria-label="Slide ${index} dari ${total}">
    ${slideHead(ed, ctx)}
    <div class="slide__body">
      <${Tag} class="slide__heading">${inline(slide.heading)}</${Tag}>
      ${paragraphs(slide.body, 'slide__text')}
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
      <span class="quote__mark" aria-hidden="true">“</span>
      <blockquote class="quote__text"><p>${inline(q.text)}</p></blockquote>
      <p class="quote__author">${esc(q.author)}</p>
      ${source ? `<p class="quote__source">${esc(source)}</p>` : ''}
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
      <span class="card__thumb">${thumb}</span>
      <span class="card__main">
        <span class="card__rubric">${esc(r.name)}<span class="card__edition">Edisi ${esc(ed.edition)}</span></span>
        <strong class="card__title">${inline(ed.title)}</strong>
        <span class="card__summary">${inline(ed.summary)}</span>
        <span class="card__meta">No. ${esc(ed.number)} · ${esc(formatDateShort(ed.date))}</span>
      </span>
      <span class="card__arrow" aria-hidden="true">→</span>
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
      <span class="card__save-icon" aria-hidden="true">☆</span>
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
    <span class="row__arrow" aria-hidden="true">→</span>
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
            ? ` <a class="refs__link" href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">Buka sumber <span aria-hidden="true">↗</span><span class="sr-only"> (tab baru)</span></a>`
            : ''
        }</span>
      </li>`,
    )
    .join('');
  return `<ol class="refs">${items}</ol>`;
}
