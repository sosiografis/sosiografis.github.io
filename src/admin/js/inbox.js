// Kotak masuk: pertanyaan pembaca yang masuk sebagai issue GitHub.
// Formulir Surat Pembaca di situs membuat issue dengan label dari content/site.json.

import { store, notify } from './store.js';

export const DEFAULT_LABEL = 'surat-pembaca';

/** Label issue yang dipakai formulir Surat Pembaca. */
export function inboxLabel() {
  return store.content?.site?.lettersPage?.githubLabel || DEFAULT_LABEL;
}

/**
 * Issue → draf surat. Isi issue dibuat oleh formulir di situs:
 *
 *   Nama: Raka
 *   Kota/kesibukan: Pekerja kantoran, Jakarta
 *
 *   Pertanyaan:
 *   Kenapa debat di media sosial …
 *
 * Bila formatnya berbeda, pertanyaan diambil dari judul issue (tanpa awalan
 * "Surat Pembaca:") atau seluruh isi issue.
 */
export function letterFromIssue(issue) {
  const body = String(issue?.body || '').replace(/\r\n?/g, '\n');
  const field = (label) => (body.match(new RegExp(`^${label}:[ \\t]*(.*)$`, 'm'))?.[1] || '').trim();
  const name = field('Nama');
  const from = field('Kota/kesibukan');
  const question = (body.match(/^Pertanyaan:[ \t]*\n([\s\S]*)$/m)?.[1] || '').trim();
  const title = String(issue?.title || '').replace(/^\s*Surat Pembaca:\s*/i, '').trim();
  return {
    name,
    from: from === '—' ? '' : from,
    question: question || title || body.trim(),
    issueNumber: issue?.number || null,
  };
}

/** Surat yang sudah dibuat dari sebuah issue (bila ada). */
export function letterForIssue(number) {
  if (!number) return null;
  return store.content?.letters?.find((letter) => Number(letter.issueNumber) === Number(number)) || null;
}

let pending = null;

/**
 * Muat issue terbuka berlabel. Hasilnya disimpan di store.inbox supaya
 * lencana navigasi dan halaman Kotak Masuk memakai data yang sama.
 * Galat tidak dilempar: pesannya disimpan di store.inbox.error.
 */
export function loadInbox({ force = false } = {}) {
  if (store.inbox && !force) return Promise.resolve(store.inbox);
  if (pending && !force) return pending;
  const label = inboxLabel();
  pending = (async () => {
    try {
      const items = await store.client.listIssues({ labels: label, state: 'open' });
      store.inbox = { label, items, error: '', loadedAt: new Date().toISOString() };
    } catch (err) {
      store.inbox = { label, items: [], error: err?.message || String(err), loadedAt: new Date().toISOString() };
    }
    notify();
    return store.inbox;
  })();
  return pending;
}
