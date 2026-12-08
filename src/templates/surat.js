// Halaman Surat Pembaca.

import { esc, inline, pad } from '../shared/text.js';
import { url, figure, letterArticle } from '../shared/cards.js';
import { publishedLetters } from '../shared/model.js';

export function renderSurat(ctx) {
  const p = ctx.site.lettersPage;
  const letters = publishedLetters(ctx.letters);
  const figureHtml = p.image
    ? figure(p.image, { alt: p.imageAlt, caption: p.imageCaption, className: 'page-head__figure', eager: true, base: ctx.base })
    : '';
  const items = letters.map((l) => letterArticle(l, ctx, { headingTag: 'h3' })).join('\n');

  return `<section class="page-head page-head--split">
    <div class="page-head__text">
      <p class="eyebrow">${esc(p.label)} · ${esc(p.subtitle)}</p>
      <h1 class="page-title">${inline(p.title)}</h1>
      <p class="page-lead">${inline(p.intro)}</p>
    </div>
    ${figureHtml}
  </section>

  <section class="letters-page">
    <form class="letter-form" id="kirim" novalidate
      data-endpoint="${esc(p.formEndpoint || '')}"
      data-email="${esc(p.email || '')}"
      data-repo="${esc(p.repo || '')}"
      data-label="${esc(p.githubLabel || 'surat-pembaca')}">
      <p class="eyebrow">${esc(p.formLabel)}</p>
      <h2 class="letter-form__title">${inline(p.formTitle)}</h2>
      <div class="field">
        <label for="surat-nama">${esc(p.nameLabel)}</label>
        <input id="surat-nama" name="nama" type="text" maxlength="80" autocomplete="name" required>
      </div>
      <div class="field">
        <label for="surat-kota">${esc(p.cityLabel)}</label>
        <input id="surat-kota" name="kota" type="text" maxlength="80">
      </div>
      <div class="field">
        <label for="surat-tanya">${esc(p.questionLabel)} <span class="field__counter"><span data-count>0</span> / 600</span></label>
        <textarea id="surat-tanya" name="pertanyaan" rows="5" maxlength="600" required placeholder="${esc(p.questionHint)}"></textarea>
      </div>
      <button class="btn btn--primary" type="submit">${esc(p.submitLabel)}</button>
      <p class="letter-form__note">${inline(p.formNote)}</p>
      <div class="letter-form__result" id="surat-hasil" role="status" aria-live="polite" hidden></div>
    </form>

    <div class="letters-list">
      <header class="section__head">
        <p class="eyebrow">${esc(p.answeredTitle)}</p>
        <h2 class="section__title">${pad(letters.length)} surat</h2>
      </header>
${letters.length ? items : '<p class="archive__empty">Belum ada surat yang dijawab redaksi.</p>'}
    </div>
  </section>`;
}

export { url };
