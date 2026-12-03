// Grafik data — HTML/CSS (teks tetap terbaca di layar kecil) + SVG untuk garis.
// Dipakai bersama oleh build dan dashboard admin (pratinjau langsung).

import { esc, formatNumber } from './text.js';

function displayValue(item, unit) {
  const custom = String(item.display ?? '').trim();
  if (custom) return custom;
  const n = Number(item.value) || 0;
  const text = formatNumber(n, Math.abs(n) < 1 && n !== 0 ? 3 : 2);
  return unit ? `${text}${unit}` : text;
}

function barPlot(items) {
  const max = Math.max(...items.map((i) => i.value), 0) || 1;
  const last = items.length - 1;
  const cols = items
    .map((item, i) => {
      const h = Math.max(2, (item.value / max) * 100);
      const accent = i === last ? ' chart__bar--accent' : '';
      return `<div class="chart__col">
        <span class="chart__value">${esc(item.display)}</span>
        <span class="chart__bar-wrap"><span class="chart__bar${accent}" style="--h:${h.toFixed(2)}%"></span></span>
        <span class="chart__label">${esc(item.label)}</span>
      </div>`;
    })
    .join('');
  return `<div class="chart__plot chart__plot--bar"><div class="chart__cols">${cols}</div></div>`;
}

function linePlot(items) {
  const values = items.map((i) => i.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || Math.abs(max) * 0.1 || 1;
  const pad = range * 0.5;
  const low = min - pad;
  const high = max + pad;
  const n = items.length;
  const points = items.map((item, i) => {
    const x = ((i + 0.5) / n) * 100;
    const y = 14 + (1 - (item.value - low) / (high - low)) * 72;
    return { ...item, x, y, accent: i === n - 1 };
  });
  const poly = points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  const dots = points
    .map(
      (p) => `<span class="chart__point${p.accent ? ' chart__point--accent' : ''}" style="--x:${p.x.toFixed(2)}%;--y:${p.y.toFixed(2)}%">
        <span class="chart__value">${esc(p.display)}</span>
      </span>`,
    )
    .join('');
  const labels = items.map((item) => `<span class="chart__label">${esc(item.label)}</span>`).join('');
  const line = n > 1 ? `<polyline class="chart__line-path" points="${poly}" />` : '';
  return `<div class="chart__plot chart__plot--line">
    <div class="chart__line-area">
      <svg class="chart__line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">${line}</svg>
      ${dots}
    </div>
    <div class="chart__labels">${labels}</div>
  </div>`;
}

function numberPlot(items) {
  const first = items[0];
  if (!first) return '';
  return `<div class="chart__plot chart__plot--number">
    <p class="chart__big">${esc(first.display)}</p>
    <p class="chart__big-label">${esc(first.label)}</p>
  </div>`;
}

/** Ringkasan teks grafik untuk pembaca layar. */
export function chartSummary(chart) {
  if (!chart) return '';
  const items = (chart.series ?? []).filter((s) => s && String(s.label ?? '').trim() !== '');
  const parts = items.map((s) => `${s.label}: ${displayValue(s, chart.unit)}`);
  return `${chart.title || 'Grafik'}. ${parts.join('; ')}.`;
}

/**
 * Render grafik menjadi HTML.
 * @param {object} chart - { type, title, unit, series:[{label,value,display}], source }
 */
export function renderChart(chart, { className = '' } = {}) {
  if (!chart || !Array.isArray(chart.series)) return '';
  const type = ['bar', 'line', 'number'].includes(chart.type) ? chart.type : 'bar';
  const items = chart.series
    .filter((s) => s && String(s.label ?? '').trim() !== '')
    .map((s) => ({ label: String(s.label), value: Number(s.value) || 0, display: displayValue(s, chart.unit) }));
  if (!items.length) return '';
  const plot = type === 'number' ? numberPlot(items) : type === 'line' ? linePlot(items) : barPlot(items);
  const values = items.map((i) => i.value);
  const truncated = type === 'line' && Math.min(...values) > 0;
  const rawSource = String(chart.source ?? '').trim();
  const source = rawSource && !/^sumber\b/i.test(rawSource) ? `Sumber: ${rawSource}` : rawSource;
  const cls = `chart chart--${type}${className ? ` ${className}` : ''}`;
  return `<figure class="${cls}">
    ${chart.title ? `<figcaption class="chart__title">${esc(chart.title)}</figcaption>` : ''}
    <div role="img" aria-label="${esc(chartSummary(chart))}">${plot}</div>
    ${truncated ? '<p class="chart__note">Sumbu vertikal tidak dimulai dari 0.</p>' : ''}
    ${source ? `<p class="chart__source">${esc(source)}</p>` : ''}
  </figure>`;
}
