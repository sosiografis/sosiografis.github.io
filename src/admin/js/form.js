// Renderer formulir generik berbasis skema — dipakai untuk pengaturan situs,
// rubrik, dan surat pembaca. Setiap perubahan langsung mengubah objek yang diedit.

import { h, icon } from './ui.js';

let uid = 0;
const nextId = (prefix = 'f') => `${prefix}-${++uid}`;

function optionsOf(def, ctx) {
  return typeof def.options === 'function' ? def.options(ctx) : def.options || [];
}

/** Nilai awal untuk item daftar baru. */
export function makeItem(def) {
  if (def.itemType) return def.itemType === 'number' ? 0 : '';
  const item = {};
  for (const f of def.fields || []) {
    const type = f.type || 'text';
    if (type === 'group') item[f.key] = makeItem(f);
    else if (type === 'list' || type === 'lines' || type === 'tags') item[f.key] = [];
    else if (type === 'checkbox') item[f.key] = false;
    else if (type === 'select') item[f.key] = optionsOf(f, null)[0]?.value ?? '';
    else item[f.key] = '';
  }
  return item;
}

function buildControl(def, obj, key, id, ctx) {
  const type = def.type || 'text';
  const set = (value) => {
    obj[key] = value;
    if (ctx.onChange) ctx.onChange(def, value);
  };

  if (type === 'textarea') {
    const el = h('textarea', { id, class: 'adm-input', rows: def.rows || 3, placeholder: def.placeholder || '' });
    el.value = obj[key] ?? '';
    el.addEventListener('input', () => set(el.value));
    return el;
  }

  if (type === 'lines' || type === 'tags') {
    const isTags = type === 'tags';
    const arr = Array.isArray(obj[key]) ? obj[key] : (obj[key] = []);
    const el = h('textarea', {
      id,
      class: 'adm-input',
      rows: def.rows || Math.max(3, arr.length + 1),
      placeholder: def.placeholder || (isTags ? 'Pisahkan dengan koma' : 'Satu item per baris'),
    });
    const show = () => {
      el.value = arr.join(isTags ? ', ' : '\n');
    };
    const clean = () => {
      obj[key] = arr.map((s) => String(s).trim()).filter(Boolean);
      show();
    };
    el.addEventListener('input', () => {
      obj[key] = isTags ? el.value.split(',') : el.value.split('\n');
      set(obj[key]);
    });
    el.addEventListener('blur', clean);
    show();
    return el;
  }

  if (type === 'datalist') {
    const listId = nextId('dl');
    const el = h('input', { id, class: 'adm-input', type: 'text', list: listId, placeholder: def.placeholder || '', spellcheck: 'false', autocomplete: 'off' });
    el.value = obj[key] ?? '';
    el.addEventListener('input', () => set(el.value));
    const list = h('datalist', { id: listId }, optionsOf(def, ctx).map((o) => h('option', { value: o.value }, o.label)));
    return h('div', { class: 'adm-datalist' }, el, list);
  }

  if (type === 'select') {
    const el = h(
      'select',
      { id, class: 'adm-input' },
      optionsOf(def, ctx).map((o) => h('option', { value: o.value }, o.label)),
    );
    el.value = obj[key] ?? '';
    el.addEventListener('change', () => set(el.value));
    return el;
  }

  if (type === 'number') {
    const el = h('input', { id, class: 'adm-input', type: 'number', step: def.step || 'any', min: def.min, max: def.max, placeholder: def.placeholder || '' });
    el.value = obj[key] ?? '';
    el.addEventListener('input', () => {
      const raw = el.value.trim();
      set(raw === '' ? '' : Number(raw));
    });
    return el;
  }

  if (type === 'image') {
    const input = h('input', { id, class: 'adm-input', type: 'text', placeholder: 'img/nama-berkas.webp', spellcheck: 'false', autocomplete: 'off' });
    const thumb = h('div', { class: 'adm-img-thumb' });
    const miss = () => h('span', { class: 'adm-img-thumb__miss' }, 'Gambar belum ada di repositori');
    const refresh = () => {
      const value = String(obj[key] || '').trim();
      thumb.replaceChildren();
      thumb.classList.toggle('is-empty', !value);
      if (!value) return;
      const img = h('img', { alt: '', loading: 'lazy' });
      thumb.append(img);
      const fromRepo = () => {
        // Path publik gagal (gambar baru diunggah, belum terbit): ambil dari repositori.
        Promise.resolve(ctx.resolveImage ? ctx.resolveImage(value, { repo: true }) : '').then((url) => {
          if (url) img.src = url;
          else img.replaceWith(miss());
        });
      };
      img.addEventListener('error', () => {
        if (img.dataset.retried) {
          img.replaceWith(miss());
          return;
        }
        img.dataset.retried = '1';
        fromRepo();
      });
      Promise.resolve(ctx.resolveImage ? ctx.resolveImage(value) : '').then((url) => {
        if (url) img.src = url;
        else fromRepo();
      });
    };
    input.value = obj[key] ?? '';
    input.addEventListener('input', () => {
      obj[key] = input.value;
      refresh();
      set(input.value);
    });
    const actions = h(
      'div',
      { class: 'adm-img__actions' },
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--ghost adm-btn--sm',
          onclick: () => {
            if (!ctx.pickImage) return;
            ctx.pickImage((path) => {
              obj[key] = path;
              input.value = path;
              refresh();
              set(path);
            });
          },
        },
        icon('image', 16),
        'Pilih dari media',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--ghost adm-btn--sm',
          onclick: () => {
            obj[key] = '';
            input.value = '';
            refresh();
            set('');
          },
        },
        'Kosongkan',
      ),
    );
    refresh();
    return h('div', { class: 'adm-img' }, thumb, h('div', { class: 'adm-img__body' }, input, actions));
  }

  const el = h('input', {
    id,
    class: 'adm-input',
    type: type === 'url' ? 'url' : type === 'date' ? 'date' : 'text',
    placeholder: def.placeholder || '',
    spellcheck: 'false',
    autocomplete: 'off',
  });
  el.value = obj[key] ?? '';
  el.addEventListener('input', () => set(el.value));
  return el;
}

function itemTitle(def, item, index) {
  const base = `${def.itemLabel || 'Item'} ${index + 1}`;
  const extra = def.itemTitle && item && item[def.itemTitle] ? ` — ${String(item[def.itemTitle]).trim()}` : '';
  return `${base}${extra}`;
}

/** Daftar berulang (bisa berupa objek dengan `fields` atau nilai skalar `itemType`). */
export function renderList(def, obj, key, ctx) {
  const items = Array.isArray(obj[key]) ? obj[key] : (obj[key] = []);
  const wrap = h('div', { class: 'adm-list' });
  const render = () => {
    wrap.replaceChildren();
    items.forEach((item, i) => {
      const title = h('span', { class: 'adm-list__title' }, itemTitle(def, item, i));
      const tools = h(
        'div',
        { class: 'adm-list__tools' },
        h(
          'button',
          {
            type: 'button',
            class: 'adm-icon-btn',
            title: 'Naikkan',
            'aria-label': `Naikkan ${def.itemLabel || 'item'} ${i + 1}`,
            disabled: i === 0,
            onclick: () => {
              [items[i - 1], items[i]] = [items[i], items[i - 1]];
              render();
              if (ctx.onChange) ctx.onChange(def);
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
            'aria-label': `Turunkan ${def.itemLabel || 'item'} ${i + 1}`,
            disabled: i === items.length - 1,
            onclick: () => {
              [items[i + 1], items[i]] = [items[i], items[i + 1]];
              render();
              if (ctx.onChange) ctx.onChange(def);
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
            'aria-label': `Hapus ${def.itemLabel || 'item'} ${i + 1}`,
            onclick: () => {
              items.splice(i, 1);
              render();
              if (ctx.onChange) ctx.onChange(def);
            },
          },
          icon('trash', 16),
        ),
      );
      const body = h('div', { class: `adm-list__body${def.layout === 'row' ? ' adm-list__body--row' : ''}` });
      if (def.itemType) {
        const id = nextId();
        const input =
          def.itemType === 'textarea'
            ? h('textarea', { id, class: 'adm-input', rows: def.rows || 2 })
            : h('input', { id, class: 'adm-input', type: def.itemType === 'url' ? 'url' : 'text' });
        input.value = item ?? '';
        input.addEventListener('input', () => {
          items[i] = input.value;
          if (ctx.onChange) ctx.onChange(def, input.value);
        });
        body.append(h('div', { class: 'adm-field' }, h('label', { class: 'adm-label', for: id }, def.itemLabel || 'Item'), input));
      } else {
        body.append(renderFields(def.fields, item, ctx));
      }
      body.addEventListener('input', () => {
        title.textContent = itemTitle(def, item, i);
      });
      wrap.append(h('div', { class: 'adm-list__item' }, h('div', { class: 'adm-list__head' }, title, tools), body));
    });
    wrap.append(
      h(
        'button',
        {
          type: 'button',
          class: 'adm-btn adm-btn--ghost adm-btn--sm adm-list__add',
          onclick: () => {
            items.push(makeItem(def));
            render();
            if (ctx.onChange) ctx.onChange(def);
          },
        },
        icon('plus', 16),
        def.addLabel || 'Tambah',
      ),
    );
  };
  render();
  return h(
    'div',
    { class: `adm-field adm-field--list${def.wide ? ' adm-field--wide' : ''}`, dataset: { key } },
    def.label ? h('p', { class: 'adm-label' }, def.label) : null,
    def.hint ? h('p', { class: 'adm-hint' }, def.hint) : null,
    wrap,
  );
}

/** Satu field sesuai skema. */
export function renderField(def, obj, key, ctx) {
  const type = def.type || 'text';

  if (type === 'group') {
    const target = obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key]) ? obj[key] : (obj[key] = {});
    const fs = h('fieldset', { class: `adm-group${def.wide ? ' adm-field--wide' : ''}` });
    if (def.label) fs.append(h('legend', { class: 'adm-group__legend' }, def.label));
    if (def.hint) fs.append(h('p', { class: 'adm-hint' }, def.hint));
    fs.append(h('div', { class: 'adm-grid' }, renderFields(def.fields, target, ctx)));
    return fs;
  }

  if (type === 'list') return renderList(def, obj, key, ctx);

  if (type === 'checkbox') {
    const id = nextId();
    const input = h('input', { type: 'checkbox', id, class: 'adm-check' });
    input.checked = Boolean(obj[key]);
    input.addEventListener('change', () => {
      obj[key] = input.checked;
      if (ctx.onChange) ctx.onChange(def, input.checked);
    });
    return h(
      'div',
      { class: `adm-field adm-field--check${def.wide ? ' adm-field--wide' : ''}`, dataset: { key } },
      h('div', { class: 'adm-check-row' }, input, h('label', { for: id, class: 'adm-check-text' }, def.checkLabel || def.label)),
      def.hint ? h('p', { class: 'adm-hint' }, def.hint) : null,
    );
  }

  const id = nextId();
  return h(
    'div',
    { class: `adm-field adm-field--${type}${def.wide ? ' adm-field--wide' : ''}`, dataset: { key } },
    h('label', { class: 'adm-label', for: id }, def.label, def.required ? h('span', { class: 'adm-req', 'aria-hidden': 'true' }, ' *') : null),
    buildControl(def, obj, key, id, ctx),
    def.hint ? h('p', { class: 'adm-hint' }, def.hint) : null,
  );
}

/** Semua field dalam grid. */
export function renderFields(defs, obj, ctx) {
  const frag = document.createDocumentFragment();
  for (const def of defs || []) {
    if (!def || !def.key) continue;
    frag.append(renderField(def, obj, def.key, ctx));
  }
  return frag;
}
