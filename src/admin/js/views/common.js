// Potongan UI bersama untuk seluruh halaman dashboard.

import { h, icon } from '../ui.js';

export function card(title, lead, ...children) {
  return h(
    'section',
    { class: 'adm-card' },
    title ? h('h2', { class: 'adm-card__title' }, title) : null,
    lead ? h('p', { class: 'adm-card__lead' }, lead) : null,
    ...children,
  );
}

export function badge(status) {
  const published = status === 'published';
  return h('span', { class: `adm-badge ${published ? 'adm-badge--ok' : 'adm-badge--draft'}` }, published ? 'Terbit' : 'Draf');
}

export function emptyState(text, action) {
  return h('div', { class: 'adm-empty' }, h('p', {}, text), action || null);
}

export function errorText(err) {
  return err?.message || String(err);
}

/** Panel daftar galat dan peringatan. */
export function issuesBox() {
  const el = h('div', { class: 'adm-issues', hidden: true });
  return {
    el,
    update({ errors = [], warnings = [] }) {
      el.replaceChildren();
      if (!errors.length && !warnings.length) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      if (errors.length) {
        el.append(
          h(
            'div',
            { class: 'adm-issues__group adm-issues__group--error' },
            h('p', { class: 'adm-issues__title' }, icon('alert', 16), `${errors.length} hal perlu diperbaiki`),
            h('ul', {}, errors.map((m) => h('li', {}, m))),
          ),
        );
      }
      if (warnings.length) {
        el.append(
          h(
            'div',
            { class: 'adm-issues__group adm-issues__group--warn' },
            h('p', { class: 'adm-issues__title' }, icon('alert', 16), `${warnings.length} saran`),
            h('ul', {}, warnings.map((m) => h('li', {}, m))),
          ),
        );
      }
    },
  };
}

/** Bilah simpan yang menempel di bawah formulir. */
export function saveBar({ saveLabel = 'Simpan', onSave, onCancel, cancelLabel = 'Batalkan' }) {
  const status = h('span', { class: 'adm-savebar__status' }, 'Belum ada perubahan');
  const saveBtn = h('button', { type: 'button', class: 'adm-btn adm-btn--primary', onclick: () => onSave && onSave() }, icon('save', 16), saveLabel);
  const cancelBtn = h('button', { type: 'button', class: 'adm-btn adm-btn--ghost', onclick: () => onCancel && onCancel() }, cancelLabel);
  const el = h('div', { class: 'adm-savebar' }, status, h('div', { class: 'adm-savebar__actions' }, cancelBtn, saveBtn));
  return {
    el,
    saveBtn,
    cancelBtn,
    setDirty(dirty) {
      el.classList.toggle('is-dirty', dirty);
      status.textContent = dirty ? 'Ada perubahan yang belum disimpan' : 'Semua perubahan tersimpan';
    },
    setBusy(busy) {
      el.classList.toggle('is-busy', busy);
    },
  };
}

export function backLink(href, label) {
  return h('a', { class: 'adm-back', href }, icon('arrow-left', 16), label);
}
