// Halaman beranda.

import { esc, inline, formatDateShort, numberWord } from '../shared/text.js';
import { url, figure, letterArticle, editionRow, titleSize, rubricGrid } from '../shared/cards.js';
import { getRubric, slideCount, readingTime, publishedEditions, publishedLetters } from '../shared/model.js';
import { renderChart } from '../shared/chart.js';
import { logoUrl, stamp } from '../shared/brand.js';
import { icon } from '../shared/icons.js';

function hero(ed, ctx) {
  const r = getRubric(ctx.rubrics, ed.rubric);
  const media = ed.cover?.image
    ? figure(ed.cover.image, {
        alt: ed.cover.alt || ed.title,
        caption: ed.cover.caption,
        className: 'hero__figure',
        eager: true,
        base: ctx.base,
        wide: Boolean(ed.cover.wide),
      })
    : stamp({ className: 'stamp stamp--tilted' });
  // Marginalia: catatan pinggir redaksi, satu per kanvas.
  const marginalia = ed.kicker ? `<p class="marginalia">${icon('arrow-down-right')}${inline(ed.kicker)}</p>` : '';
  // Titik masuk pembaca baru: edisi perdana, selama bukan edisi yang sedang disorot.
  const first = publishedEditions(ctx.editions).slice().reverse()[0];
  const startLink = first && first.slug !== ed.slug
    ? `<a class="btn btn--ghost" href="${esc(url(ctx, `edisi/${first.slug}/`))}">Mulai dari edisi perdana</a>`
    : '';
  return `<section class="hero${ed.cover?.wide ? ' hero--wide' : ''}">
    <div class="hero__text">
      <div class="hero__top">
        <p class="eyebrow">Edisi ${esc(ed.edition)} · ${esc(r.name)} · No. ${esc(ed.number)}</p>
        ${marginalia}
      </div>
      <h1 class="hero__title hero__title--${titleSize(ed.title)}"><a href="${esc(url(ctx, `edisi/${ed.slug}/`))}">${inline(ed.title)}</a></h1>
      <p class="hero__summary">${inline(ed.summary)}</p>
      <div class="hero__actions">
        <a class="btn btn--primary" href="${esc(url(ctx, `edisi/${ed.slug}/`))}">Baca edisi ini ${icon('arrow-right')}</a>
        ${startLink}
        <p class="hero__meta">${slideCount(ed)} slide · ${readingTime(ed)} menit baca · ${esc(formatDateShort(ed.date))}</p>
      </div>
    </div>
    <div class="hero__media">${media}</div>
  </section>`;
}

function rubricsSection(ctx) {
  const count = ctx.rubrics.length;
  return `<section class="section rubrics">
    <header class="section__head">
      <p class="eyebrow">${esc(numberWord(count))} rubrik tetap</p>
      <h2 class="section__title">${esc(ctx.site.home.rubricsTitle)}</h2>
    </header>
    ${rubricGrid(ctx)}
  </section>`;
}

/** Band retensi: ajakan kembali setelah edisi utama (S-07). */
function keepReadingSection(list, ctx) {
  const picks = list.filter((ed) => ed.featured !== true).slice(0, 3);
  if (picks.length < 1) return '';
  const socials = (ctx.site.socials ?? []).filter((s) => s.url);
  const follow = socials.length
    ? `<ul class="keep__socials">${socials
        .map((s) => `<li><a class="link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.platform)} ${esc(s.handle)} ${icon('arrow-up-right')}</a></li>`)
        .join('')}</ul>`
    : '';
  return `<section class="section section--tight keep">
    <header class="section__head section__head--row">
      <div>
        <p class="eyebrow">Terus membaca</p>
        <h2 class="section__title">${inline(ctx.site.home.archiveTitle || 'Jelajahi edisi Sosiografis')}</h2>
        <p class="section__lead">${esc(ctx.site.home.keepLead || 'Simpan yang menarik, lalu ikuti kanal kami supaya edisi baru tidak lewat.')}</p>
      </div>
      <a class="link" href="${esc(url(ctx, 'arsip/'))}">Lihat semua edisi ${icon('arrow-right')}</a>
    </header>
    <div class="rows">${picks.map((ed) => editionRow(ed, ctx)).join('')}</div>
    <div class="keep__follow">
      ${follow}
      <a class="link" href="${esc(url(ctx, 'feed.xml'))}">Ikuti lewat RSS ${icon('arrow-up-right')}</a>
    </div>
  </section>`;
}

function aboutSection(ctx) {
  const h = ctx.site.home;
  return `<section class="section about-band">
    <div class="about-band__text">
      <p class="eyebrow">${esc(h.aboutLabel)}</p>
      <h2 class="section__title">${inline(h.aboutTitle)}</h2>
      <p class="about-band__body">${inline(h.aboutBody)}</p>
      <a class="link" href="${esc(url(ctx, 'tentang/'))}">${esc(h.aboutCta)} ${icon('arrow-right')}</a>
    </div>
    <div class="about-band__mark"><img src="${esc(logoUrl(ctx, 'masthead'))}" alt="" width="1400" height="360" loading="lazy"></div>
  </section>`;
}

function dataSection(ed, ctx) {
  if (!ed) return '';
  const r = getRubric(ctx.rubrics, ed.rubric);
  const h = ctx.site.home;
  return `<section class="section data">
    <div class="data__text">
      <p class="eyebrow">${esc(r.name)}</p>
      <p class="data__sub">${esc(h.dataSubtitle)}</p>
      <p class="data__meta">Edisi ${esc(ed.edition)} · No. ${esc(ed.number)} · ${esc(formatDateShort(ed.date))}</p>
      <h2 class="section__title"><a href="${esc(url(ctx, `edisi/${ed.slug}/`))}">${inline(ed.title)}</a></h2>
      <p class="data__summary">${inline(ed.summary)}</p>
      <a class="btn" href="${esc(url(ctx, `edisi/${ed.slug}/`))}">${esc(h.dataCta)} ${icon('arrow-right')}</a>
    </div>
    <div class="data__chart">${renderChart(ed.chart)}</div>
  </section>`;
}

function quoteSection(ed, ctx) {
  if (!ed?.quote) return '';
  const r = getRubric(ctx.rubrics, ed.rubric);
  const q = ed.quote;
  return `<section class="section quote-band">
    <a class="quote-band__link" href="${esc(url(ctx, `edisi/${ed.slug}/`))}">
      <p class="eyebrow eyebrow--light">${esc(r.name)} · No. ${esc(ed.number)}</p>
      <span class="quote-band__mark" aria-hidden="true">“</span>
      <blockquote class="quote-band__text"><p>${inline(q.text)}</p></blockquote>
      <p class="quote-band__author">${esc(q.author)}</p>
      <p class="quote-band__source">${esc([q.source, q.note].filter(Boolean).join(' · '))}</p>
      <span class="quote-band__cta">${esc(ctx.site.home.quoteCta)} ${icon('arrow-right')}</span>
    </a>
  </section>`;
}

function lettersSection(letter, ctx) {
  if (!letter) return '';
  const h = ctx.site.home;
  return `<section class="section letters">
    <div class="letters__inner">
      ${letterArticle(letter, ctx, { headingTag: 'h2' })}
      <div class="letters__cta">
        <a class="btn btn--primary" href="${esc(url(ctx, 'surat-pembaca/#kirim'))}">${esc(h.lettersCtaPrimary)}</a>
        <a class="btn btn--ghost" href="${esc(url(ctx, 'surat-pembaca/'))}">${esc(h.lettersCtaSecondary)}</a>
      </div>
    </div>
  </section>`;
}

export function renderHome(ctx) {
  const published = publishedEditions(ctx.editions);
  const featured = published.find((e) => e.featured) ?? published[0];
  const data = published.find((e) => e.type === 'data' || e.rubric === 'data-bicara');
  const quote = published.find((e) => e.type === 'quote' || e.rubric === 'kutipan-redaksi');
  const letter = publishedLetters(ctx.letters)[0];
  const parts = [];
  if (featured) parts.push(hero(featured, ctx));
  parts.push(rubricsSection(ctx));
  parts.push(aboutSection(ctx));
  if (data) parts.push(dataSection(data, ctx));
  if (quote) parts.push(quoteSection(quote, ctx));
  if (letter) parts.push(lettersSection(letter, ctx));
  parts.push(keepReadingSection(published, ctx));
  return parts.join('\n');
}
