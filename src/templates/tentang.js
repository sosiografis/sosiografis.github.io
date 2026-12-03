// Halaman Tentang.

import { esc, inline, paragraphs, pad, numberWord } from '../shared/text.js';
import { url, figure } from '../shared/cards.js';
import { getRubric } from '../shared/model.js';

export function renderTentang(ctx) {
  const a = ctx.site.about;
  const fig = a.image
    ? figure(a.image, { alt: a.imageAlt, caption: a.imageCaption, className: 'page-head__figure', eager: true, base: ctx.base })
    : '';

  const missions = (a.missions ?? [])
    .map((m, i) => `<li class="numbered__item"><span class="numbered__num" aria-hidden="true">${pad(i + 1)}</span><span>${inline(m)}</span></li>`)
    .join('');

  const values = (a.values ?? [])
    .map(
      (v, i) => `<li class="value">
        <span class="value__num" aria-hidden="true">${pad(i + 1)}</span>
        <h3 class="value__title">${inline(v.title)}</h3>
        <p class="value__body">${inline(v.body)}</p>
      </li>`,
    )
    .join('');

  const steps = (a.writingSteps ?? [])
    .map(
      (s, i) => `<li class="step">
        <span class="step__num" aria-hidden="true">${pad(i + 1)}</span>
        <div>
          <h3 class="step__title">${inline(s.title)}</h3>
          <p class="step__body">${inline(s.body)}</p>
        </div>
      </li>`,
    )
    .join('');

  const examples = (a.examples ?? [])
    .map(
      (ex) => `<div class="example">
        <div class="note note--good">
          <p class="note__label">Begini</p>
          <blockquote><p>${inline(ex.good)}</p></blockquote>
          <p class="note__why">${inline(ex.goodNote)}</p>
        </div>
        <div class="note note--bad">
          <p class="note__label">Bukan begini</p>
          <blockquote><p>${inline(ex.bad)}</p></blockquote>
          <p class="note__why">${inline(ex.badNote)}</p>
        </div>
      </div>`,
    )
    .join('');

  const columns = a.scheduleColumns ?? ['Hari', 'Rubrik', 'Instagram', 'TikTok', 'X'];
  const rows = (a.schedule ?? [])
    .map((row) => {
      const r = getRubric(ctx.rubrics, row.rubric);
      const rubricCell = ctx.rubrics.some((x) => x.id === row.rubric)
        ? `<a href="${esc(url(ctx, r.external || r.id === 'surat-pembaca' ? 'surat-pembaca/' : `arsip/${r.id}/`))}">${esc(r.name)}</a>`
        : esc(row.rubric);
      return `<tr>
        <th scope="row">${esc(row.day)}</th>
        <td>${rubricCell}</td>
        <td>${esc(row.instagram)}</td>
        <td>${esc(row.tiktok)}</td>
        <td>${esc(row.x)}</td>
      </tr>`;
    })
    .join('');

  const channels = (a.channels ?? [])
    .map(
      (c) => `<li class="channel">
        <span class="channel__role">${esc(c.role)}</span>
        <h3 class="channel__platform">${esc(c.platform)}</h3>
        <p class="channel__body">${inline(c.body)}</p>
        <span class="channel__handle">${esc(ctx.site.handle)}</span>
      </li>`,
    )
    .join('');

  return `<section class="page-head page-head--split">
    <div class="page-head__text">
      <p class="eyebrow">${esc(a.label)} · ${esc(a.subtitle)}</p>
      <h1 class="page-title">${inline(a.title)}</h1>
      <p class="page-lead">${inline(a.lead)}</p>
      ${paragraphs(a.body, 'page-head__body')}
    </div>
    ${fig}
  </section>

  <section class="section pullquote">
    <span class="pullquote__mark" aria-hidden="true">“</span>
    <blockquote class="pullquote__text"><p>${inline(a.quote)}</p></blockquote>
    <p class="pullquote__by">${inline(a.quoteAttribution)}</p>
  </section>

  <section class="section visi">
    <div class="visi__col">
      <p class="eyebrow">${esc(a.visionLabel)}</p>
      <p class="visi__text">${inline(a.vision)}</p>
    </div>
    <div class="visi__col">
      <p class="eyebrow">${esc(a.missionLabel)}</p>
      <ol class="numbered">${missions}</ol>
    </div>
  </section>

  <section class="section values">
    <header class="section__head">
      <p class="eyebrow">${esc(a.valuesTitle)}</p>
      <h2 class="section__title">${esc(a.valuesSubtitle)}</h2>
    </header>
    <ul class="value-grid">${values}</ul>
  </section>

  <section class="section writing">
    <header class="section__head">
      <p class="eyebrow">${esc(a.writingLabel)}</p>
      <h2 class="section__title">${inline(a.writingTitle)}</h2>
      <p class="section__lead">${inline(a.writingIntro)}</p>
    </header>
    <ol class="steps">${steps}</ol>
    <div class="examples">${examples}</div>
  </section>

  <section class="section schedule">
    <header class="section__head">
      <p class="eyebrow">${esc(a.scheduleLabel)}</p>
      <h2 class="section__title">${esc(a.scheduleSubtitle)}</h2>
    </header>
    <div class="table-wrap">
      <table class="table">
        <thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="schedule__note">${inline(a.scheduleNote)}</p>
  </section>

  <section class="section channels">
    <header class="section__head">
      <p class="eyebrow">${esc(a.channelsLabel)}</p>
      <h2 class="section__title">${esc(a.channelsSubtitle)}</h2>
    </header>
    <ul class="channel-grid">${channels}</ul>
  </section>

  <section class="section cta">
    <a class="btn btn--primary" href="${esc(url(ctx, 'arsip/'))}">${esc(a.ctaPrimary)} <span aria-hidden="true">→</span></a>
    <a class="btn btn--ghost" href="${esc(url(ctx, 'surat-pembaca/#kirim'))}">${esc(a.ctaSecondary)}</a>
  </section>`;
}

export { numberWord };
