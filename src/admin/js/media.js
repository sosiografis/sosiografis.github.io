// Pustaka media: daftar gambar di assets/img, unggah, hapus, dan pemilih gambar.

import { h, icon, toast, confirmDialog, formatSize, modal, withBusy } from './ui.js';
import { store, loadMedia, mediaUrl, uploadImage, deleteMedia, mediaUsage } from './store.js';

function thumbFor(name) {
  const img = h('img', { alt: '', loading: 'lazy', decoding: 'async' });
  mediaUrl(`img/${name}`).then((url) => {
    if (url) img.src = url;
  });
  return img;
}

function uploadInput(onDone) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'adm-sr', id: 'adm-upload' });
  input.addEventListener('change', async () => {
    const files = [...(input.files || [])];
    input.value = '';
    if (!files.length) return;
    for (const file of files) {
      try {
        const res = await uploadImage(file);
        toast(`${res.item.name} diunggah (${res.width}×${res.height} px).`, {
          link: res.commitUrl ? { label: 'Lihat commit', href: res.commitUrl } : null,
        });
      } catch (err) {
        toast(`${file.name}: ${err.message}`, { type: 'error', timeout: 8000 });
      }
    }
    onDone();
  });
  return input;
}

function mediaCard(item, { onPick, onChanged }) {
  const path = `img/${item.name}`;
  const usage = mediaUsage(path);
  const actions = h('div', { class: 'adm-media__actions' });
  if (onPick) {
    actions.append(h('button', { type: 'button', class: 'adm-btn adm-btn--primary adm-btn--sm', onclick: () => onPick(path) }, 'Pilih'));
  }
  actions.append(
    h(
      'button',
      {
        type: 'button',
        class: 'adm-btn adm-btn--ghost adm-btn--sm',
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(path);
            toast(`Path ${path} disalin.`);
          } catch {
            toast(`Path: ${path}`);
          }
        },
      },
      icon('copy', 15),
      'Path',
    ),
  );
  if (!onPick) {
    actions.append(
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--ghost adm-btn--sm adm-btn--danger-text',
          onclick: async () => {
            const ok = await confirmDialog({
              title: `Hapus ${item.name}?`,
              message: usage.length
                ? `Gambar ini dipakai oleh: ${usage.map((u) => u.label).join(', ')}. Menghapusnya akan membuat gambar hilang dari halaman tersebut.`
                : 'Gambar ini belum dipakai di halaman mana pun.',
              confirmLabel: 'Hapus gambar',
              danger: true,
            });
            if (!ok) return;
            try {
              const res = await deleteMedia(item.name);
              toast(`${item.name} dihapus.`, { link: res.commitUrl ? { label: 'Lihat commit', href: res.commitUrl } : null });
              onChanged();
            } catch (err) {
              toast(err.message, { type: 'error', timeout: 8000 });
            }
          },
        },
        icon('trash', 15),
        'Hapus',
      ),
    );
  }
  return h(
    'figure',
    { class: 'adm-media__card' },
    h('div', { class: 'adm-media__thumb' }, thumbFor(item.name)),
    h(
      'figcaption',
      {},
      h('p', { class: 'adm-media__name' }, item.name),
      h('p', { class: 'adm-media__meta' }, formatSize(item.size), usage.length ? ` · dipakai ${usage.length}×` : ' · belum dipakai'),
      actions,
    ),
  );
}

function grid({ onPick, onChanged }) {
  const el = h('div', { class: 'adm-media__grid' });
  const render = () => {
    el.replaceChildren();
    if (!store.media.length) {
      el.append(h('p', { class: 'adm-muted adm-media__empty' }, 'Belum ada gambar. Unggah gambar pertama.'));
      return;
    }
    for (const item of store.media) el.append(mediaCard(item, { onPick, onChanged: () => { render(); if (onChanged) onChanged(); } }));
  };
  render();
  return { el, render };
}

/** Halaman pustaka media. */
export function mediaView() {
  const el = h('div', { class: 'adm-stack' });
  const bar = h('div', { class: 'adm-toolbar' });
  const note = h(
    'p',
    { class: 'adm-muted' },
    'Gambar disimpan di ',
    h('code', {}, 'assets/img/'),
    ' lalu disalin ke ',
    h('code', {}, '/img/'),
    ' saat situs dibangun. Unggahan diperkecil otomatis ke lebar maksimum 1440 px dan dikonversi ke WebP.',
  );
  el.append(note, bar);
  const g = grid({ onChanged: () => {} });
  const renderBar = () => {
    const input = uploadInput(() => g.render());
    const label = h('label', { for: 'adm-upload', class: 'adm-btn adm-btn--primary' }, icon('upload', 16), 'Unggah gambar');
    bar.replaceChildren(label, input, h('span', { class: 'adm-muted' }, `${store.media.length} gambar`));
  };
  renderBar();
  el.append(g.el);
  loadMedia()
    .then(() => {
      renderBar();
      g.render();
    })
    .catch((err) => {
      el.append(h('p', { class: 'adm-error-text' }, `Gagal memuat media: ${err.message}`));
    });
  return {
    title: 'Media',
    subtitle: 'Gambar sampul dan halaman.',
    el,
  };
}

/** Dialog pemilih gambar. onPick(path) dipanggil saat gambar dipilih. */
export async function openMediaPicker(onPick) {
  let g;
  const m = modal({
    title: 'Pilih gambar',
    className: 'adm-modal__dialog--wide',
    content: h('div', { class: 'adm-stack' }),
  });
  const input = uploadInput(() => g && g.render());
  const uploadLabel = h('label', { for: 'adm-upload', class: 'adm-btn adm-btn--primary adm-btn--sm' }, icon('upload', 16), 'Unggah baru');
  const status = h('p', { class: 'adm-muted' }, 'Memuat pustaka media…');
  m.body.append(h('div', { class: 'adm-toolbar' }, uploadLabel, input, status));
  try {
    await loadMedia();
    status.textContent = `${store.media.length} gambar tersedia.`;
    g = grid({
      onPick: (path) => {
        m.close();
        onPick(path);
      },
    });
    m.body.append(g.el);
  } catch (err) {
    status.textContent = `Gagal memuat media: ${err.message}`;
    status.classList.add('adm-error-text');
  }
  return m;
}

export { withBusy };
