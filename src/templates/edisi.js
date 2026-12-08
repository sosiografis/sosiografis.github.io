// Halaman edisi: /edisi/<slug>/

import { esc, inline, formatDateShort, pad, paragraphs } from '../shared/text.js';
import { url, coverSlide, contentSlide, quoteCard, editionCard, referenceList } from '../shared/cards.js';
import { getRubric, rubricHref, slideCount, relatedEditions } from '../shared/model.js';
import { renderChart } from '../shared/chart.js';
import { icon, stateIcon } from '../shared/icons.js';

function deck(ed, ctx) {
  const total = slideCount(ed);
  const slides = [coverSlide(ed, ctx), ...(ed.slides ?? []).map((s, i) => contentSlide(ed, s, i, ctx))].join('\n');
  const dots = Array.from({ length: total }, (_, i) => {
    const n = i + 1;
    return `<button type="button" class="deck__dot${n === 1 ? ' is-active' : ''}" data-deck-dot="${n}" aria-label="Ke slide ${n}"></button>`;
  }).join('');
  return `<section class="deck" data-deck data-total="${total}" aria-roledescription="carousel" aria-label="Slide edisi ${esc(ed.title)}">
    <div class="deck__viewport" tabindex="0">
      <div class="deck__track">
${slides}
      </div>
    </div>
    <div class="deck__controls">
      <button type="button" class="deck__btn" data-deck-prev aria-label="Slide sebelumnya">${icon('arrow-left')}</button>
      <p class="deck__status" aria-live="polite">Slide <span data-deck-current>01</span> / ${pad(total)}</p>
      <button type="button" class="deck__btn" data-deck-next aria-label="Slide berikutnya">${icon('arrow-right')}</button>
      <button type="button" class="deck__toggle" data-deck-toggle aria-pressed="false">Lihat semua slide</button>
    </div>
    <div class="deck__dots">${dots}</div>
  </section>`;
}

function quoteNotes(ed) {
  const q = ed.quote ?? {};
  const blocks = [
    q.meaning ? `<div class="note note--good"><h3>Maksudnya</h3>${paragraphs(q.meaning)}</div>` : '',
    q.everyday ? `<div class="note note--plain"><h3>Sehari-harinya</h3>${paragraphs(q.everyday)}</div>` : '',
  ].join('');
  if (!blocks) return '';
  return `<section class="edisi__notes">
    <header class="edisi__notes-head">
      <p class="eyebrow">Catatan redaksi</p>
      <h2>Kutipan, diterjemahkan ke sehari-hari</h2>
    </header>
    <div class="notes">${blocks}</div>
  </section>`;
}

export function renderEdition(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  const isQuote = ed.type === 'quote';
  const related = relatedEditions(ed, ctx.editions, 3);
  const chart =
    ed.type === 'data' && ed.chart ? `<section class="edisi__chart">${renderChart(ed.chart)}</section>` : '';
  const body = isQuote ? `<section class="deck deck--single">${quoteCard(ed, ctx)}</section>` : deck(ed, ctx);
  const tags = (ed.tags ?? []).length
    ? `<ul class="tags" aria-label="Tagar">${ed.tags
        .map((t) => `<li><a href="${esc(url(ctx, `arsip/?q=${encodeURIComponent(t)}`))}">#${esc(t)}</a></li>`)
        .join('')}</ul>`
    : '';
  const relatedCards = related.map((item) => editionCard(item, ctx)).join('\n');

  return `<article class="edisi">
    <nav class="crumb" aria-label="Remah roti">
      <a href="${esc(url(ctx, 'arsip/'))}">Arsip</a>
      <span aria-hidden="true">/</span>
      <a href="${esc(url(ctx, rubricHref(r)))}">${esc(r.name)}</a>
      <span class="crumb__date">Edisi ${esc(ed.edition)} · No. ${esc(ed.number)} · ${esc(formatDateShort(ed.date))}</span>
    </nav>
    ${chart}
    ${body}
    ${isQuote ? quoteNotes(ed) : ''}
    <div class="edisi__actions">
      <button type="button" class="btn btn--ghost" data-save="${esc(ed.slug)}" aria-pressed="false">
        ${stateIcon('star-solid', 'star')} <span data-save-label data-off="Simpan edisi" data-on="Tersimpan">Simpan edisi</span>
      </button>
      <button type="button" class="btn btn--ghost" data-share>Bagikan ${icon('arrow-up-right')}</button>
    </div>
    <section class="edisi__refs">
      <header class="edisi__refs-head">
        <p class="eyebrow">Rujukan</p>
        <h2>Selalu bersumber</h2>
        <p>Nama, tahun, judul. Setiap klaim di edisi ini bisa kamu telusuri sendiri.</p>
      </header>
      ${referenceList(ed.references)}
      ${tags}
    </section>
    ${
      related.length
        ? `<section class="related">
      <header class="section__head">
        <p class="eyebrow">Baca juga</p>
        <h2 class="section__title">Dari rubrik ${esc(r.name)} dan sekitarnya</h2>
      </header>
      <div class="cards">
${relatedCards}
      </div>
    </section>`
        : ''
    }
  </article>`;
}

export function editionDescription(ed) {
  return ed.summary;
}

export function editionKeywords(ed) {
  return (ed.tags ?? []).join(', ');
}

export { inline };
