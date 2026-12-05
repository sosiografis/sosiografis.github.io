// Ringkasan: jumlah konten, edisi terbaru, dan status deploy.

import { h, icon, formatDateTime } from '../ui.js';
import { store, loadMedia, repoUrl, actionsUrl, pagesSettingsUrl } from '../store.js';
import { BASE, sitePath } from '../base.js';
import { getRubric, slideCount, readingTime, categoryInfo } from '../../../shared/model.js';
import { formatDateShort, pad } from '../../../shared/text.js';
import { card, badge, emptyState } from './common.js';

function stat(label, value, sub) {
  const valueEl = h('p', { class: 'adm-stat__value' }, String(value));
  return {
    el: h('div', { class: 'adm-stat' }, h('p', { class: 'adm-stat__label' }, label), valueEl, sub ? h('p', { class: 'adm-stat__sub' }, sub) : null),
    set: (text) => {
      valueEl.textContent = text;
    },
  };
}

function runBadge(run) {
  if (!run) return h('span', { class: 'adm-badge adm-badge--draft' }, 'Belum ada deploy');
  if (run.status !== 'completed') return h('span', { class: 'adm-badge adm-badge--run' }, 'Sedang berjalan');
  return run.conclusion === 'success'
    ? h('span', { class: 'adm-badge adm-badge--ok' }, 'Berhasil')
    : h('span', { class: 'adm-badge adm-badge--fail' }, run.conclusion === 'cancelled' ? 'Dibatalkan' : 'Gagal');
}

export function overviewView() {
  const { editions, letters, lessons, rubrics, site } = store.content;
  const published = editions.filter((e) => e.status === 'published');
  const drafts = editions.filter((e) => e.status !== 'published');
  const lettersPublished = letters.filter((l) => l.status === 'published');
  const lettersDraft = letters.filter((l) => l.status !== 'published');
  const lessonsPublished = lessons.filter((l) => l.status === 'published');
  const lessonsDraft = lessons.filter((l) => l.status !== 'published');
  const latest = published[0];

  const media = stat('Gambar', '…', 'di assets/img');
  loadMedia()
    .then((list) => media.set(String(list.length)))
    .catch(() => media.set('—'));

  const commitEl = h('span', { class: 'adm-muted' }, 'Memuat…');
  const runEl = h('span', { class: 'adm-muted' }, 'Memuat…');
  store.client
    .lastCommit()
    .then((c) => {
      if (!c) {
        commitEl.replaceChildren('Belum ada commit.');
        return;
      }
      commitEl.replaceChildren(
        h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, c.message),
        h('span', {}, ` · ${formatDateTime(c.date)}`),
      );
    })
    .catch(() => commitEl.replaceChildren('Tidak bisa dimuat.'));
  store.client.lastRun().then((run) => {
    if (!run) {
      runEl.replaceChildren('Status deploy tidak tersedia (belum ada deploy, atau token tanpa izin Actions).');
      return;
    }
    runEl.replaceChildren(
      runBadge(run),
      h('span', {}, ' '),
      h('a', { href: run.url, target: '_blank', rel: 'noopener noreferrer' }, run.name || 'Deploy'),
      h('span', {}, ` · ${formatDateTime(run.createdAt)}`),
    );
  });

  const statusRows = h(
    'dl',
    { class: 'adm-dl' },
    h('dt', {}, 'Repositori'),
    h('dd', {}, h('a', { href: repoUrl(), target: '_blank', rel: 'noopener noreferrer' }, store.config.repo, icon('external', 14))),
    h('dt', {}, 'Branch'),
    h('dd', {}, h('code', {}, store.config.branch)),
    h('dt', {}, 'Commit terakhir'),
    h('dd', {}, commitEl),
    h('dt', {}, 'Deploy terakhir'),
    h('dd', {}, runEl),
    h('dt', {}, 'Halaman publik'),
    h('dd', {}, h('a', { href: site.url || BASE, target: '_blank', rel: 'noopener noreferrer' }, site.url || BASE, icon('external', 14))),
  );

  const quick = h(
    'div',
    { class: 'adm-quick' },
    h('a', { class: 'adm-btn adm-btn--primary', href: '#/edisi/baru' }, icon('plus', 16), 'Edisi baru'),
    h('a', { class: 'adm-btn adm-btn--ghost', href: '#/pelajaran/baru' }, icon('book', 16), 'Materi baru'),
    h('a', { class: 'adm-btn adm-btn--ghost', href: '#/surat/baru' }, icon('mail', 16), 'Surat baru'),
    h('a', { class: 'adm-btn adm-btn--ghost', href: '#/media' }, icon('upload', 16), 'Unggah gambar'),
    h('a', { class: 'adm-btn adm-btn--ghost', href: '#/situs' }, icon('settings', 16), 'Pengaturan situs'),
  );

  const pending = [
    ...drafts.map((ed) => ({ kind: 'Edisi', title: ed.title || '(tanpa judul)', href: `#/edisi/${ed.slug}`, meta: `${getRubric(rubrics, ed.rubric).name} · ${formatDateShort(ed.date)}` })),
    ...lessonsDraft.map((l) => ({ kind: 'Materi', title: l.title || '(tanpa judul)', href: `#/pelajaran/${l.slug}`, meta: `${categoryInfo(l.category).name} · Materi ${pad(l.order)}` })),
    ...lettersDraft.map((l) => ({ kind: 'Surat', title: l.question || '(tanpa pertanyaan)', href: `#/surat/${l.id}`, meta: `No. ${l.number} · ${l.name || 'tanpa nama'}` })),
  ];

  const latestCard = latest
    ? card(
        'Edisi terbaru',
        `${getRubric(rubrics, latest.rubric).name} · Edisi ${latest.edition} · No. ${latest.number} · ${formatDateShort(latest.date)}`,
        h('h3', { class: 'adm-latest__title' }, latest.title),
        h('p', { class: 'adm-latest__summary' }, latest.summary),
        h('p', { class: 'adm-muted' }, `${slideCount(latest)} slide · ${readingTime(latest)} menit baca`),
        h(
          'div',
          { class: 'adm-toolbar' },
          h('a', { class: 'adm-btn adm-btn--primary adm-btn--sm', href: `#/edisi/${latest.slug}` }, 'Edit'),
          h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(`edisi/${latest.slug}/`), target: '_blank', rel: 'noopener' }, 'Lihat halaman', icon('external', 14)),
        ),
      )
    : card('Edisi terbaru', null, emptyState('Belum ada edisi yang terbit.', h('a', { class: 'adm-btn adm-btn--primary adm-btn--sm', href: '#/edisi/baru' }, 'Buat edisi pertama')));

  return {
    title: 'Ringkasan',
    subtitle: `Konten dari ${store.config.repo} · branch ${store.config.branch}.`,
    el: h(
      'div',
      { class: 'adm-stack' },
      h(
        'div',
        { class: 'adm-stats' },
        stat('Edisi terbit', published.length, drafts.length ? `${drafts.length} draf` : 'tanpa draf').el,
        stat('Materi Pelajaran', lessonsPublished.length, lessonsDraft.length ? `${lessonsDraft.length} draf` : 'semua terbit').el,
        stat('Surat Pembaca', lettersPublished.length, lettersDraft.length ? `${lettersDraft.length} menunggu jawaban` : 'semua terjawab').el,
        stat('Rubrik', rubrics.length, 'termasuk Surat Pembaca').el,
        media.el,
      ),
      h('div', { class: 'adm-cols' }, latestCard, card('Status situs', 'Setiap commit ke branch ini memicu deploy otomatis lewat GitHub Actions.', statusRows, h('div', { class: 'adm-toolbar' }, h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: actionsUrl(), target: '_blank', rel: 'noopener noreferrer' }, 'Buka Actions', icon('external', 14)), h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: pagesSettingsUrl(), target: '_blank', rel: 'noopener noreferrer' }, 'Pengaturan Pages', icon('external', 14))))),
      card('Mulai cepat', null, quick),
      card(
        'Belum terbit',
        null,
        pending.length
          ? h(
              'div',
              { class: 'adm-rows' },
              pending.map((item) =>
                h(
                  'article',
                  { class: 'adm-row adm-row--compact' },
                  h('div', { class: 'adm-row__main' }, h('p', { class: 'adm-row__meta' }, badge('draft'), h('span', {}, `${item.kind} · ${item.meta}`)), h('h3', { class: 'adm-row__title' }, h('a', { href: item.href }, item.title))),
                ),
              ),
            )
          : emptyState('Tidak ada draf. Semua konten sudah terbit.'),
      ),
    ),
  };
}
