// Utilitas DOM kecil untuk dashboard admin (tanpa framework).

/** Pembuat elemen: h('div', { class: 'x', onclick: fn }, anak1, anak2, …). */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v; // hanya untuk markup statis milik sendiri
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false || child === true) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  editions:
    '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  tag: '<path d="M20.6 13.4 12 22l-9-9V3h10z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8M8 11h6"/>',
  site: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5L6 20"/>',
  settings:
    '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
  'arrow-down': '<path d="M12 5v14M5 12l7 7 7-7"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h0"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  'arrow-left': '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  inbox: '<path d="M5 5h14l2 8v6H3v-6z"/><path d="M3 13h5l2 3h4l2-3h5"/>',
  github:
    '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
};

/** Ikon garis 24×24. */
export function icon(name, size = 18) {
  const span = document.createElement('span');
  span.className = 'adm-icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${
    ICONS[name] || ''
  }</svg>`;
  return span;
}

export function debounce(fn, ms = 200) {
  let timer = 0;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), ms);
  };
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/** Tanggal ISO → "3 Des 2026, 14.05". */
export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Ukuran berkas dalam KB/MB. */
export function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 102400 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ---------- Toast ---------- */

export function toast(message, { type = 'ok', link, timeout = 5200 } = {}) {
  const root = document.getElementById('adm-toast');
  if (!root) return;
  const el = h(
    'div',
    { class: `adm-toast__item adm-toast__item--${type}`, role: type === 'error' ? 'alert' : 'status' },
    icon(type === 'error' ? 'alert' : 'check'),
    h('div', { class: 'adm-toast__body' }, h('p', {}, message), link ? h('a', { href: link.href, target: '_blank', rel: 'noopener noreferrer' }, link.label, icon('external', 14)) : null),
    h('button', { type: 'button', class: 'adm-toast__close', 'aria-label': 'Tutup', onclick: () => el.remove() }, icon('x', 16)),
  );
  root.replaceChildren(el);
  window.clearTimeout(toast._timer);
  toast._timer = window.setTimeout(() => el.remove(), timeout);
}

/* ---------- Modal ---------- */

let openModals = 0;

export function modal({ title, content, className = '', onClose, labelId } = {}) {
  const body = h('div', { class: 'adm-modal__body' }, content);
  const closeBtn = h('button', { type: 'button', class: 'adm-icon-btn adm-modal__close', 'aria-label': 'Tutup', onclick: () => close() }, icon('x'));
  const dialog = h(
    'div',
    { class: `adm-modal__dialog ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': labelId ? null : title || 'Dialog' },
    h('div', { class: 'adm-modal__head' }, h('h2', { class: 'adm-modal__title', id: labelId }, title), closeBtn),
    body,
  );
  const overlay = h(
    'div',
    {
      class: 'adm-modal',
      onmousedown: (e) => {
        if (e.target === overlay) close();
      },
    },
    dialog,
  );
  const prevFocus = document.activeElement;
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  function close() {
    if (!overlay.isConnected) return;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    openModals = Math.max(0, openModals - 1);
    if (!openModals) document.body.classList.remove('adm-has-modal');
    if (typeof onClose === 'function') onClose();
    if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
  }
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  openModals += 1;
  document.body.classList.add('adm-has-modal');
  const focusable = dialog.querySelector('input, select, textarea, button:not(.adm-modal__close)');
  (focusable || closeBtn).focus();
  return { el: overlay, body, close };
}

export function confirmDialog({ title, message, confirmLabel = 'Ya, lanjutkan', cancelLabel = 'Batal', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const m = modal({
      title,
      className: 'adm-modal__dialog--small',
      content: h(
        'div',
        {},
        h('p', { class: 'adm-modal__text' }, message),
        h(
          'div',
          { class: 'adm-modal__actions' },
          h('button', { type: 'button', class: 'adm-btn adm-btn--ghost', onclick: () => { finish(false); m.close(); } }, cancelLabel),
          h('button', { type: 'button', class: `adm-btn ${danger ? 'adm-btn--red' : 'adm-btn--primary'}`, onclick: () => { finish(true); m.close(); } }, confirmLabel),
        ),
      ),
      onClose: () => finish(false),
    });
  });
}

/** Tombol yang menampilkan status "menyimpan" saat promise berjalan. */
export async function withBusy(button, label, fn) {
  const original = [...button.childNodes];
  const wasDisabled = button.disabled;
  button.disabled = true;
  button.classList.add('is-busy');
  button.replaceChildren(label);
  try {
    return await fn();
  } finally {
    button.classList.remove('is-busy');
    button.replaceChildren(...original);
    button.disabled = wasDisabled;
  }
}
