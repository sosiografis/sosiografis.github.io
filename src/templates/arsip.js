// Halaman arsip: /arsip/ dan /arsip/<rubrik>/

import { esc, inline, pad } from '../shared/text.js';
import { url, archiveItem } from '../shared/cards.js';
import { getRubric, publishedEditions, isEditionRubric, rubricHref } from '../shared/model.js';
import { icon } from '../shared/icons.js';

export function renderArsip(ctx, rubricId = '') {
  const published = publishedEditions(ctx.editions);
  const rubric = rubricId ? getRubric(ctx.rubrics, rubricId) : null;
  const counts = new Map();
  for (const ed of published) counts.set(ed.rubric, (counts.get(ed.rubric) ?? 0) + 1);

  const chips = [
    `<a class="chip${rubricId ? '' : ' is-active'}" href="${esc(url(ctx, 'arsip/'))}" data-filter="all"${rubricId ? '' : ' aria-current="page"'}>Semua <span>${published.length}</span></a>`,
    ...ctx.rubrics
      .filter(isEditionRubric)
      .map((r) => {
        const active = r.id === rubricId;
        return `<a class="chip${active ? ' is-active' : ''}" href="${esc(url(ctx, `arsip/${r.id}/`))}" data-filter="${esc(r.id)}"${active ? ' aria-current="page"' : ''}>${esc(r.name)} <span>${counts.get(r.id) ?? 0}</span></a>`;
      }),
    ...ctx.rubrics
      .filter((r) => !isEditionRubric(r))
      .map((r) => `<a class="chip chip--ext" href="${esc(url(ctx, rubricHref(r)))}">${esc(r.name)} ${icon('arrow-right')}</a>`),
  ].join('');

  const items = published
    .map((ed) => {
      const html = archiveItem(ed, ctx);
      return rubricId && ed.rubric !== rubricId ? html.replace('<article ', '<article hidden ') : html;
    })
    .join('\n');
  const visible = rubricId ? published.filter((e) => e.rubric === rubricId).length : published.length;

  const head = rubric
    ? `<p class="eyebrow">Arsip · ${published.length} edisi</p>
    <h1 class="page-title">${esc(rubric.name)}</h1>
    <p class="page-lead">${inline(rubric.description)}</p>`
    : `<p class="eyebrow">Arsip · ${published.length} edisi · bertambah tiap pekan</p>
    <h1 class="page-title">Arsip Edisi</h1>
    <p class="page-lead">Setiap unggahan adalah edisi, setiap kategori adalah rubrik. Pilih satu rubrik atau cari satu kata — semuanya bersumber, semuanya bisa disimpan.</p>`;

  return `<section class="page-head">
    ${head}
  </section>
  <section class="archive" data-archive data-active="${esc(rubricId || 'all')}">
    <div class="archive__controls">
      <nav class="chips" aria-label="Filter rubrik">${chips}</nav>
      <div class="archive__tools">
        <label class="search">
          <span class="sr-only">Cari edisi</span>
          <span class="search__icon">${icon('search')}</span>
          <input type="search" id="arsip-cari" placeholder="Cari edisi" autocomplete="off" spellcheck="false">
        </label>
        <button type="button" class="chip chip--saved" data-filter="saved" aria-pressed="false">Tersimpan <span data-saved-count>0</span></button>
      </div>
    </div>
    <p class="archive__count"><span data-visible-count>${visible}</span> edisi</p>
    ${
      published.length
        ? `<div class="cards cards--archive" id="arsip-daftar">
${items}
    </div>
    <p class="archive__empty" hidden>Tidak ada edisi yang cocok dengan pilihanmu.</p>`
        : `<p class="archive__empty">Belum ada edisi${rubric ? ' di rubrik ini' : ''}. Edisi baru ditambahkan lewat dashboard redaksi.</p>`
    }
  </section>`;
}

export function arsipTitle(ctx, rubricId = '') {
  return rubricId ? `Arsip ${getRubric(ctx.rubrics, rubricId).name}` : 'Arsip Edisi';
}

export function archiveCountLabel(n) {
  return `${pad(n)}`;
}
