// Daftar edisi dan editor edisi (slide, Data Bicara, Kutipan Redaksi).

import { h, icon, toast, confirmDialog, debounce, clone, withBusy } from '../ui.js';
import { renderField, renderFields, renderList } from '../form.js';
import { createPreview } from '../preview.js';
import { openMediaPicker } from '../media.js';
import { store, saveEdition, deleteEdition, mediaUrl } from '../store.js';
import { BASE, sitePath } from '../base.js';
import {
  EDITION_TYPES,
  CHART_TYPES,
  emptyEdition,
  normalizeEdition,
  validateEdition,
  suggestEditionNo,
  suggestRubricNo,
  getRubric,
  editionRubrics,
  slideCount,
  readingTime,
} from '../../../shared/model.js';
import { slugify, todayISO, formatDateShort } from '../../../shared/text.js';
import { renderSlides } from '../../../shared/cards.js';
import { renderChart } from '../../../shared/chart.js';
import { card, badge, issuesBox, saveBar, backLink, emptyState, errorText } from './common.js';

const STATUS_OPTIONS = [
  { value: 'published', label: 'Terbit — tampil di situs' },
  { value: 'draft', label: 'Draf — belum tampil' },
];

function searchText(ed, rubricName) {
  return [ed.title, ed.summary, ed.slug, rubricName, ...(ed.tags || [])].join(' ').toLowerCase();
}

/* ---------- Daftar ---------- */

export function editionListView() {
  const { editions, rubrics } = store.content;
  const state = { q: '', rubric: 'all', status: 'all' };

  const search = h('input', {
    class: 'adm-input',
    type: 'search',
    placeholder: 'Cari judul, ringkasan, atau tagar…',
    'aria-label': 'Cari edisi',
  });
  const rubricSel = h(
    'select',
    { class: 'adm-input', 'aria-label': 'Filter rubrik' },
    h('option', { value: 'all' }, 'Semua rubrik'),
    editionRubrics(rubrics).map((r) => h('option', { value: r.id }, r.name)),
  );
  const statusSel = h(
    'select',
    { class: 'adm-input', 'aria-label': 'Filter status' },
    h('option', { value: 'all' }, 'Semua status'),
    h('option', { value: 'published' }, 'Terbit'),
    h('option', { value: 'draft' }, 'Draf'),
  );
  const count = h('span', { class: 'adm-muted' });
  const list = h('div', { class: 'adm-rows' });

  const render = () => {
    const rows = editions.filter((ed) => {
      if (state.rubric !== 'all' && ed.rubric !== state.rubric) return false;
      if (state.status !== 'all' && ed.status !== state.status) return false;
      if (state.q && !searchText(ed, getRubric(rubrics, ed.rubric).name).includes(state.q)) return false;
      return true;
    });
    count.textContent = `${rows.length} dari ${editions.length} edisi`;
    list.replaceChildren();
    if (!rows.length) {
      list.append(emptyState('Tidak ada edisi yang cocok dengan filter ini.'));
      return;
    }
    for (const ed of rows) {
      const r = getRubric(rubrics, ed.rubric);
      const actions = h(
        'div',
        { class: 'adm-row__actions' },
        h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `#/edisi/${ed.slug}` }, 'Edit'),
        ed.status === 'published'
          ? h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`edisi/${ed.slug}/`), target: '_blank', rel: 'noopener' }, 'Lihat', icon('external', 14))
          : null,
      );
      list.append(
        h(
          'article',
          { class: 'adm-row' },
          h(
            'div',
            { class: 'adm-row__main' },
            h(
              'p',
              { class: 'adm-row__meta' },
              badge(ed.status),
              h('span', {}, `${r.name} · Edisi ${ed.edition} · No. ${ed.number} · ${formatDateShort(ed.date)}`),
            ),
            h('h3', { class: 'adm-row__title' }, h('a', { href: `#/edisi/${ed.slug}` }, ed.title)),
            h('p', { class: 'adm-row__summary' }, ed.summary),
            h('p', { class: 'adm-row__sub' }, `${slideCount(ed)} slide · ${readingTime(ed)} menit baca${ed.featured ? ' · edisi utama' : ''}`),
          ),
          actions,
        ),
      );
    }
  };

  search.addEventListener('input', () => {
    state.q = search.value.trim().toLowerCase();
    render();
  });
  rubricSel.addEventListener('change', () => {
    state.rubric = rubricSel.value;
    render();
  });
  statusSel.addEventListener('change', () => {
    state.status = statusSel.value;
    render();
  });
  render();

  return {
    title: 'Edisi',
    subtitle: 'Semua edisi di content/editions.json.',
    actions: [h('a', { class: 'adm-btn adm-btn--primary', href: '#/edisi/baru' }, icon('plus', 16), 'Edisi baru')],
    el: h(
      'div',
      { class: 'adm-stack' },
      h('div', { class: 'adm-toolbar adm-toolbar--filters' }, search, rubricSel, statusSel, count),
      list,
    ),
  };
}

/* ---------- Editor ---------- */

export function editionEditorView({ slug, navigate }) {
  const { editions, rubrics, site } = store.content;
  const rubricChoices = editionRubrics(rubrics);
  let original = slug ? editions.find((e) => e.slug === slug) : null;
  if (slug && !original) {
    return {
      title: 'Edisi tidak ditemukan',
      el: h('div', { class: 'adm-stack' }, backLink('#/edisi', 'Kembali ke daftar edisi'), emptyState('Edisi ini tidak ada di repositori. Mungkin sudah dihapus atau slug-nya berubah.')),
    };
  }
  let isNew = !original;
  const today = todayISO();
  const startRubric = rubricChoices[0]?.id || '';
  const draft = normalizeEdition(
    clone(
      original ||
        emptyEdition({
          date: today,
          rubric: startRubric,
          edition: suggestEditionNo(today, editions),
          number: suggestRubricNo(startRubric, editions),
        }),
    ),
  );

  let dirty = false;
  let slugTouched = !isNew;
  let numberTouched = !isNew;
  let editionTouched = !isNew;
  let slugInput = null;
  let numberInput = null;
  let editionInput = null;

  const issues = issuesBox();
  const preview = createPreview('Pratinjau edisi');
  const body = h('div', { class: 'adm-stack' });
  const bar = saveBar({ saveLabel: 'Simpan edisi', onSave: save, onCancel: () => navigate('#/edisi') });

  const ctx = {
    resolveImage: mediaUrl,
    pickImage: (cb) => openMediaPicker(cb),
    onChange(def) {
      dirty = true;
      bar.setDirty(true);
      const key = def?.key;
      if (key === 'slug') slugTouched = true;
      if (key === 'number') numberTouched = true;
      if (key === 'edition') editionTouched = true;
      if (key === 'title' && !slugTouched && slugInput) {
        draft.slug = slugify(draft.title);
        slugInput.value = draft.slug;
      }
      if (key === 'rubric' && !numberTouched && numberInput) {
        draft.number = suggestRubricNo(draft.rubric, editions);
        numberInput.value = draft.number;
      }
      if (key === 'date' && !editionTouched && editionInput) {
        draft.edition = suggestEditionNo(draft.date, editions);
        editionInput.value = draft.edition;
      }
      if (key === 'type') renderBody();
      refresh();
    },
  };

  function previewHtml() {
    const pctx = { site, rubrics, base: BASE };
    const ed = normalizeEdition(draft);
    const parts = [];
    if (ed.type === 'data') {
      const chart = renderChart(ed.chart);
      if (chart) parts.push(`<div class="pv-chart">${chart}</div>`);
    }
    parts.push(renderSlides(ed, pctx));
    return parts.join('\n');
  }

  function check() {
    return validateEdition(draft, { rubrics, editions: editions.filter((e) => e.slug !== original?.slug) });
  }

  function updateIssues() {
    const res = check();
    issues.update(res);
    bar.saveBtn.disabled = res.errors.length > 0;
    return res;
  }

  const refresh = debounce(() => {
    updateIssues();
    preview.update(previewHtml());
  }, 180);

  function slidesSection() {
    return card(
      'Isi slide',
      'Slide sampul dibuat otomatis dari judul, ringkasan, dan gambar. Isi di bawah tampil sebagai slide 2 dan seterusnya.',
      renderList(
        {
          key: 'slides',
          itemLabel: 'Slide',
          itemTitle: 'heading',
          addLabel: 'Tambah slide',
          wide: true,
          fields: [
            { key: 'heading', label: 'Judul slide', type: 'text', wide: true },
            {
              key: 'label',
              label: 'Label slide',
              type: 'text',
              hint: 'Opsional. Tampil sebagai kicker “01 · Label”. Kosong = rubrik · no.',
            },
            {
              key: 'marginalia',
              label: 'Catatan pinggir',
              type: 'text',
              hint: 'Opsional. Satu catatan miring di atas judul, mis. “imajinasi sosiologis”.',
            },
            {
              key: 'pronounce',
              label: 'Cara baca',
              type: 'text',
              hint: 'Opsional. Baris mono di bawah judul untuk entri kamus, mis. “pe·ri·la·ku / nomina”.',
            },
            {
              key: 'tag',
              label: 'Label tujuan',
              type: 'text',
              hint: 'Opsional. Baris kecil di atas judul, mis. “Tujuan 01 dari 04”.',
            },
            {
              key: 'tagEn',
              label: 'Istilah asli',
              type: 'text',
              hint: 'Opsional. Tampil miring di kanan label, mis. “Cultural sensitivity”.',
            },
            {
              key: 'body',
              label: 'Isi slide',
              type: 'textarea',
              rows: 6,
              wide: true,
              hint: 'Paragraf dipisah baris kosong. Daftar bernomor: “01. **LABEL** teks”. Baris istilah: “- **LABEL** teks”. Catatan merah: “! teks”. Catatan kaki: “_ teks”. Kotak tinta: “> **LABEL** teks”. **tebal** dan *miring* didukung.',
            },
            {
              key: 'pairs',
              label: 'Kartu pendamping',
              type: 'list',
              itemLabel: 'Kartu',
              layout: 'row',
              itemTitle: 'title',
              addLabel: 'Tambah kartu',
              hint: 'Opsional. Dua kartu tampil berdampingan dengan tanda +; tiga kartu atau lebih jadi kisi dua kolom.',
              wide: true,
              fields: [
                { key: 'label', label: 'Label', type: 'text' },
                { key: 'title', label: 'Judul', type: 'text' },
                { key: 'text', label: 'Teks', type: 'text' },
              ],
            },
          ],
        },
        draft,
        'slides',
        ctx,
      ),
    );
  }

  function chartSection() {
    const chart = draft.chart;
    return card(
      'Grafik',
      'Grafik tampil di atas deck slide. Titik terakhir disorot merah.',
      h(
        'div',
        { class: 'adm-grid' },
        renderFields(
          [
            { key: 'type', label: 'Tipe grafik', type: 'select', options: CHART_TYPES },
            { key: 'title', label: 'Judul grafik', type: 'text', wide: true },
            { key: 'unit', label: 'Satuan', type: 'text', hint: 'Mis. % atau ribu orang.' },
            { key: 'source', label: 'Sumber data', type: 'textarea', rows: 2, hint: 'Lembaga, tahun, dan catatan pembulatan.', wide: true },
          ],
          chart,
          ctx,
        ),
      ),
      renderList(
        {
          key: 'series',
          itemLabel: 'Titik data',
          itemTitle: 'label',
          layout: 'row',
          addLabel: 'Tambah titik data',
          wide: true,
          fields: [
            { key: 'label', label: 'Label', type: 'text' },
            { key: 'value', label: 'Nilai', type: 'number' },
            { key: 'display', label: 'Tampilan', type: 'text', hint: 'Kosongkan untuk otomatis.' },
          ],
        },
        chart,
        'series',
        ctx,
      ),
    );
  }

  function quoteSection() {
    const quote = draft.quote;
    return card(
      'Kutipan',
      'Kartu kutipan beserta catatan redaksi. Tipe ini tidak memakai slide.',
      h(
        'div',
        { class: 'adm-grid' },
        renderFields(
          [
            { key: 'text', label: 'Teks kutipan', type: 'textarea', rows: 4, required: true, wide: true },
            { key: 'author', label: 'Tokoh', type: 'text', required: true },
            { key: 'source', label: 'Sumber', type: 'text', hint: 'Karya dan tahun.' },
            { key: 'note', label: 'Catatan', type: 'text', hint: 'Mis. “Terjemahan redaksi”.' },
            { key: 'meaning', label: 'Maksudnya', type: 'textarea', rows: 4, wide: true },
            { key: 'everyday', label: 'Sehari-harinya', type: 'textarea', rows: 4, wide: true },
          ],
          quote,
          ctx,
        ),
      ),
    );
  }

  function renderBody() {
    body.replaceChildren();
    if (draft.type === 'quote') {
      body.append(quoteSection());
      return;
    }
    body.append(slidesSection());
    if (draft.type === 'data') body.append(chartSection());
  }

  const identity = h(
    'div',
    { class: 'adm-grid' },
    renderFields(
      [
        { key: 'title', label: 'Judul edisi', type: 'text', required: true, wide: true },
        { key: 'slug', label: 'Slug (alamat halaman)', type: 'text', hint: 'Hanya huruf kecil, angka, dan tanda hubung.', wide: true },
        { key: 'type', label: 'Tipe', type: 'select', options: EDITION_TYPES },
        { key: 'rubric', label: 'Rubrik', type: 'select', options: rubricChoices.map((r) => ({ value: r.id, label: r.name })) },
        { key: 'edition', label: 'Nomor edisi', type: 'text', hint: 'Tiga digit, mis. 004.' },
        { key: 'number', label: 'Nomor rubrik', type: 'text', hint: 'Dua digit, mis. 04.' },
        { key: 'date', label: 'Tanggal', type: 'date' },
        { key: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS },
        {
          key: 'featured',
          type: 'checkbox',
          checkLabel: 'Jadikan edisi utama di beranda',
          hint: 'Edisi utama tampil paling atas. Bila lebih dari satu, yang terbaru dipakai.',
          wide: true,
        },
      ],
      draft,
      ctx,
    ),
  );
  slugInput = identity.querySelector('[data-key="slug"] input');
  numberInput = identity.querySelector('[data-key="number"] input');
  editionInput = identity.querySelector('[data-key="edition"] input');

  renderBody();

  async function save() {
    const res = updateIssues();
    if (res.errors.length) {
      issues.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Masih ada isian yang harus diperbaiki.', { type: 'error' });
      return;
    }
    await withBusy(bar.saveBtn, 'Menyimpan…', async () => {
      try {
        const out = await saveEdition(res.edition, { originalSlug: original?.slug || '', isNew });
        dirty = false;
        bar.setDirty(false);
        toast('Edisi tersimpan di GitHub. Situs diperbarui dalam ±1–2 menit.', {
          link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null,
        });
        if (isNew || res.edition.slug !== original?.slug) {
          navigate(`#/edisi/${res.edition.slug}`);
          return;
        }
        original = normalizeEdition(res.edition);
        isNew = false;
        updateIssues();
      } catch (err) {
        updateIssues();
        toast(errorText(err), { type: 'error', timeout: 9000 });
      }
    });
  }

  async function remove() {
    if (!original) return;
    const ok = await confirmDialog({
      title: `Hapus “${original.title}”?`,
      message: 'Edisi akan dihapus dari repositori dan halaman publiknya akan hilang. Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: 'Hapus edisi',
      danger: true,
    });
    if (!ok) return;
    try {
      const out = await deleteEdition(original.slug);
      dirty = false;
      toast('Edisi dihapus.', { link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null });
      navigate('#/edisi');
    } catch (err) {
      toast(errorText(err), { type: 'error', timeout: 9000 });
    }
  }

  const topActions = [backLink('#/edisi', 'Semua edisi')];
  if (original && original.status === 'published') {
    topActions.push(h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`edisi/${original.slug}/`), target: '_blank', rel: 'noopener' }, 'Lihat halaman', icon('external', 14)));
  }
  if (original) {
    topActions.push(h('button', { type: 'button', class: 'adm-btn adm-btn--ghost adm-btn--sm adm-btn--danger-text', onclick: remove }, icon('trash', 15), 'Hapus'));
  }

  const el = h(
    'div',
    { class: 'adm-editor' },
    h(
      'div',
      { class: 'adm-editor__form adm-stack' },
      card('Identitas', 'Judul, alamat halaman, rubrik, dan penomoran.', identity),
      card(
        'Ringkasan',
        null,
        h(
          'div',
          { class: 'adm-grid' },
          renderFields(
            [
              { key: 'kicker', label: 'Kicker', type: 'text', hint: 'Label kecil di atas judul, mis. “istilah Pierre Bourdieu”.', wide: true },
              { key: 'summary', label: 'Ringkasan', type: 'textarea', rows: 3, required: true, wide: true, hint: 'Satu atau dua kalimat. Tampil di kartu arsip dan slide sampul.' },
            ],
            draft,
            ctx,
          ),
        ),
      ),
      card(
        'Sampul',
        'Gambar sampul untuk kartu dan slide. Kosongkan untuk memakai wordmark.',
        h(
          'div',
          { class: 'adm-grid' },
          renderFields(
            [
              { key: 'image', label: 'Gambar', type: 'image', wide: true },
              { key: 'alt', label: 'Teks alternatif', type: 'text', hint: 'Deskripsi singkat untuk pembaca layar.', wide: true },
              { key: 'caption', label: 'Keterangan gambar', type: 'text', hint: 'Tampil sebagai “Gbr. 1 — …”.', wide: true },
              {
                key: 'wide',
                label: 'Gambar lebar (banner)',
                type: 'checkbox',
                checkLabel: 'Pakai rasio banner 16:5, bukan 3:2',
                hint: 'Untuk gambar panorama seperti sampul edisi perkenalan.',
                wide: true,
              },
            ],
            draft.cover,
            ctx,
          ),
        ),
      ),
      body,
      card(
        'Rujukan',
        'Sosiografis selalu bersumber: nama, tahun, judul.',
        renderList(
          {
            key: 'references',
            itemLabel: 'Rujukan',
            layout: 'row',
            addLabel: 'Tambah rujukan',
            wide: true,
            fields: [
              { key: 'text', label: 'Teks rujukan', type: 'textarea', rows: 2 },
              { key: 'url', label: 'URL (opsional)', type: 'url' },
            ],
          },
          draft,
          'references',
          ctx,
        ),
      ),
      card(
        'Tagar',
        null,
        h('div', { class: 'adm-grid' }, renderField({ key: 'tags', label: 'Tagar', type: 'tags', hint: 'Pisahkan dengan koma, tanpa tanda #.', wide: true }, draft, 'tags', ctx)),
      ),
      issues.el,
      bar.el,
    ),
    h('aside', { class: 'adm-editor__preview' }, preview.el),
  );

  updateIssues();
  preview.update(previewHtml());

  return {
    title: isNew ? 'Edisi baru' : 'Edit edisi',
    subtitle: original ? `${getRubric(rubrics, original.rubric).name} · Edisi ${original.edition} · No. ${original.number}` : 'Isi formulir, lalu simpan untuk menerbitkan.',
    actions: topActions,
    el,
    canLeave: async () => {
      if (!dirty) return true;
      return confirmDialog({
        title: 'Tinggalkan halaman?',
        message: 'Perubahan pada edisi ini belum disimpan dan akan hilang.',
        confirmLabel: 'Tinggalkan',
        danger: true,
      });
    },
    isDirty: () => dirty,
    onDestroy: () => preview.destroy(),
  };
}
