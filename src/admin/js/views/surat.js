// Surat Pembaca: daftar dan editor.

import { h, icon, toast, confirmDialog, clone, withBusy } from '../ui.js';
import { renderFields } from '../form.js';
import { createPreview } from '../preview.js';
import { store, saveLetter, deleteLetter, repoUrl } from '../store.js';
import { BASE, sitePath } from '../base.js';
import { emptyLetter, validateLetter } from '../../../shared/model.js';
import { slugify, todayISO, formatDateLong, padNumber } from '../../../shared/text.js';
import { letterArticle } from '../../../shared/cards.js';
import { card, badge, issuesBox, saveBar, backLink, emptyState, errorText } from './common.js';
import { loadInbox, letterForIssue } from '../inbox.js';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draf — belum tampil' },
  { value: 'published', label: 'Terbit — tampil di halaman Surat Pembaca' },
];

let pendingPrefill = null;

/** Isi awal untuk surat baru (mis. dari Kotak Masuk). Hanya dipakai sekali. */
export function prefillLetter(data) {
  pendingPrefill = data || null;
}

function takePrefill() {
  const data = pendingPrefill;
  pendingPrefill = null;
  return data;
}

/** Tautan ke issue asal surat (bila ada). */
function issueLink(number, className = 'adm-btn adm-btn--ghost adm-btn--sm') {
  return h('a', { class: className, href: `${repoUrl()}/issues/${number}`, target: '_blank', rel: 'noopener noreferrer' }, `Issue #${number}`, icon('external', 14));
}

/** Kartu kecil di daftar surat: jumlah pertanyaan baru di Kotak Masuk. */
function inboxCard() {
  const text = h('p', { class: 'adm-muted' });
  const update = () => {
    const pending = store.inbox ? store.inbox.items.filter((issue) => !letterForIssue(issue.number)).length : null;
    text.textContent = pending == null ? 'Memuat pertanyaan baru…' : pending ? `${pending} pertanyaan baru dari formulir situs menunggu dijawab.` : 'Belum ada pertanyaan baru dari formulir situs.';
  };
  update();
  if (!store.inbox) loadInbox().then(update);
  return h('div', { class: 'adm-card' }, text, h('div', { class: 'adm-toolbar' }, h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: '#/kotak-masuk' }, icon('inbox', 14), 'Buka Kotak Masuk')));
}

export function letterListView() {
  const { letters } = store.content;
  const list = h('div', { class: 'adm-rows' });
  if (!letters.length) {
    list.append(emptyState('Belum ada surat pembaca.', h('a', { class: 'adm-btn adm-btn--primary adm-btn--sm', href: '#/surat/baru' }, 'Tambah surat pertama')));
  }
  for (const letter of letters) {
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
            badge(letter.status),
            h('span', {}, `No. ${letter.number} · ${letter.name}${letter.from ? `, ${letter.from}` : ''}`),
            letter.issueNumber ? issueLink(letter.issueNumber, 'adm-meta-link') : null,
          ),
          h('h3', { class: 'adm-row__title' }, h('a', { href: `#/surat/${letter.id}` }, `“${letter.question}”`)),
          h('p', { class: 'adm-row__sub' }, letter.status === 'published' ? `Terbit ${formatDateLong(letter.publishedAt)}` : 'Menunggu jawaban redaksi'),
        ),
        h(
          'div',
          { class: 'adm-row__actions' },
          h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `#/surat/${letter.id}` }, 'Edit'),
          letter.status === 'published'
            ? h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`surat-pembaca/#surat-${letter.number}`), target: '_blank', rel: 'noopener' }, 'Lihat', icon('external', 14))
            : null,
        ),
      ),
    );
  }
  return {
    title: 'Surat Pembaca',
    subtitle: 'Semua surat di content/letters.json.',
    actions: [h('a', { class: 'adm-btn adm-btn--primary', href: '#/surat/baru' }, icon('plus', 16), 'Surat baru')],
    el: h('div', { class: 'adm-stack' }, inboxCard(), list),
  };
}

export function letterEditorView({ id, navigate }) {
  const { letters, site, rubrics } = store.content;
  let original = id ? letters.find((l) => l.id === id) : null;
  if (id && !original) {
    return {
      title: 'Surat tidak ditemukan',
      el: h('div', { class: 'adm-stack' }, backLink('#/surat', 'Kembali ke daftar surat'), emptyState('Surat ini tidak ada di repositori. Mungkin sudah dihapus.')),
    };
  }
  let isNew = !original;
  const prefill = isNew ? takePrefill() : null;
  const nextNumber = padNumber(letters.reduce((m, l) => Math.max(m, parseInt(l.number, 10) || 0), 0) + 1, 2);
  const draft = clone(original || emptyLetter({ number: nextNumber, status: 'draft', ...(prefill || {}) }));
  if (isNew) draft.id = '';

  let dirty = false;
  let publishedAtInput = null;
  const issues = issuesBox();
  const preview = createPreview('Pratinjau surat');
  const bar = saveBar({ saveLabel: 'Simpan surat', onSave: save, onCancel: () => navigate('#/surat') });

  const ctx = {
    onChange(def) {
      dirty = true;
      bar.setDirty(true);
      if (def?.key === 'status' && draft.status === 'published' && !draft.publishedAt && publishedAtInput) {
        draft.publishedAt = todayISO();
        publishedAtInput.value = draft.publishedAt;
      }
      refresh();
    },
  };

  function withId(letter) {
    if (!letter.id) {
      const base = `${slugify(letter.name || 'surat')}-${letter.number}`;
      let candidate = base;
      let n = 2;
      const taken = new Set(letters.map((l) => l.id));
      while (taken.has(candidate)) {
        candidate = `${base}-${n}`;
        n += 1;
      }
      letter.id = candidate;
    }
    return letter;
  }

  // Validasi berjalan tanpa mengubah draf; id baru dibuat saat menyimpan.
  function check() {
    return validateLetter({ ...draft, id: draft.id || 'surat-baru' }, { letters: letters.filter((l) => l.id !== original?.id) });
  }

  function updateIssues() {
    const res = check();
    issues.update(res);
    bar.saveBtn.disabled = res.errors.length > 0;
    const issue = Number(draft.issueNumber);
    issueRef.hidden = !issue;
    if (issue) issueRef.replaceChildren(issueLink(issue));
    return res;
  }

  const refresh = debounceLocal(() => {
    updateIssues();
    preview.update(letterArticle(check().letter, { site, rubrics, base: BASE }));
  }, 180);

  async function save() {
    const res = validateLetter(withId(draft), { letters: letters.filter((l) => l.id !== original?.id) });
    issues.update(res);
    if (res.errors.length) {
      issues.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Masih ada isian yang harus diperbaiki.', { type: 'error' });
      return;
    }
    await withBusy(bar.saveBtn, 'Menyimpan…', async () => {
      try {
        const out = await saveLetter(res.letter, { originalId: original?.id || '', isNew });
        dirty = false;
        bar.setDirty(false);
        toast('Surat tersimpan di GitHub. Situs diperbarui dalam ±1–2 menit.', {
          link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null,
        });
        if (isNew || res.letter.id !== original?.id) {
          navigate(`#/surat/${res.letter.id}`);
          return;
        }
        original = res.letter;
        isNew = false;
        updateIssues();
      } catch (err) {
        toast(errorText(err), { type: 'error', timeout: 9000 });
      }
    });
  }

  async function remove() {
    if (!original) return;
    const ok = await confirmDialog({
      title: `Hapus surat No. ${original.number}?`,
      message: 'Surat akan dihapus dari repositori dan halaman Surat Pembaca. Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: 'Hapus surat',
      danger: true,
    });
    if (!ok) return;
    try {
      const out = await deleteLetter(original.id);
      dirty = false;
      toast('Surat dihapus.', { link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null });
      navigate('#/surat');
    } catch (err) {
      toast(errorText(err), { type: 'error', timeout: 9000 });
    }
  }

  const identity = h(
    'div',
    { class: 'adm-grid' },
    renderFields(
      [
        { key: 'number', label: 'Nomor surat', type: 'text', required: true, hint: 'Dua digit, mis. 04.' },
        { key: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS },
        { key: 'name', label: 'Nama pengirim', type: 'text', required: true },
        { key: 'from', label: 'Kota atau kesibukan', type: 'text', hint: 'Mis. “Mahasiswa, Yogyakarta”.' },
        { key: 'publishedAt', label: 'Tanggal terbit', type: 'date', hint: 'Wajib bila status Terbit.' },
        { key: 'issueNumber', label: 'Nomor issue GitHub', type: 'number', hint: 'Opsional. Issue asal surat ini.' },
      ],
      draft,
      ctx,
    ),
  );
  publishedAtInput = identity.querySelector('[data-key="publishedAt"] input');

  const issueRef = h('span', { hidden: true });
  const topActions = [backLink('#/surat', 'Semua surat'), issueRef];
  if (original && original.status === 'published') {
    topActions.push(h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`surat-pembaca/#surat-${original.number}`), target: '_blank', rel: 'noopener' }, 'Lihat halaman', icon('external', 14)));
  }
  if (original) topActions.push(h('button', { type: 'button', class: 'adm-btn adm-btn--ghost adm-btn--sm adm-btn--danger-text', onclick: remove }, icon('trash', 15), 'Hapus'));

  const el = h(
    'div',
    { class: 'adm-editor' },
    h(
      'div',
      { class: 'adm-editor__form adm-stack' },
      card('Pengirim', 'Identitas dan status surat.', identity),
      card(
        'Pertanyaan',
        null,
        h('div', { class: 'adm-grid' }, renderFields([{ key: 'question', label: 'Pertanyaan', type: 'textarea', rows: 4, required: true, wide: true }], draft, ctx)),
      ),
      card(
        'Jawaban redaksi',
        'Jawaban wajib diisi sebelum surat diterbitkan. Paragraf dipisahkan dengan baris kosong; **tebal** dan *miring* didukung.',
        h(
          'div',
          { class: 'adm-grid' },
          renderFields(
            [
              { key: 'answer', label: 'Jawaban', type: 'textarea', rows: 8, wide: true },
              { key: 'reference', label: 'Rujukan', type: 'text', hint: 'Nama tokoh, tahun, judul karya.', wide: true },
            ],
            draft,
            ctx,
          ),
        ),
      ),
      issues.el,
      bar.el,
    ),
    h('aside', { class: 'adm-editor__preview' }, preview.el),
  );

  updateIssues();
  preview.update(letterArticle(check().letter, { site, rubrics, base: BASE }));

  return {
    title: isNew ? 'Surat baru' : `Surat No. ${original.number}`,
    subtitle: isNew
      ? prefill?.issueNumber
        ? `Draf dari issue #${prefill.issueNumber}. Tulis jawaban, lalu simpan.`
        : 'Isi formulir, lalu simpan.'
      : `Dari ${original.name}${original.from ? `, ${original.from}` : ''}`,
    actions: topActions,
    el,
    canLeave: async () => {
      if (!dirty) return true;
      return confirmDialog({
        title: 'Tinggalkan halaman?',
        message: 'Perubahan pada surat ini belum disimpan dan akan hilang.',
        confirmLabel: 'Tinggalkan',
        danger: true,
      });
    },
    isDirty: () => dirty,
    onDestroy: () => preview.destroy(),
  };
}

function debounceLocal(fn, ms) {
  let timer = 0;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), ms);
  };
}
