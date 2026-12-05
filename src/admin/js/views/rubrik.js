// Rubrik: daftar rubrik di content/rubrics.json.

import { h, icon, toast, confirmDialog, clone, withBusy } from '../ui.js';
import { store, saveRubrics } from '../store.js';
import { slugify } from '../../../shared/text.js';
import { LESSON_RUBRIC_ID } from '../../../shared/model.js';
import { rubricMark } from '../../../shared/brand.js';
import { card, issuesBox, saveBar, emptyState, errorText } from './common.js';

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Mark rubrik dari kit (SVG sebaris). */
function mark(id, monogram) {
  const el = h('span', { class: 'adm-monogram' });
  el.innerHTML = rubricMark(id, monogram, { className: 'adm-monogram', small: true });
  return el.firstElementChild;
}

function validate(rubrics) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  rubrics.forEach((r, i) => {
    const label = r.name?.trim() || r.id?.trim() || `#${i + 1}`;
    const id = String(r.id ?? '').trim();
    if (!id) errors.push(`${label}: id wajib diisi.`);
    else if (!ID_RE.test(id)) errors.push(`${label}: id hanya boleh huruf kecil, angka, dan tanda hubung.`);
    else if (seen.has(id)) errors.push(`${label}: id “${id}” duplikat.`);
    seen.add(id);
    if (!String(r.name ?? '').trim()) errors.push(`${label}: nama rubrik wajib diisi.`);
    if (!String(r.monogram ?? '').trim()) errors.push(`${label}: monogram wajib diisi (1–2 huruf).`);
    if (!String(r.description ?? '').trim()) warnings.push(`${label}: deskripsi belum diisi.`);
  });
  if (!rubrics.length) errors.push('Minimal satu rubrik.');
  return { errors, warnings };
}

export function rubricView({ navigate }) {
  const { rubrics, editions, lessons } = store.content;
  const draft = clone(rubrics);
  let existing = new Set(rubrics.map((r) => r.id));
  let newItems = new WeakSet();
  let dirty = false;

  const issues = issuesBox();
  const list = h('div', { class: 'adm-rows' });
  const bar = saveBar({ saveLabel: 'Simpan rubrik', onSave: save, onCancel: () => navigate('#/') });

  const usage = (id) => editions.filter((e) => e.rubric === id).length;
  const lessonUsage = (id) => (id === LESSON_RUBRIC_ID ? lessons.length : 0);

  function updateIssues() {
    const res = validate(draft);
    issues.update(res);
    bar.saveBtn.disabled = res.errors.length > 0;
    return res;
  }

  function mark() {
    dirty = true;
    bar.setDirty(true);
    updateIssues();
  }

  function render() {
    list.replaceChildren();
    if (!draft.length) list.append(emptyState('Belum ada rubrik.'));
    draft.forEach((item, index) => {
      const isNew = newItems.has(item);
      const count = usage(item.id);
      const idInput = h('input', { class: 'adm-input', type: 'text', value: item.id ?? '', readOnly: !isNew, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Id rubrik' });
      const nameInput = h('input', { class: 'adm-input', type: 'text', value: item.name ?? '', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Nama rubrik' });
      const monoInput = h('input', { class: 'adm-input adm-input--mono', type: 'text', value: item.monogram ?? '', maxlength: '2', 'aria-label': 'Monogram' });
      const descInput = h('textarea', { class: 'adm-input', rows: '2', 'aria-label': 'Deskripsi rubrik' });
      descInput.value = item.description ?? '';
      const externalInput = h('input', { type: 'checkbox', class: 'adm-check', disabled: !isNew, 'aria-label': 'Rubrik eksternal' });
      externalInput.checked = Boolean(item.external);

      idInput.addEventListener('input', () => {
        idInput.dataset.touched = '1';
        item.id = idInput.value.trim();
        mark();
      });
      nameInput.addEventListener('input', () => {
        item.name = nameInput.value;
        if (isNew) {
          if (!idInput.dataset.touched) {
            item.id = slugify(item.name);
            idInput.value = item.id;
          }
          if (!monoInput.dataset.touched) {
            item.monogram = (item.name.trim()[0] || '').toUpperCase();
            monoInput.value = item.monogram;
          }
        }
        mark();
      });
      monoInput.addEventListener('input', () => {
        monoInput.dataset.touched = '1';
        item.monogram = monoInput.value;
        mark();
      });
      descInput.addEventListener('input', () => {
        item.description = descInput.value;
        mark();
      });
      externalInput.addEventListener('change', () => {
        if (externalInput.checked) item.external = true;
        else delete item.external;
        mark();
      });

      const lessonCount = lessonUsage(item.id);
      const locked = count > 0 || lessonCount > 0 || Boolean(item.external);
      const removeBtn = h(
        'button',
        {
          type: 'button',
          class: 'adm-icon-btn adm-icon-btn--danger',
          title: locked ? (item.external ? 'Rubrik eksternal tidak bisa dihapus.' : lessonCount ? 'Rubrik Pelajaran tidak bisa dihapus.' : `Masih dipakai ${count} edisi.`) : 'Hapus rubrik',
          'aria-label': `Hapus rubrik ${item.name || index + 1}`,
          disabled: locked,
          onclick: async () => {
            const ok = await confirmDialog({
              title: `Hapus rubrik “${item.name || item.id}”?`,
              message: 'Rubrik akan dihapus dari repositori. Edisi yang memakainya tidak ikut terhapus, tetapi rubriknya harus dibuat ulang.',
              confirmLabel: 'Hapus rubrik',
              danger: true,
            });
            if (!ok) return;
            draft.splice(index, 1);
            render();
            mark();
          },
        },
        icon('trash', 16),
      );

      list.append(
        h(
          'article',
          { class: 'adm-row adm-row--rubric' },
          h(
            'div',
            { class: 'adm-row__main' },
            h(
              'p',
              { class: 'adm-row__meta' },
              mark(item.id, item.monogram),
              h('span', {}, `${count} edisi${lessonCount ? ` · ${lessonCount} materi Pelajaran` : ''}${item.external ? ' · eksternal (tidak punya halaman arsip)' : ''}${isNew ? ' · baru' : ''}`),
            ),
            h(
              'div',
              { class: 'adm-grid' },
              h('div', { class: 'adm-field' }, h('label', { class: 'adm-label' }, 'Id'), idInput),
              h('div', { class: 'adm-field' }, h('label', { class: 'adm-label' }, 'Nama'), nameInput),
              h('div', { class: 'adm-field adm-field--narrow' }, h('label', { class: 'adm-label' }, 'Monogram'), monoInput),
              h('div', { class: 'adm-field adm-field--wide' }, h('label', { class: 'adm-label' }, 'Deskripsi'), descInput),
              isNew
                ? h('div', { class: 'adm-field adm-field--wide' }, h('div', { class: 'adm-check-row' }, externalInput, h('span', { class: 'adm-check-text' }, 'Rubrik eksternal — hanya menampilkan jumlah surat, tanpa halaman arsip')))
                : null,
            ),
          ),
          h('div', { class: 'adm-row__actions' }, removeBtn),
        ),
      );
    });
  }

  async function save() {
    const res = updateIssues();
    if (res.errors.length) {
      issues.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Masih ada isian yang harus diperbaiki.', { type: 'error' });
      return;
    }
    await withBusy(bar.saveBtn, 'Menyimpan…', async () => {
      try {
        const clean = draft.map((r) => {
          const out = { ...r, id: String(r.id).trim(), name: String(r.name).trim(), monogram: String(r.monogram).trim(), description: String(r.description ?? '').trim() };
          if (!out.external) delete out.external;
          return out;
        });
        const out = await saveRubrics(clean, 'konten: perbarui rubrik');
        dirty = false;
        bar.setDirty(false);
        existing = new Set(clean.map((r) => r.id));
        newItems = new WeakSet();
        render();
        updateIssues();
        toast('Rubrik tersimpan di GitHub. Situs diperbarui dalam ±1–2 menit.', {
          link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null,
        });
      } catch (err) {
        toast(errorText(err), { type: 'error', timeout: 9000 });
      }
    });
  }

  render();
  updateIssues();

  return {
    title: 'Rubrik',
    subtitle: 'Rubrik muncul di beranda, arsip, dan pilihan saat membuat edisi. Id rubrik yang sudah dipakai tidak bisa diubah.',
    actions: [
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--primary',
          onclick: () => {
            const item = { id: '', name: '', monogram: '', description: '' };
            newItems.add(item);
            draft.push(item);
            render();
            mark();
            const rows = list.querySelectorAll('.adm-row--rubric');
            rows[rows.length - 1]?.querySelector('input[aria-label="Nama rubrik"]')?.focus();
          },
        },
        icon('plus', 16),
        'Rubrik baru',
      ),
    ],
    el: h(
      'div',
      { class: 'adm-stack' },
      card(null, null, list),
      issues.el,
      bar.el,
    ),
    canLeave: async () => {
      if (!dirty) return true;
      return confirmDialog({
        title: 'Tinggalkan halaman?',
        message: 'Perubahan pada rubrik belum disimpan dan akan hilang.',
        confirmLabel: 'Tinggalkan',
        danger: true,
      });
    },
    isDirty: () => dirty,
    existingIds: () => [...existing],
  };
}
