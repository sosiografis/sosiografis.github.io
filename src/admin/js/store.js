// State dashboard: konfigurasi, koneksi GitHub, konten, dan media.

import { createClient, GitHubError } from './api.js';
import { processImage } from './image.js';
import { BASE } from './base.js';
import { normalizeEdition, sortEditions, cleanLetter, sortLetters, normalizeLesson, sortLessons } from '../../shared/model.js';

export const DEFAULT_REPO = 'sosiografis/sosiografis.github.io';
export const DEFAULT_BRANCH = 'main';

const CONFIG_KEY = 'sosiografis:admin';
const TOKEN_KEY = 'sosiografis:admin-token';
export const MEDIA_DIR = 'assets/img';
const IMAGE_EXT = /\.(webp|png|jpe?g|gif|svg)$/i;

const FILES = {
  site: 'content/site.json',
  rubrics: 'content/rubrics.json',
  editions: 'content/editions.json',
  letters: 'content/letters.json',
  lessons: 'content/lessons.json',
};

export const store = {
  config: { repo: DEFAULT_REPO, branch: DEFAULT_BRANCH, remember: true },
  token: '',
  client: null,
  user: null,
  repoInfo: null,
  raw: null, // isi berkas apa adanya
  content: null, // bentuk ternormalisasi untuk dipakai UI
  sha: {},
  loadedAt: null,
  media: [],
  mediaLoaded: false,
  blobs: new Map(), // "img/nama@sha" → Promise<objectURL>
  inbox: null, // { label, items, error, loadedAt } — issue Surat Pembaca yang belum ditangani
  listeners: new Set(),
};

export function subscribe(fn) {
  store.listeners.add(fn);
  return () => store.listeners.delete(fn);
}

export function notify() {
  for (const fn of store.listeners) fn(store);
}

/* ---------- Konfigurasi & token ---------- */

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

export function loadConfig() {
  const saved = readJson(CONFIG_KEY) || {};
  store.config = {
    repo: typeof saved.repo === 'string' && saved.repo.includes('/') ? saved.repo : DEFAULT_REPO,
    branch: typeof saved.branch === 'string' && saved.branch ? saved.branch : DEFAULT_BRANCH,
    remember: saved.remember !== false,
  };
  store.token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
  return store.config;
}

export function saveConfig({ repo, branch, remember, token }) {
  store.config = { repo: repo.trim(), branch: branch.trim() || DEFAULT_BRANCH, remember: Boolean(remember) };
  store.token = token.trim();
  localStorage.setItem(CONFIG_KEY, JSON.stringify(store.config));
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  if (store.token) (store.config.remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, store.token);
}

export function clearToken() {
  store.token = '';
  store.client = null;
  store.user = null;
  store.repoInfo = null;
  store.raw = null;
  store.content = null;
  store.sha = {};
  store.media = [];
  store.mediaLoaded = false;
  store.inbox = null;
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

export function hasToken() {
  return Boolean(store.token);
}

/* ---------- Koneksi & konten ---------- */

function parseJson(text, fallback) {
  if (!text || !text.trim()) return fallback;
  return JSON.parse(text);
}

export async function connect() {
  if (!store.token) throw new GitHubError('Token belum diisi.', 0);
  if (!/^[^/\s]+\/[^/\s]+$/.test(store.config.repo)) {
    throw new GitHubError('Format repositori harus “pemilik/nama-repo”.', 0);
  }
  const client = createClient({ token: store.token, repo: store.config.repo, branch: store.config.branch });
  // Profil pengguna hanya untuk tampilan; kegagalan tidak menghalangi koneksi.
  const [user, repoInfo] = await Promise.all([client.whoami().catch(() => null), client.repoInfo()]);
  if (!repoInfo.permissions?.push) {
    throw new GitHubError('Token ini hanya punya akses baca. Buat token dengan izin “Contents: Read and write”.', 403);
  }
  await client.branchInfo();
  store.client = client;
  store.user = user;
  store.repoInfo = repoInfo;
  await loadContent();
}

async function readOptional(client, path) {
  try {
    return await client.getFile(path);
  } catch (err) {
    if (err instanceof GitHubError && err.status === 404) return null;
    throw err;
  }
}

/** Muat ulang berkas konten dari GitHub. */
export async function loadContent() {
  const client = store.client;
  const [site, rubrics, editions, letters, lessons] = await Promise.all([
    client.getFile(FILES.site),
    readOptional(client, FILES.rubrics),
    readOptional(client, FILES.editions),
    readOptional(client, FILES.letters),
    readOptional(client, FILES.lessons),
  ]);
  const raw = {
    site: parseJson(site.text, {}),
    rubrics: parseJson(rubrics?.text, { rubrics: [] }),
    editions: parseJson(editions?.text, { editions: [] }),
    letters: parseJson(letters?.text, { letters: [] }),
    lessons: parseJson(lessons?.text, { lessons: [] }),
  };
  store.raw = raw;
  store.sha = {
    [FILES.site]: site.sha,
    [FILES.rubrics]: rubrics?.sha || '',
    [FILES.editions]: editions?.sha || '',
    [FILES.letters]: letters?.sha || '',
    [FILES.lessons]: lessons?.sha || '',
  };
  const rubricsList = Array.isArray(raw.rubrics.rubrics) ? raw.rubrics.rubrics : [];
  const editionsList = Array.isArray(raw.editions.editions) ? raw.editions.editions : [];
  const lettersList = Array.isArray(raw.letters.letters) ? raw.letters.letters : [];
  const lessonsList = Array.isArray(raw.lessons.lessons) ? raw.lessons.lessons : [];
  store.content = {
    site: raw.site,
    rubrics: rubricsList,
    editions: sortEditions(editionsList.map(normalizeEdition)),
    letters: sortLetters(lettersList.map(cleanLetter)),
    lessons: sortLessons(lessonsList.map(normalizeLesson)),
  };
  store.loadedAt = new Date().toISOString();
  notify();
  return store.content;
}

async function writeJson(key, data, message) {
  const path = FILES[key];
  const res = await store.client.putFile(path, {
    content: `${JSON.stringify(data, null, 2)}\n`,
    message,
    sha: store.sha[path] || undefined,
  });
  store.sha[path] = res.sha;
  return res;
}

function rawList(key, field) {
  const list = store.raw?.[key]?.[field];
  return Array.isArray(list) ? list : [];
}

/** Ganti satu edisi (atau tambah baru) lalu commit. */
export async function saveEdition(edition, { originalSlug = '', isNew = false } = {}) {
  const list = rawList('editions', 'editions');
  const index = list.findIndex((e) => e.slug === originalSlug);
  if (index >= 0) list[index] = edition;
  else list.push(edition);
  const sorted = sortEditions(list);
  const res = await writeJson('editions', { editions: sorted }, `konten: ${isNew ? 'tambah' : 'perbarui'} edisi “${edition.title}”`);
  store.raw.editions = { editions: sorted };
  store.content.editions = sortEditions(sorted.map(normalizeEdition));
  notify();
  return res;
}

export async function deleteEdition(slug) {
  const list = rawList('editions', 'editions');
  const target = list.find((e) => e.slug === slug);
  const next = list.filter((e) => e.slug !== slug);
  const res = await writeJson('editions', { editions: next }, `konten: hapus edisi “${target?.title || slug}”`);
  store.raw.editions = { editions: next };
  store.content.editions = sortEditions(next.map(normalizeEdition));
  notify();
  return res;
}

export async function saveLetter(letter, { originalId = '', isNew = false } = {}) {
  const list = rawList('letters', 'letters');
  const index = list.findIndex((l) => l.id === originalId);
  if (index >= 0) list[index] = letter;
  else list.push(letter);
  const sorted = sortLetters(list);
  const res = await writeJson('letters', { letters: sorted }, `konten: ${isNew ? 'tambah' : 'perbarui'} surat pembaca No. ${letter.number}`);
  store.raw.letters = { letters: sorted };
  store.content.letters = sortLetters(sorted.map(cleanLetter));
  notify();
  return res;
}

export async function deleteLetter(id) {
  const list = rawList('letters', 'letters');
  const target = list.find((l) => l.id === id);
  const next = list.filter((l) => l.id !== id);
  const res = await writeJson('letters', { letters: next }, `konten: hapus surat pembaca No. ${target?.number || ''}`);
  store.raw.letters = { letters: next };
  store.content.letters = sortLetters(next.map(cleanLetter));
  notify();
  return res;
}

/** Ganti satu materi pelajaran (atau tambah baru) lalu commit. */
export async function saveLesson(lesson, { originalSlug = '', isNew = false } = {}) {
  const list = rawList('lessons', 'lessons');
  const index = list.findIndex((l) => l.slug === originalSlug);
  if (index >= 0) list[index] = lesson;
  else list.push(lesson);
  const sorted = sortLessons(list);
  const res = await writeJson('lessons', { lessons: sorted }, `konten: ${isNew ? 'tambah' : 'perbarui'} materi “${lesson.title}”`);
  store.raw.lessons = { lessons: sorted };
  store.content.lessons = sortLessons(sorted.map(normalizeLesson));
  notify();
  return res;
}

export async function deleteLesson(slug) {
  const list = rawList('lessons', 'lessons');
  const target = list.find((l) => l.slug === slug);
  const next = list.filter((l) => l.slug !== slug);
  const res = await writeJson('lessons', { lessons: next }, `konten: hapus materi “${target?.title || slug}”`);
  store.raw.lessons = { lessons: next };
  store.content.lessons = sortLessons(next.map(normalizeLesson));
  notify();
  return res;
}

export async function saveRubrics(rubrics, message = 'konten: perbarui rubrik') {
  const res = await writeJson('rubrics', { rubrics }, message);
  store.raw.rubrics = { rubrics };
  store.content.rubrics = rubrics;
  notify();
  return res;
}

export async function saveSite(site, message = 'konten: perbarui pengaturan situs') {
  const res = await writeJson('site', site, message);
  store.raw.site = site;
  store.content.site = site;
  notify();
  return res;
}

/* ---------- Media ---------- */

export async function loadMedia() {
  let list = [];
  try {
    list = await store.client.listDir(MEDIA_DIR);
  } catch (err) {
    if (!(err instanceof GitHubError && err.status === 404)) throw err;
  }
  store.media = (Array.isArray(list) ? list : [])
    .filter((item) => item.type === 'file' && IMAGE_EXT.test(item.name))
    .map((item) => ({ name: item.name, path: item.path, sha: item.sha, size: item.size }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  store.mediaLoaded = true;
  return store.media;
}

function mimeOf(name) {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  return 'image/webp';
}

/**
 * URL gambar untuk ditampilkan di dashboard.
 * - Pustaka media sudah dimuat: berkas diambil dari repositori (blob), sehingga
 *   gambar yang baru diunggah langsung tampil tanpa menunggu deploy.
 * - Belum dimuat: pakai path publik (<basis>/img/nama). Bila gagal dimuat, pemanggil
 *   dapat mencoba lagi dengan { repo: true }.
 */
export function mediaUrl(path, { repo = false } = {}) {
  if (!path) return Promise.resolve('');
  if (/^(https?:|data:|blob:)/.test(path)) return Promise.resolve(path);
  const name = path.replace(/^\/?(img\/)?/, '');
  const item = store.media.find((m) => m.name === name);
  if (!item) return Promise.resolve(!repo && !store.mediaLoaded ? `${BASE}img/${name}` : '');
  const key = `img/${name}@${item.sha}`;
  if (!store.blobs.has(key)) {
    store.blobs.set(
      key,
      store.client
        .getFile(item.path)
        .then((file) => URL.createObjectURL(new Blob([file.bytes], { type: mimeOf(name) })))
        .catch(() => ''),
    );
  }
  return store.blobs.get(key);
}

export async function uploadImage(file) {
  const img = await processImage(file);
  let base = img.name || 'gambar';
  if (base.length > 40) base = base.slice(0, 40).replace(/-+$/, '');
  const existing = new Set(store.media.map((m) => m.name));
  let name = `${base}.${img.ext}`;
  let n = 2;
  while (existing.has(name)) {
    name = `${base}-${n}.${img.ext}`;
    n += 1;
  }
  const path = `${MEDIA_DIR}/${name}`;
  const res = await store.client.putFile(path, { content: img.bytes, message: `media: tambah ${name}` });
  const item = { name, path, sha: res.sha, size: img.bytes.length };
  store.media.push(item);
  store.media.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  store.blobs.set(`img/${name}@${res.sha}`, Promise.resolve(URL.createObjectURL(new Blob([img.bytes], { type: img.mime }))));
  return { item, commitUrl: res.commitUrl, width: img.width, height: img.height };
}

export async function deleteMedia(name) {
  const item = store.media.find((m) => m.name === name);
  if (!item) throw new GitHubError(`Gambar ${name} tidak ditemukan.`, 404);
  const res = await store.client.deleteFile(item.path, { message: `media: hapus ${name}`, sha: item.sha });
  store.media = store.media.filter((m) => m.name !== name);
  return res;
}

/** Siapa saja yang memakai sebuah gambar: [{ label, kind }]. */
export function mediaUsage(path) {
  const used = [];
  if (!path) return used;
  for (const ed of store.content?.editions ?? []) {
    if (ed.cover?.image === path) used.push({ kind: 'edisi', label: ed.title || ed.slug, href: `#/edisi/${ed.slug}` });
  }
  const site = store.content?.site;
  if (site?.about?.image === path) used.push({ kind: 'halaman', label: 'Tentang', href: '#/situs/tentang' });
  if (site?.lettersPage?.image === path) used.push({ kind: 'halaman', label: 'Surat Pembaca', href: '#/situs/surat' });
  return used;
}

/* ---------- Tautan bantu ---------- */

export function repoUrl() {
  return `https://github.com/${store.config.repo}`;
}

export function commitUrl(sha) {
  return `${repoUrl()}/commit/${sha}`;
}

export function actionsUrl() {
  return `${repoUrl()}/actions`;
}

export function pagesSettingsUrl() {
  return `${repoUrl()}/settings/pages`;
}
