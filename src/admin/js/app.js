// Dashboard redaksi Sosiografis — shell, routing, dan layar masuk.

import { h, icon, toast, confirmDialog } from './ui.js';
import {
  store,
  loadConfig,
  saveConfig,
  clearToken,
  hasToken,
  connect,
  loadContent,
  repoUrl,
  actionsUrl,
  subscribe,
} from './store.js';
import { loadInbox, letterForIssue } from './inbox.js';
import { mediaView } from './media.js';
import { editionListView, editionEditorView } from './views/edisi.js';
import { overviewView } from './views/ringkasan.js';
import { letterListView, letterEditorView } from './views/surat.js';
import { inboxView } from './views/kotak-masuk.js';
import { lessonListView, lessonEditorView } from './views/pelajaran.js';
import { rubricView } from './views/rubrik.js';
import { siteView } from './views/situs.js';
import { card, emptyState } from './views/common.js';
import { BASE } from './base.js';

const app = document.getElementById('adm-app');

const NAV = [
  { id: 'ringkasan', href: '#/', label: 'Ringkasan', icon: 'home', match: /^#\/?$/ },
  { id: 'edisi', href: '#/edisi', label: 'Edisi', icon: 'editions', match: /^#\/edisi/ },
  { id: 'pelajaran', href: '#/pelajaran', label: 'Pelajaran', icon: 'book', match: /^#\/pelajaran/ },
  { id: 'surat', href: '#/surat', label: 'Surat Pembaca', icon: 'mail', match: /^#\/surat/ },
  { id: 'kotak-masuk', href: '#/kotak-masuk', label: 'Kotak Masuk', icon: 'inbox', match: /^#\/kotak-masuk/, count: true },
  { id: 'rubrik', href: '#/rubrik', label: 'Rubrik', icon: 'tag', match: /^#\/rubrik/ },
  { id: 'situs', href: '#/situs', label: 'Situs', icon: 'site', match: /^#\/situs/ },
  { id: 'media', href: '#/media', label: 'Media', icon: 'image', match: /^#\/media/ },
];

let current = null; // { view, hash }
let main = null;
let routing = false;

function setTitle(text) {
  document.title = `${text} — Dashboard Sosiografis`;
}

function loading(text) {
  app.replaceChildren(
    h('div', { class: 'adm-boot' }, h('p', { class: 'adm-eyebrow' }, 'Sosiografis'), h('p', { class: 'adm-boot__text' }, text)),
  );
}

/* ---------- Layar masuk ---------- */

function loginView({ error = '' } = {}) {
  const cfg = loadConfig();
  const tokenInput = h('input', {
    class: 'adm-input',
    type: 'password',
    id: 'adm-token',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'ghp_… atau github_pat_…',
    required: true,
  });
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'adm-btn adm-btn--ghost adm-btn--sm',
      'aria-pressed': 'false',
      onclick: () => {
        const show = tokenInput.type === 'password';
        tokenInput.type = show ? 'text' : 'password';
        toggle.setAttribute('aria-pressed', String(show));
        toggle.textContent = show ? 'Sembunyikan' : 'Tampilkan';
      },
    },
    'Tampilkan',
  );
  const repoInput = h('input', { class: 'adm-input', type: 'text', id: 'adm-repo', value: cfg.repo, required: true, spellcheck: 'false', autocomplete: 'off' });
  const branchInput = h('input', { class: 'adm-input', type: 'text', id: 'adm-branch', value: cfg.branch, required: true, spellcheck: 'false', autocomplete: 'off' });
  const remember = h('input', { type: 'checkbox', class: 'adm-check', id: 'adm-remember' });
  remember.checked = cfg.remember;
  const errBox = h('p', { class: 'adm-login__error', role: 'alert', hidden: !error }, error);
  const submit = h('button', { type: 'submit', class: 'adm-btn adm-btn--primary' }, icon('key', 16), 'Hubungkan ke GitHub');
  const submitLabel = [...submit.childNodes];

  const form = h(
    'form',
    {
      class: 'adm-login__form',
      onsubmit: async (event) => {
        event.preventDefault();
        errBox.hidden = true;
        saveConfig({ repo: repoInput.value, branch: branchInput.value, remember: remember.checked, token: tokenInput.value });
        submit.disabled = true;
        submit.replaceChildren('Menghubungkan…');
        try {
          await connect();
          renderShell();
          await route();
          loadInbox();
          toast(`Selamat datang, ${store.user?.login || 'redaksi'}.`);
        } catch (err) {
          if (err.status === 401) clearToken();
          errBox.textContent = err.message;
          errBox.hidden = false;
          submit.disabled = false;
          submit.replaceChildren(...submitLabel);
        }
      },
    },
    h(
      'div',
      { class: 'adm-field adm-field--wide' },
      h('label', { class: 'adm-label', for: 'adm-token' }, 'Token GitHub', h('span', { class: 'adm-req', 'aria-hidden': 'true' }, ' *')),
      h('div', { class: 'adm-login__token' }, tokenInput, toggle),
      h('p', { class: 'adm-hint' }, 'Token hanya disimpan di browser perangkat ini dan dikirim langsung ke api.github.com.'),
    ),
    h(
      'div',
      { class: 'adm-grid' },
      h(
        'div',
        { class: 'adm-field' },
        h('label', { class: 'adm-label', for: 'adm-repo' }, 'Repositori'),
        repoInput,
      ),
      h(
        'div',
        { class: 'adm-field' },
        h('label', { class: 'adm-label', for: 'adm-branch' }, 'Branch'),
        branchInput,
      ),
    ),
    h(
      'div',
      { class: 'adm-check-row' },
      remember,
      h('label', { for: 'adm-remember', class: 'adm-check-text' }, 'Ingat token di perangkat ini'),
    ),
    errBox,
    submit,
  );

  const steps = h(
    'details',
    { class: 'adm-login__help' },
    h('summary', {}, 'Belum punya token? Ikuti langkah ini'),
    h(
      'ol',
      { class: 'adm-login__steps' },
      h('li', {}, 'Buka ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'pengaturan token GitHub'), '.'),
      h('li', {}, 'Pada “Repository access”, pilih ', h('strong', {}, 'Only select repositories'), ' lalu centang ', h('code', {}, 'sosiografis.github.io'), '.'),
      h('li', {}, 'Pada “Permissions” → “Repository permissions”, ubah ', h('strong', {}, 'Contents'), ' menjadi ', h('strong', {}, 'Read and write'), '. Untuk repositori privat, tambahkan juga ', h('strong', {}, 'Issues'), ' → ', h('strong', {}, 'Read-only'), ' agar Kotak Masuk bisa membaca issue.'),
      h('li', {}, 'Buat token, salin, lalu tempel di kolom di atas.'),
    ),
    h(
      'p',
      { class: 'adm-hint' },
      'Token klasik (berawalan ',
      h('code', {}, 'ghp_'),
      ') juga bisa dipakai: centang cakupan ',
      h('code', {}, 'repo'),
      '.',
    ),
  );

  return h(
    'div',
    { class: 'adm-login' },
    h(
      'div',
      { class: 'adm-login__card' },
      h('p', { class: 'adm-eyebrow' }, 'Dashboard Redaksi'),
      h('h1', { class: 'adm-login__title' }, 'Kelola Sosiografis'),
      h(
        'p',
        { class: 'adm-login__lead' },
        'Setiap perubahan disimpan sebagai commit di repositori GitHub kamu, lalu GitHub Actions menerbitkan ulang situs secara otomatis.',
      ),
      form,
      steps,
    ),
  );
}

function renderLogin(options) {
  current = null;
  main = null;
  app.replaceChildren(loginView(options));
  setTitle('Masuk');
  window.scrollTo(0, 0);
}

/* ---------- Shell ---------- */

function renderShell() {
  const nav = h(
    'nav',
    { class: 'adm-nav', 'aria-label': 'Menu dashboard' },
    NAV.map((item) =>
      h(
        'a',
        { class: 'adm-nav__link', href: item.href, dataset: { nav: item.id } },
        icon(item.icon, 16),
        h('span', {}, item.label),
        item.count ? h('span', { class: 'adm-nav__count', dataset: { inboxCount: '' }, hidden: true }) : null,
      ),
    ),
  );
  const tools = h(
    'div',
    { class: 'adm-topbar__tools' },
    store.user?.avatar_url
      ? h('img', {
          class: 'adm-user__avatar',
          src: store.user.avatar_url,
          alt: '',
          onerror: (event) => event.target.remove(),
        })
      : null,
    h('span', { class: 'adm-user__name' }, store.user?.login || ''),
    h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: BASE, target: '_blank', rel: 'noopener' }, 'Lihat situs', icon('external', 14)),
    h('button', { type: 'button', class: 'adm-icon-btn', title: 'Muat ulang konten dari GitHub', 'aria-label': 'Muat ulang konten dari GitHub', onclick: reload }, icon('refresh', 16)),
    h('button', { type: 'button', class: 'adm-icon-btn', title: 'Keluar', 'aria-label': 'Keluar', onclick: logout }, icon('logout', 16)),
  );
  const topbar = h(
    'header',
    { class: 'adm-topbar' },
    h(
      'div',
      { class: 'adm-topbar__inner' },
      h('a', { class: 'adm-brand', href: '#/' }, h('img', { class: 'adm-brand__name', src: `${BASE}logo/wordmark.svg`, alt: 'Sosiografis', width: 743, height: 186 }), h('span', { class: 'adm-brand__sub' }, 'Dashboard Redaksi')),
      nav,
      tools,
    ),
  );
  main = h('main', { class: 'adm-main', id: 'adm-main', tabindex: '-1' });
  app.replaceChildren(topbar, main);
}

function updateInboxCount() {
  const el = app.querySelector('[data-inbox-count]');
  if (!el) return;
  const items = store.inbox?.items;
  const n = Array.isArray(items) ? items.filter((issue) => !letterForIssue(issue.number)).length : null;
  if (!n) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.textContent = String(n);
  el.title = `${n} pertanyaan belum dibuatkan surat`;
}

function updateNav(hash) {
  for (const link of app.querySelectorAll('[data-nav]')) {
    const item = NAV.find((n) => n.id === link.dataset.nav);
    const active = Boolean(item && item.match.test(hash));
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/* ---------- Routing ---------- */

function currentHash() {
  return location.hash || '#/';
}

function navigate(hash) {
  if (!hash.startsWith('#')) hash = `#${hash}`;
  if (currentHash() === hash) route();
  else location.hash = hash;
}

function notFoundView(hash) {
  return {
    title: 'Halaman tidak ditemukan',
    el: h('div', { class: 'adm-stack' }, card(null, null, emptyState(`Alamat ${hash} tidak dikenal di dashboard ini.`)), h('a', { class: 'adm-btn adm-btn--primary', href: '#/' }, 'Kembali ke ringkasan')),
  };
}

function resolve(hash) {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p));
  const [first, second] = parts;
  switch (first) {
    case undefined:
      return () => overviewView({ navigate });
    case 'edisi':
      if (!second) return () => editionListView();
      return () => editionEditorView({ slug: second === 'baru' ? '' : second, navigate });
    case 'pelajaran':
      if (!second) return () => lessonListView();
      return () => lessonEditorView({ slug: second === 'baru' ? '' : second, navigate });
    case 'surat':
      if (!second) return () => letterListView();
      return () => letterEditorView({ id: second === 'baru' ? '' : second, navigate });
    case 'kotak-masuk':
      return () => inboxView({ navigate });
    case 'rubrik':
      return () => rubricView({ navigate });
    case 'situs':
      return () => siteView({ section: second || '', navigate });
    case 'media':
      return () => mediaView();
    default:
      return () => notFoundView(hash);
  }
}

async function route() {
  if (!main || routing) return;
  routing = true;
  try {
    const hash = currentHash();
    if (current?.view.canLeave) {
      const ok = await current.view.canLeave();
      if (!ok) {
        history.replaceState(null, '', current.hash);
        return;
      }
    }
    if (current?.view.onDestroy) current.view.onDestroy();
    current = null;

    let view;
    try {
      view = resolve(hash)();
    } catch (err) {
      console.error(err);
      view = {
        title: 'Terjadi kesalahan',
        el: card(null, null, emptyState(`Halaman ini gagal ditampilkan: ${err.message}`), h('a', { class: 'adm-btn adm-btn--primary', href: '#/' }, 'Kembali ke ringkasan')),
      };
    }

    const head = h(
      'header',
      { class: 'adm-head' },
      h('div', { class: 'adm-head__text' }, h('h1', { class: 'adm-head__title' }, view.title), view.subtitle ? h('p', { class: 'adm-head__sub' }, view.subtitle) : null),
      view.actions?.length ? h('div', { class: 'adm-head__actions' }, view.actions) : null,
    );
    main.replaceChildren(head, h('div', { class: 'adm-content' }, view.el));
    current = { view, hash };
    setTitle(view.title);
    updateNav(hash);
    window.scrollTo({ top: 0, behavior: 'instant' });
  } finally {
    routing = false;
  }
  if (current && currentHash() !== current.hash) route();
}

async function reload() {
  if (current?.view.canLeave && !(await current.view.canLeave())) return;
  try {
    await loadContent();
    updateInboxCount();
    toast('Konten dimuat ulang dari GitHub.');
    await route();
  } catch (err) {
    toast(err.message, { type: 'error', timeout: 9000 });
  }
}

async function logout() {
  if (current?.view.canLeave && !(await current.view.canLeave())) return;
  const ok = await confirmDialog({
    title: 'Keluar dari dashboard?',
    message: 'Token akan dihapus dari browser ini. Konten di repositori tidak berubah.',
    confirmLabel: 'Keluar',
  });
  if (!ok) return;
  if (current?.view.onDestroy) current.view.onDestroy();
  clearToken();
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  renderLogin();
}

/* ---------- Mulai ---------- */

subscribe(updateInboxCount);
window.addEventListener('hashchange', () => route());
window.addEventListener('beforeunload', (event) => {
  if (current?.view.isDirty?.()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

async function boot() {
  loadConfig();
  if (!hasToken()) {
    renderLogin();
    return;
  }
  loading('Menghubungkan ke GitHub…');
  try {
    await connect();
    if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    renderShell();
    await route();
    loadInbox();
  } catch (err) {
    if (err.status === 401) clearToken();
    renderLogin({ error: `Gagal terhubung otomatis: ${err.message}` });
  }
}

boot().catch((err) => {
  console.error(err);
  renderLogin({ error: err.message });
});

// Tautan bantu untuk konsol.
window.sosiografisAdmin = { repoUrl, actionsUrl };
