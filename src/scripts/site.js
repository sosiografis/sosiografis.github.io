/* Sosiografis — interaksi situs. Tanpa dependensi. Dimuat sebagai modul ES. */
import { watchBands } from '../shared/dom.js';
import { initLessonIndex, initLessonPage } from '../shared/lesson-ui.js';

(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const SAVED_KEY = 'sosiografis:tersimpan';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Toast ---------- */
  let toastTimer = 0;
  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ---------- Tanggal hari ini di masthead ---------- */
  function initDate() {
    const el = $('.masthead__date');
    if (!el) return;
    const now = new Date();
    try {
      el.textContent = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      el.setAttribute('datetime', `${y}-${m}-${d}`);
    } catch {
      /* biarkan tanggal bawaan */
    }
  }

  /* ---------- Navigasi seluler ---------- */
  function initNav() {
    const btn = $('.nav-toggle');
    const nav = $('#nav-utama');
    if (!btn || !nav) return;
    const close = () => {
      nav.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    };
    btn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    document.addEventListener('click', (e) => {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !btn.contains(e.target)) close();
    });
  }

  /* ---------- Penyimpanan lokal (bisa diblokir browser) ---------- */
  function safeStorage() {
    try {
      const storage = window.localStorage;
      storage.getItem(SAVED_KEY);
      return storage;
    } catch {
      return null;
    }
  }

  /* ---------- Simpanan (localStorage) ---------- */
  function loadSaved() {
    try {
      const v = JSON.parse(window.localStorage.getItem(SAVED_KEY) || '[]');
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  function persistSaved(list) {
    try {
      window.localStorage.setItem(SAVED_KEY, JSON.stringify(list));
    } catch {
      /* penyimpanan penuh atau diblokir */
    }
  }

  let saved = loadSaved();
  let archive = null;
  let lessonList = null;

  // Simpanan edisi memakai slug apa adanya; materi Pelajaran memakai awalan "pelajaran:".
  const isLessonKey = (key) => key.startsWith('pelajaran:');

  function refreshSaveUi() {
    $$('[data-save]').forEach((btn) => {
      const on = saved.includes(btn.getAttribute('data-save'));
      btn.setAttribute('aria-pressed', String(on));
      const icon = $('.save-icon, .card__save-icon', btn);
      if (icon) icon.textContent = on ? '★' : '☆';
      const label = $('[data-save-label]', btn);
      if (label) label.textContent = on ? label.dataset.on || 'Tersimpan' : label.dataset.off || 'Simpan edisi';
      if (btn.classList.contains('slide__hint--button')) btn.textContent = on ? 'TERSIMPAN ✓' : 'SIMPAN ↓';
    });
    $$('[data-saved-count]').forEach((el) => {
      const scope = el.getAttribute('data-saved-count');
      el.textContent = String(scope ? saved.filter((key) => key.startsWith(`${scope}:`)).length : saved.filter((key) => !isLessonKey(key)).length);
    });
  }

  function toggleSave(key) {
    if (!key) return;
    const noun = isLessonKey(key) ? 'Materi' : 'Edisi';
    if (saved.includes(key)) {
      saved = saved.filter((s) => s !== key);
      toast(`${noun} dihapus dari simpanan.`);
    } else {
      saved = [...saved, key];
      toast(`${noun} disimpan di perangkat ini.`);
    }
    persistSaved(saved);
    refreshSaveUi();
    if (archive) archive.apply();
    if (lessonList) lessonList.apply();
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-save]');
    if (!btn) return;
    e.preventDefault();
    toggleSave(btn.getAttribute('data-save'));
  });

  /* ---------- Carousel slide ---------- */
  function initDeck(deck) {
    const viewport = $('.deck__viewport', deck);
    const slides = $$('.slide', deck);
    const prev = $('[data-deck-prev]', deck);
    const next = $('[data-deck-next]', deck);
    const current = $('[data-deck-current]', deck);
    const toggle = $('[data-deck-toggle]', deck);
    const dots = $$('[data-deck-dot]', deck);
    if (!viewport || slides.length < 2) return;

    let index = 0;

    const scrollToIndex = (i) => {
      const target = slides[i];
      const vr = viewport.getBoundingClientRect();
      const sr = target.getBoundingClientRect();
      const delta = sr.left + sr.width / 2 - (vr.left + vr.width / 2);
      viewport.scrollBy({ left: delta, behavior: reduceMotion ? 'auto' : 'smooth' });
    };

    const setIndex = (i, { scroll = true } = {}) => {
      index = Math.max(0, Math.min(slides.length - 1, i));
      if (current) current.textContent = String(index + 1).padStart(2, '0');
      dots.forEach((dot, k) => dot.classList.toggle('is-active', k === index));
      if (prev) prev.disabled = index === 0;
      if (next) next.disabled = index === slides.length - 1;
      if (scroll) scrollToIndex(index);
    };

    prev?.addEventListener('click', () => setIndex(index - 1));
    next?.addEventListener('click', () => setIndex(index + 1));
    dots.forEach((dot, k) => dot.addEventListener('click', () => setIndex(k)));

    viewport.addEventListener('keydown', (e) => {
      const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: slides.length - 1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      setIndex(keys[e.key]);
    });

    let ticking = false;
    viewport.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          ticking = false;
          const vr = viewport.getBoundingClientRect();
          const center = vr.left + vr.width / 2;
          let best = index;
          let bestDist = Infinity;
          slides.forEach((slide, k) => {
            const r = slide.getBoundingClientRect();
            const dist = Math.abs(r.left + r.width / 2 - center);
            if (dist < bestDist) {
              bestDist = dist;
              best = k;
            }
          });
          if (best !== index) setIndex(best, { scroll: false });
        });
      },
      { passive: true },
    );

    toggle?.addEventListener('click', () => {
      const list = deck.classList.toggle('is-list');
      toggle.setAttribute('aria-pressed', String(list));
      toggle.textContent = list ? 'Kembali ke mode geser' : 'Lihat semua slide';
      if (!list) {
        window.requestAnimationFrame(() => setIndex(index));
      }
    });

    setIndex(0, { scroll: false });
  }

  /* ---------- Arsip: filter, pencarian, simpanan ---------- */
  function initArchive(root) {
    const items = $$('.card--archive', root);
    const chips = $$('[data-filter]', root);
    const search = $('#arsip-cari', root);
    const count = $('[data-visible-count]', root);
    const empty = $('.archive__empty', root);
    let filter = root.getAttribute('data-active') || 'all';
    let query = '';

    const apply = () => {
      const q = query.trim().toLowerCase();
      let n = 0;
      items.forEach((item) => {
        const rubric = item.getAttribute('data-rubric');
        const slug = item.getAttribute('data-slug');
        const text = item.getAttribute('data-search') || '';
        let show = filter === 'all' || (filter === 'saved' ? saved.includes(slug) : rubric === filter);
        if (show && q) show = text.includes(q);
        item.hidden = !show;
        if (show) n += 1;
      });
      if (count) count.textContent = String(n);
      if (empty) empty.hidden = n > 0;
      chips.forEach((chip) => {
        const f = chip.getAttribute('data-filter');
        if (f === 'saved') {
          chip.setAttribute('aria-pressed', String(filter === 'saved'));
        } else {
          const on = f === filter;
          chip.classList.toggle('is-active', on);
          if (on) chip.setAttribute('aria-current', 'page');
          else chip.removeAttribute('aria-current');
        }
      });
    };

    // Akar situs diturunkan dari lokasi modul ini (<basis>/js/site.js), sehingga
    // tetap benar untuk GitHub Pages proyek (<basis> = /nama-repo/).
    const siteRoot = new URL('../', import.meta.url);
    const pathFor = (f) => new URL(f === 'all' || f === 'saved' ? 'arsip/' : `arsip/${f}/`, siteRoot).pathname;

    chips.forEach((chip) => {
      chip.addEventListener('click', (e) => {
        const f = chip.getAttribute('data-filter');
        if (!f) return;
        e.preventDefault();
        filter = f;
        apply();
        const url = new URL(window.location.href);
        url.pathname = pathFor(f);
        if (query.trim()) url.searchParams.set('q', query.trim());
        else url.searchParams.delete('q');
        window.history.pushState({ filter: f }, '', url);
      });
    });

    search?.addEventListener('input', () => {
      query = search.value;
      apply();
    });

    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q && search) {
      search.value = q;
      query = q;
    }

    window.addEventListener('popstate', () => {
      const m = /\/arsip\/([^/]+)\/?$/.exec(window.location.pathname);
      filter = m ? m[1] : 'all';
      apply();
    });

    apply();
    return { apply };
  }

  /* ---------- Bagikan ---------- */
  function initShare() {
    $$('[data-share]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const data = { title: document.title, url: window.location.href };
        if (navigator.share) {
          try {
            await navigator.share(data);
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        try {
          await navigator.clipboard.writeText(window.location.href);
          toast('Tautan disalin.');
        } catch {
          toast(window.location.href);
        }
      });
    });
  }

  /* ---------- Form Surat Pembaca ---------- */
  function initLetterForm(form) {
    const nama = form.querySelector('[name="nama"]');
    const kota = form.querySelector('[name="kota"]');
    const tanya = form.querySelector('[name="pertanyaan"]');
    const counter = form.querySelector('[data-count]');
    const result = form.querySelector('.letter-form__result');
    if (!nama || !tanya || !result) return;
    const endpoint = form.dataset.endpoint || '';
    const email = form.dataset.email || '';
    const repo = form.dataset.repo || '';
    const label = form.dataset.label || 'surat-pembaca';
    let lastText = '';

    const update = () => {
      if (counter) counter.textContent = String(tanya.value.length);
    };
    tanya.addEventListener('input', update);
    update();

    const show = (html, isError = false) => {
      result.innerHTML = html;
      result.hidden = false;
      result.classList.toggle('is-error', isError);
      result.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = nama.value.trim();
      const city = kota ? kota.value.trim() : '';
      const question = tanya.value.trim();
      const errors = [];
      nama.setAttribute('aria-invalid', String(!name));
      tanya.setAttribute('aria-invalid', String(!question));
      if (!name) errors.push('Nama belum diisi.');
      if (!question) errors.push('Pertanyaan belum diisi.');
      if (question.length > 600) errors.push('Pertanyaan maksimal 600 karakter.');
      if (errors.length) {
        show(`<h3>Belum bisa dikirim</h3><p>${errors.join(' ')}</p>`, true);
        return;
      }

      lastText = `Nama: ${name}\nKota/kesibukan: ${city || '—'}\n\nPertanyaan:\n${question}`;

      if (endpoint) {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ nama: name, kota: city, pertanyaan: question }),
          });
          if (!res.ok) throw new Error('gagal');
          show('<h3>Surat terkirim</h3><p>Terima kasih. Redaksi akan membaca pertanyaanmu.</p>');
          form.reset();
          update();
        } catch {
          show('<h3>Gagal mengirim</h3><p>Coba lagi sebentar lagi.</p>', true);
        }
        return;
      }

      // Tanpa server: surat dikirim lewat issue GitHub atau email.
      const issueUrl = repo
        ? `https://github.com/${repo}/issues/new?labels=${encodeURIComponent(label)}&title=${encodeURIComponent(
            `Surat Pembaca: ${question.slice(0, 80)}`,
          )}&body=${encodeURIComponent(lastText)}`
        : '';
      const mailUrl = email
        ? `mailto:${email}?subject=${encodeURIComponent(`Surat Pembaca — ${name}`)}&body=${encodeURIComponent(lastText)}`
        : '';
      show(
        `<h3>Langkah terakhir</h3>
        <p>Situs ini statis, jadi suratmu dikirim lewat GitHub atau email. Pilih salah satu:</p>
        <pre>${escapeHtml(lastText)}</pre>
        ${issueUrl ? `<a class="btn btn--primary" href="${escapeHtml(issueUrl)}" target="_blank" rel="noopener">Kirim lewat GitHub <span aria-hidden="true">↗</span></a>` : ''}
        ${mailUrl ? `<a class="btn" href="${escapeHtml(mailUrl)}">Kirim lewat email</a>` : ''}
        <button type="button" class="btn btn--ghost" data-copy>Salin teks</button>`,
      );
    });

    result.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn || !lastText) return;
      try {
        await navigator.clipboard.writeText(lastText);
        btn.textContent = 'Tersalin ✓';
      } catch {
        toast('Tidak bisa menyalin otomatis. Silakan salin dari kotak teks.');
      }
    });
  }

  /* ---------- Animasi muncul ---------- */
  function initReveal() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    const targets = [...$$('.hero__text > *'), ...$$('.hero__media'), ...$$('.section > *')];
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -4% 0px' },
    );
    targets.forEach((el, i) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
        el.classList.add('reveal', 'is-in');
        return;
      }
      el.style.transitionDelay = `${(i % 4) * 60}ms`;
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  /* ---------- Init ---------- */
  function init() {
    initDate();
    initNav();
    $$('[data-deck]').forEach(initDeck);
    const archiveRoot = $('[data-archive]');
    if (archiveRoot) archive = initArchive(archiveRoot);
    initShare();
    const form = $('.letter-form');
    if (form) initLetterForm(form);
    // Rubrik Pelajaran: progres membaca, tanda selesai, kuis, dan filter kategori.
    const storage = safeStorage();
    lessonList = initLessonIndex({
      root: document,
      storage,
      win: window,
      siteRoot: new URL('../', import.meta.url),
      isSaved: (key) => saved.includes(key),
    });
    initLessonPage({ root: document, storage, win: window, toast });
    refreshSaveUi();
    initReveal();
    watchBands();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
