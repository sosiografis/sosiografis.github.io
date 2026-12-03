// Pelajaran: daftar materi dan editor (materi, istilah kunci, kuis ringan).

import { h, icon, toast, confirmDialog, debounce, clone, withBusy } from '../ui.js';
import { renderField, renderFields, renderList } from '../form.js';
import { createPreview } from '../preview.js';
import { store, saveLesson, deleteLesson } from '../store.js';
import { BASE, sitePath } from '../base.js';
import {
  LESSON_CATEGORIES,
  categoryId,
  categoryInfo,
  emptyLesson,
  normalizeLesson,
  cleanLesson,
  validateLesson,
  suggestLessonOrder,
  lessonReadingTime,
  lessonPosition,
  relatedLessons,
} from '../../../shared/model.js';
import { slugify, todayISO, formatDateShort, pad } from '../../../shared/text.js';
import { lessonArticle } from '../../../shared/lessons.js';
import { card, badge, issuesBox, saveBar, backLink, emptyState, errorText } from './common.js';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draf — belum tampil' },
  { value: 'published', label: 'Terbit — tampil di rubrik Pelajaran' },
];

const BODY_HINT = 'Pisahkan paragraf dengan baris kosong. **tebal** dan *miring* didukung.';

/** Semua kategori yang dikenal: bawaan kurikulum + yang sudah dipakai materi. */
function categoryChoices(lessons = []) {
  const map = new Map(LESSON_CATEGORIES.map((c) => [c.id, { value: c.name, label: c.description }]));
  for (const lesson of lessons) {
    const info = categoryInfo(lesson.category);
    if (!map.has(info.id)) map.set(info.id, { value: info.name, label: '' });
  }
  return [...map.values()];
}

function searchText(lesson) {
  return [lesson.title, lesson.summary, lesson.slug, lesson.category, lesson.level, ...(lesson.tags || [])]
    .join(' ')
    .toLowerCase();
}

/* ---------- Daftar ---------- */

export function lessonListView() {
  const { lessons } = store.content;
  const state = { q: '', category: 'all', status: 'all' };
  const categories = categoryChoices(lessons);

  const search = h('input', {
    class: 'adm-input',
    type: 'search',
    placeholder: 'Cari judul, ringkasan, atau tagar…',
    'aria-label': 'Cari materi',
  });
  const categorySel = h(
    'select',
    { class: 'adm-input', 'aria-label': 'Filter kategori' },
    h('option', { value: 'all' }, 'Semua kategori'),
    categories.map((c) => h('option', { value: categoryId(c.value) }, c.value)),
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
    const rows = lessons.filter((lesson) => {
      if (state.category !== 'all' && categoryId(lesson.category) !== state.category) return false;
      if (state.status !== 'all' && lesson.status !== state.status) return false;
      if (state.q && !searchText(lesson).includes(state.q)) return false;
      return true;
    });
    count.textContent = `${rows.length} dari ${lessons.length} materi`;
    list.replaceChildren();
    if (!rows.length) {
      list.append(
        emptyState(
          lessons.length ? 'Tidak ada materi yang cocok dengan filter ini.' : 'Belum ada materi pelajaran.',
          lessons.length ? null : h('a', { class: 'adm-btn adm-btn--primary adm-btn--sm', href: '#/pelajaran/baru' }, 'Tambah materi pertama'),
        ),
      );
      return;
    }
    for (const lesson of rows) {
      const info = categoryInfo(lesson.category);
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
              badge(lesson.status),
              h('span', {}, `${info.name} · Materi ${pad(lesson.order)}${lesson.level ? ` · ${lesson.level}` : ''} · ${formatDateShort(lesson.date)}`),
            ),
            h('h3', { class: 'adm-row__title' }, h('a', { href: `#/pelajaran/${lesson.slug}` }, lesson.title)),
            h('p', { class: 'adm-row__summary' }, lesson.summary),
            h('p', { class: 'adm-row__sub' }, `${lesson.sections.length} bagian · kuis ${lesson.quiz.length} soal · ${lessonReadingTime(lesson)} menit baca`),
          ),
          h(
            'div',
            { class: 'adm-row__actions' },
            h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: `#/pelajaran/${lesson.slug}` }, 'Edit'),
            lesson.status === 'published'
              ? h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`pelajaran/${lesson.slug}/`), target: '_blank', rel: 'noopener' }, 'Lihat', icon('external', 14))
              : null,
          ),
        ),
      );
    }
  };

  search.addEventListener('input', () => {
    state.q = search.value.trim().toLowerCase();
    render();
  });
  categorySel.addEventListener('change', () => {
    state.category = categorySel.value;
    render();
  });
  statusSel.addEventListener('change', () => {
    state.status = statusSel.value;
    render();
  });
  render();

  return {
    title: 'Pelajaran',
    subtitle: 'Semua materi di content/lessons.json. Urutan tampil mengikuti kategori, lalu nomor urut dalam kategori.',
    actions: [h('a', { class: 'adm-btn adm-btn--primary', href: '#/pelajaran/baru' }, icon('plus', 16), 'Materi baru')],
    el: h('div', { class: 'adm-stack' }, h('div', { class: 'adm-toolbar adm-toolbar--filters' }, search, categorySel, statusSel, count), list),
  };
}

/* ---------- Editor kuis ---------- */

/**
 * Editor kuis: setiap soal punya pilihan jawaban, dan satu di antaranya
 * ditandai sebagai jawaban benar. Bentuknya mengikuti cleanLesson():
 * { question, options: string[], answer: index, explanation }.
 */
function quizEditor(quiz, ctx) {
  let uid = 0;
  const wrap = h('div', { class: 'adm-list' });
  const changed = () => ctx.onChange && ctx.onChange({ key: 'quiz' });

  const render = () => {
    wrap.replaceChildren();
    quiz.forEach((q, i) => {
      const title = h('span', { class: 'adm-list__title' });
      const setTitle = () => {
        const text = String(q.question || '').trim();
        title.textContent = `Soal ${i + 1}${text ? ` — ${text.slice(0, 70)}${text.length > 70 ? '…' : ''}` : ''}`;
      };
      setTitle();
      const tools = h(
        'div',
        { class: 'adm-list__tools' },
        h(
          'button',
          {
            type: 'button',
            class: 'adm-icon-btn',
            title: 'Naikkan',
            'aria-label': `Naikkan soal ${i + 1}`,
            disabled: i === 0,
            onclick: () => {
              [quiz[i - 1], quiz[i]] = [quiz[i], quiz[i - 1]];
              render();
              changed();
            },
          },
          icon('arrow-up', 16),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'adm-icon-btn',
            title: 'Turunkan',
            'aria-label': `Turunkan soal ${i + 1}`,
            disabled: i === quiz.length - 1,
            onclick: () => {
              [quiz[i + 1], quiz[i]] = [quiz[i], quiz[i + 1]];
              render();
              changed();
            },
          },
          icon('arrow-down', 16),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'adm-icon-btn adm-icon-btn--danger',
            title: 'Hapus',
            'aria-label': `Hapus soal ${i + 1}`,
            onclick: () => {
              quiz.splice(i, 1);
              render();
              changed();
            },
          },
          icon('trash', 16),
        ),
      );

      const body = h('div', { class: 'adm-list__body' });
      body.append(renderField({ key: 'question', label: 'Pertanyaan', type: 'textarea', rows: 2, wide: true }, q, 'question', ctx));
      body.append(h('p', { class: 'adm-label' }, 'Pilihan jawaban', h('span', { class: 'adm-req', 'aria-hidden': 'true' }, ' *')));
      const group = `quiz-answer-${++uid}`;
      const options = h('div', { class: 'adm-quiz-options' });
      q.options.forEach((value, k) => {
        const mark = h('input', { type: 'radio', name: group, 'aria-label': `Tandai pilihan ${k + 1} sebagai jawaban benar` });
        mark.checked = q.answer === k;
        const row = h(
          'div',
          { class: `adm-quiz-opt${q.answer === k ? ' is-answer' : ''}` },
          h('label', { class: 'adm-quiz-opt__mark' }, mark, 'Benar'),
          h('input', { class: 'adm-input', type: 'text', value, placeholder: `Pilihan ${k + 1}`, 'aria-label': `Pilihan ${k + 1}`, oninput: (event) => { q.options[k] = event.target.value; changed(); } }),
          h(
            'button',
            {
              type: 'button',
              class: 'adm-icon-btn adm-icon-btn--danger',
              title: 'Hapus pilihan',
              'aria-label': `Hapus pilihan ${k + 1}`,
              disabled: q.options.length <= 2,
              onclick: () => {
                q.options.splice(k, 1);
                if (q.answer === k) q.answer = -1;
                else if (k < q.answer) q.answer -= 1;
                render();
                changed();
              },
            },
            icon('trash', 16),
          ),
        );
        mark.addEventListener('change', () => {
          q.answer = k;
          for (const other of options.children) other.classList.remove('is-answer');
          row.classList.add('is-answer');
          changed();
        });
        options.append(row);
      });
      body.append(options);
      body.append(
        h(
          'button',
          {
            type: 'button',
            class: 'adm-btn adm-btn--ghost adm-btn--sm',
            onclick: () => {
              q.options.push('');
              render();
              changed();
            },
          },
          icon('plus', 16),
          'Tambah pilihan',
        ),
      );
      body.append(renderField({ key: 'explanation', label: 'Penjelasan', type: 'textarea', rows: 2, wide: true, hint: 'Muncul setelah kuis diperiksa, terlepas dari jawaban yang dipilih.' }, q, 'explanation', ctx));
      body.addEventListener('input', setTitle);

      wrap.append(h('div', { class: 'adm-list__item' }, h('div', { class: 'adm-list__head' }, title, tools), body));
    });
    wrap.append(
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--ghost adm-btn--sm adm-list__add',
          onclick: () => {
            quiz.push({ question: '', options: ['', ''], answer: -1, explanation: '' });
            render();
            changed();
            wrap.lastElementChild?.previousElementSibling?.querySelector('textarea')?.focus();
          },
        },
        icon('plus', 16),
        'Tambah soal',
      ),
    );
  };
  render();
  return wrap;
}

/* ---------- Editor ---------- */

export function lessonEditorView({ slug, navigate }) {
  const { lessons, rubrics } = store.content;
  let original = slug ? lessons.find((l) => l.slug === slug) : null;
  if (slug && !original) {
    return {
      title: 'Materi tidak ditemukan',
      el: h('div', { class: 'adm-stack' }, backLink('#/pelajaran', 'Kembali ke daftar materi'), emptyState('Materi ini tidak ada di repositori. Mungkin sudah dihapus atau slug-nya berubah.')),
    };
  }
  let isNew = !original;
  const startCategory = LESSON_CATEGORIES[0].name;
  const draft = normalizeLesson(
    clone(
      original ||
        emptyLesson({
          status: 'draft',
          category: startCategory,
          order: suggestLessonOrder(startCategory, lessons),
          date: todayISO(),
        }),
    ),
  );

  let dirty = false;
  let slugTouched = !isNew;
  let orderTouched = !isNew;
  let slugInput = null;
  let orderInput = null;

  const issues = issuesBox();
  const preview = createPreview('Pratinjau materi');
  const bar = saveBar({ saveLabel: 'Simpan materi', onSave: save, onCancel: () => navigate('#/pelajaran') });

  const ctx = {
    onChange(def) {
      dirty = true;
      bar.setDirty(true);
      const key = def?.key;
      if (key === 'slug') slugTouched = true;
      if (key === 'order') orderTouched = true;
      if (key === 'title' && !slugTouched && slugInput) {
        draft.slug = slugify(draft.title);
        slugInput.value = draft.slug;
      }
      if (key === 'category' && !orderTouched && orderInput) {
        draft.order = suggestLessonOrder(draft.category, lessons);
        orderInput.value = draft.order;
      }
      refresh();
    },
  };

  const others = () => lessons.filter((l) => l.slug !== original?.slug);

  function check() {
    return validateLesson(draft, { lessons: others() });
  }

  function updateIssues() {
    const res = check();
    issues.update(res);
    bar.saveBtn.disabled = res.errors.length > 0;
    return res;
  }

  /** Posisi materi di kategorinya, termasuk draf (untuk pratinjau). */
  function position() {
    const id = categoryId(draft.category);
    const same = lessons.filter((l) => categoryId(l.category) === id);
    const i = same.findIndex((l) => l.slug === draft.slug);
    return i >= 0 ? i + 1 : same.filter((l) => Number(l.order) <= Number(draft.order)).length + 1;
  }

  function previewHtml() {
    const lesson = cleanLesson(draft);
    const related = relatedLessons(lesson, lessons, 3).map((item) => ({ ...item, position: lessonPosition(item, lessons) || 1 }));
    return lessonArticle(lesson, { base: BASE, rubrics }, { position: position(), related });
  }

  const refresh = debounce(() => {
    updateIssues();
    preview.update(previewHtml());
  }, 180);

  async function save() {
    const res = updateIssues();
    if (res.errors.length) {
      issues.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Masih ada isian yang harus diperbaiki.', { type: 'error' });
      return;
    }
    await withBusy(bar.saveBtn, 'Menyimpan…', async () => {
      try {
        const out = await saveLesson(res.lesson, { originalSlug: original?.slug || '', isNew });
        dirty = false;
        bar.setDirty(false);
        toast('Materi tersimpan di GitHub. Situs diperbarui dalam ±1–2 menit.', {
          link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null,
        });
        if (isNew || res.lesson.slug !== original?.slug) {
          navigate(`#/pelajaran/${res.lesson.slug}`);
          return;
        }
        original = normalizeLesson(res.lesson);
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
      message: 'Materi akan dihapus dari repositori dan halaman publiknya akan hilang. Progres membaca di perangkat pembaca tidak ikut terhapus.',
      confirmLabel: 'Hapus materi',
      danger: true,
    });
    if (!ok) return;
    try {
      const out = await deleteLesson(original.slug);
      dirty = false;
      toast('Materi dihapus.', { link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null });
      navigate('#/pelajaran');
    } catch (err) {
      toast(errorText(err), { type: 'error', timeout: 9000 });
    }
  }

  const identity = h(
    'div',
    { class: 'adm-grid' },
    renderFields(
      [
        { key: 'title', label: 'Judul materi', type: 'text', required: true, wide: true },
        { key: 'slug', label: 'Slug (alamat halaman)', type: 'text', hint: 'Hanya huruf kecil, angka, dan tanda hubung.', wide: true },
        {
          key: 'category',
          label: 'Kategori',
          type: 'datalist',
          required: true,
          options: categoryChoices(lessons),
          hint: 'Pilih dari daftar atau ketik kategori baru. Kategori tampil sebagai tag di rubrik Pelajaran.',
        },
        { key: 'order', label: 'Urutan dalam kategori', type: 'number', min: 1, step: 1, hint: 'Materi diurutkan dari angka terkecil.' },
        { key: 'level', label: 'Jenjang', type: 'text', hint: 'Mis. “Kelas X”, “Kelas XI”, atau “Lintas kelas”.' },
        { key: 'date', label: 'Tanggal', type: 'date' },
        { key: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS },
      ],
      draft,
      ctx,
    ),
  );
  slugInput = identity.querySelector('[data-key="slug"] input');
  orderInput = identity.querySelector('[data-key="order"] input');

  const topActions = [backLink('#/pelajaran', 'Semua materi')];
  if (original && original.status === 'published') {
    topActions.push(h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`pelajaran/${original.slug}/`), target: '_blank', rel: 'noopener' }, 'Lihat halaman', icon('external', 14)));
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
      card('Identitas', 'Judul, alamat halaman, kategori, dan urutan.', identity),
      card(
        'Ringkasan',
        null,
        h('div', { class: 'adm-grid' }, renderFields([{ key: 'summary', label: 'Ringkasan', type: 'textarea', rows: 3, required: true, wide: true, hint: 'Satu atau dua kalimat. Tampil di daftar materi dan sebagai pengantar halaman.' }], draft, ctx)),
      ),
      card(
        'Tujuan belajar',
        'Apa yang bisa dilakukan pembaca setelah selesai membaca.',
        renderList({ key: 'objectives', itemLabel: 'Tujuan', itemType: 'textarea', rows: 2, addLabel: 'Tambah tujuan', wide: true }, draft, 'objectives', ctx),
      ),
      card(
        'Isi materi',
        'Susun dari pengantar ke konsep yang lebih sulit. Setiap bagian menjadi satu judul di daftar isi.',
        renderList(
          {
            key: 'sections',
            itemLabel: 'Bagian',
            itemTitle: 'heading',
            addLabel: 'Tambah bagian',
            wide: true,
            fields: [
              { key: 'heading', label: 'Judul bagian', type: 'text', wide: true },
              { key: 'body', label: 'Isi bagian', type: 'textarea', rows: 8, wide: true, hint: BODY_HINT },
            ],
          },
          draft,
          'sections',
          ctx,
        ),
      ),
      card(
        'Istilah kunci',
        'Istilah penting beserta definisi singkatnya.',
        renderList(
          {
            key: 'keyTerms',
            itemLabel: 'Istilah',
            itemTitle: 'term',
            layout: 'row',
            addLabel: 'Tambah istilah',
            wide: true,
            fields: [
              { key: 'term', label: 'Istilah', type: 'text' },
              { key: 'definition', label: 'Definisi', type: 'textarea', rows: 2 },
            ],
          },
          draft,
          'keyTerms',
          ctx,
        ),
      ),
      card('Kuis ringan', 'Kuis muncul di akhir bacaan. Setiap soal wajib punya minimal dua pilihan dan satu jawaban benar.', quizEditor(draft.quiz, ctx)),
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
      card('Tagar', null, h('div', { class: 'adm-grid' }, renderField({ key: 'tags', label: 'Tagar', type: 'tags', hint: 'Pisahkan dengan koma, tanpa tanda #.', wide: true }, draft, 'tags', ctx))),
      issues.el,
      bar.el,
    ),
    h('aside', { class: 'adm-editor__preview' }, preview.el),
  );

  updateIssues();
  preview.update(previewHtml());

  return {
    title: isNew ? 'Materi baru' : 'Edit materi',
    subtitle: original ? `${categoryInfo(original.category).name} · Materi ${pad(original.order)}${original.level ? ` · ${original.level}` : ''}` : 'Isi formulir, lalu simpan untuk menerbitkan.',
    actions: topActions,
    el,
    canLeave: async () => {
      if (!dirty) return true;
      return confirmDialog({
        title: 'Tinggalkan halaman?',
        message: 'Perubahan pada materi ini belum disimpan dan akan hilang.',
        confirmLabel: 'Tinggalkan',
        danger: true,
      });
    },
    isDirty: () => dirty,
    onDestroy: () => preview.destroy(),
  };
}
