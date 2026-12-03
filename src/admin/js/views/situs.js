// Pengaturan situs: content/site.json, per bagian.

import { h, icon, toast, clone, withBusy, debounce } from '../ui.js';
import { renderFields } from '../form.js';
import { openMediaPicker } from '../media.js';
import { store, saveSite, mediaUrl } from '../store.js';
import { sitePath } from '../base.js';
import { SITE_SECTIONS } from '../site-schema.js';
import { card, issuesBox, saveBar, errorText } from './common.js';

const PAGE_OF = { identitas: '', sosial: '', beranda: '', tentang: 'tentang/', surat: 'surat-pembaca/', footer: '' };

function isUrl(value) {
  return /^https?:\/\/[^\s]+$/.test(String(value || '').trim());
}

export function validateSite(site) {
  const errors = [];
  const warnings = [];
  const need = (value, message) => {
    if (!String(value ?? '').trim()) errors.push(message);
  };
  need(site.name, 'Nama situs wajib diisi.');
  need(site.tagline, 'Tagline wajib diisi.');
  need(site.url, 'URL situs wajib diisi.');
  if (site.url && !/^https?:\/\/[^/\s]+\/?$/.test(String(site.url).trim())) {
    errors.push('URL situs harus diawali http:// atau https:// dan tidak diakhiri garis miring.');
  }
  const slogan = Array.isArray(site.slogan) ? site.slogan.filter((s) => String(s).trim()) : [];
  if (!slogan.length) errors.push('Slogan minimal satu baris.');
  if (!String(site.description ?? '').trim()) warnings.push('Deskripsi situs belum diisi (dipakai mesin pencari).');
  (site.socials ?? []).forEach((s, i) => {
    const label = s.platform?.trim() || `Kanal ${i + 1}`;
    if (!s.platform?.trim()) errors.push(`${label}: nama platform wajib diisi.`);
    if (!isUrl(s.url)) errors.push(`${label}: URL harus diawali http:// atau https://.`);
  });
  if (!(Number(site.home?.archiveCount) >= 1)) errors.push('Jumlah edisi di beranda minimal 1.');
  if (!(site.about?.missions ?? []).filter((m) => String(m).trim()).length) errors.push('Misi minimal satu baris.');
  (site.about?.schedule ?? []).forEach((row, i) => {
    if (!row.day?.trim()) errors.push(`Jadwal ${i + 1}: nama hari wajib diisi.`);
  });
  if (site.lettersPage?.repo && !/^[^/\s]+\/[^/\s]+$/.test(site.lettersPage.repo.trim())) {
    errors.push('Repositori tujuan surat harus berformat “pemilik/nama-repo”.');
  }
  if (site.lettersPage?.formEndpoint && !isUrl(site.lettersPage.formEndpoint)) {
    errors.push('Endpoint formulir harus berupa URL lengkap.');
  }
  if (site.lettersPage?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.lettersPage.email.trim())) {
    errors.push('Email redaksi tidak valid.');
  }
  return { errors, warnings };
}

export function siteView({ section, navigate }) {
  const draft = clone(store.content.site);
  const active = SITE_SECTIONS.find((s) => s.id === section) || SITE_SECTIONS[0];
  let dirty = false;

  const issues = issuesBox();
  const bar = saveBar({ saveLabel: 'Simpan pengaturan', onSave: save, onCancel: () => navigate('#/') });
  const ctx = {
    resolveImage: mediaUrl,
    pickImage: (cb) => openMediaPicker(cb),
    onChange() {
      dirty = true;
      bar.setDirty(true);
      refresh();
    },
  };

  function updateIssues() {
    const res = validateSite(draft);
    issues.update(res);
    bar.saveBtn.disabled = res.errors.length > 0;
    return res;
  }

  const refresh = debounce(updateIssues, 200);

  async function save() {
    const res = updateIssues();
    if (res.errors.length) {
      issues.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Masih ada isian yang harus diperbaiki.', { type: 'error' });
      return;
    }
    await withBusy(bar.saveBtn, 'Menyimpan…', async () => {
      try {
        const out = await saveSite(draft, `konten: perbarui ${active.title.toLowerCase()} situs`);
        dirty = false;
        bar.setDirty(false);
        toast('Pengaturan tersimpan di GitHub. Situs diperbarui dalam ±1–2 menit.', {
          link: out.commitUrl ? { label: 'Lihat commit', href: out.commitUrl } : null,
        });
      } catch (err) {
        toast(errorText(err), { type: 'error', timeout: 9000 });
      }
    });
  }

  const tabs = h(
    'nav',
    { class: 'adm-tabs', 'aria-label': 'Bagian pengaturan situs' },
    SITE_SECTIONS.map((s) =>
      h('a', { class: `adm-tab${s.id === active.id ? ' is-active' : ''}`, href: `#/situs/${s.id}`, 'aria-current': s.id === active.id ? 'page' : null }, s.title),
    ),
  );

  const el = h(
    'div',
    { class: 'adm-stack' },
    tabs,
    card(active.title, active.lead, h('div', { class: 'adm-grid' }, renderFields(active.fields, draft, ctx))),
    issues.el,
    bar.el,
  );

  updateIssues();

  return {
    title: 'Situs',
    subtitle: 'Semua teks di luar edisi dan surat: masthead, beranda, halaman Tentang, dan halaman Surat Pembaca.',
    actions: [h('a', { class: 'adm-btn adm-btn--ghost adm-btn--sm', href: sitePath(PAGE_OF[active.id] || ''), target: '_blank', rel: 'noopener' }, 'Lihat halaman', icon('external', 14))],
    el,
    canLeave: async () => {
      if (!dirty) return true;
      return confirmDialog({
        title: 'Tinggalkan halaman?',
        message: 'Perubahan pada pengaturan situs belum disimpan dan akan hilang.',
        confirmLabel: 'Tinggalkan',
        danger: true,
      });
    },
    isDirty: () => dirty,
  };
}
