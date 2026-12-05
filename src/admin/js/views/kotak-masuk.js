// Kotak Masuk: issue GitHub dari formulir Surat Pembaca.

import { h, icon, withBusy } from '../ui.js';
import { store, repoUrl } from '../store.js';
import { loadInbox, letterFromIssue, letterForIssue } from '../inbox.js';
import { sitePath } from '../base.js';
import { formatDateMedium } from '../../../shared/text.js';
import { emptyState } from './common.js';
import { prefillLetter } from './surat.js';

const external = { target: '_blank', rel: 'noopener noreferrer' };

export function inboxView({ navigate }) {
  const rows = h('div', { class: 'adm-rows' });
  const info = h('p', { class: 'adm-hint' });
  const hideDone = h('input', { type: 'checkbox', class: 'adm-check', id: 'adm-inbox-hide' });
  hideDone.addEventListener('change', render);
  const reloadBtn = h('button', { type: 'button', class: 'adm-btn adm-btn--ghost adm-btn--sm', onclick: () => load(true) }, icon('refresh', 14), 'Muat ulang');
  let inbox = store.inbox;

  function start(issue) {
    prefillLetter(letterFromIssue(issue));
    navigate('#/surat/baru');
  }

  function row(issue) {
    const draft = letterFromIssue(issue);
    const letter = letterForIssue(issue.number);
    const meta = [`Issue #${issue.number}`, draft.name || 'Tanpa nama', draft.from, formatDateMedium(String(issue.createdAt).slice(0, 10))].filter(Boolean).join(' · ');
    return h(
      'article',
      { class: 'adm-row' },
      h(
        'div',
        { class: 'adm-row__main' },
        h(
          'p',
          { class: 'adm-row__meta' },
          letter ? h('span', { class: 'adm-badge adm-badge--ok' }, `Surat No. ${letter.number}`) : h('span', { class: 'adm-badge adm-badge--run' }, 'Baru'),
          h('span', {}, meta),
        ),
        h('h3', { class: 'adm-row__title' }, `“${draft.question}”`),
      ),
      h(
        'div',
        { class: 'adm-row__actions' },
        letter
          ? h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `#/surat/${letter.id}` }, 'Buka surat')
          : h('button', { type: 'button', class: 'adm-btn adm-btn--primary adm-btn--sm', onclick: () => start(issue) }, icon('plus', 14), 'Jadikan draf surat'),
        h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: issue.url, ...external }, 'Buka issue', icon('external', 14)),
      ),
    );
  }

  function render() {
    rows.replaceChildren();
    info.textContent = '';
    if (!inbox) {
      rows.append(emptyState('Memuat issue…'));
      return;
    }
    if (inbox.error) {
      rows.append(
        emptyState(
          `Gagal memuat issue: ${inbox.error}`,
          h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `${repoUrl()}/issues`, ...external }, 'Buka tab Issues', icon('external', 14)),
        ),
      );
      return;
    }
    const items = hideDone.checked ? inbox.items.filter((issue) => !letterForIssue(issue.number)) : inbox.items;
    if (!items.length) {
      rows.append(
        emptyState(
          inbox.items.length ? 'Semua issue sudah dibuatkan surat.' : 'Belum ada pertanyaan baru.',
          h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath('surat-pembaca/#kirim'), ...external }, 'Lihat formulir', icon('external', 14)),
        ),
      );
    } else {
      for (const issue of items) rows.append(row(issue));
    }
    const pending = inbox.items.filter((issue) => !letterForIssue(issue.number)).length;
    info.textContent = `${inbox.items.length} issue terbuka berlabel “${inbox.label}” · ${pending} belum dibuatkan surat.`;
  }

  async function load(force) {
    await withBusy(reloadBtn, 'Memuat…', async () => {
      inbox = await loadInbox({ force });
    });
    render();
  }

  render();
  if (!inbox) load(false);

  return {
    title: 'Kotak Masuk',
    subtitle: 'Pertanyaan pembaca dari formulir Surat Pembaca, sebagai issue GitHub yang belum ditutup.',
    actions: [
      reloadBtn,
      h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `${repoUrl()}/issues?q=is%3Aissue+is%3Aopen+label%3A${encodeURIComponent(inbox?.label || 'surat-pembaca')}`, ...external }, 'Semua issue', icon('external', 14)),
    ],
    el: h(
      'div',
      { class: 'adm-stack' },
      h('div', { class: 'adm-toolbar' }, hideDone, h('label', { class: 'adm-check-text', for: 'adm-inbox-hide' }, 'Sembunyikan yang sudah menjadi surat')),
      rows,
      info,
    ),
  };
}
