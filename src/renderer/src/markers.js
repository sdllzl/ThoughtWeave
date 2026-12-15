// Topic markers: definitions + HTML/SVG renderers.
import { ic, iconInner } from './icons.js';
import { mix, normalizeHex } from './util.js';

export const MARKER_GROUPS = [
  { id: 'priority', name: '优先级' },
  { id: 'progress', name: '进度' },
  { id: 'symbol', name: '标记' },
];

export const MARKERS = [
  { id: 'priority-1', group: 'priority', name: '优先级 1 · 最高', kind: 'priority', n: 1, color: '#E0484E' },
  { id: 'priority-2', group: 'priority', name: '优先级 2 · 高', kind: 'priority', n: 2, color: '#E8743B' },
  { id: 'priority-3', group: 'priority', name: '优先级 3 · 中', kind: 'priority', n: 3, color: '#D9A21B' },
  { id: 'priority-4', group: 'priority', name: '优先级 4 · 低', kind: 'priority', n: 4, color: '#3D82D9' },
  { id: 'priority-5', group: 'priority', name: '优先级 5 · 最低', kind: 'priority', n: 5, color: '#8C96A6' },
  { id: 'progress-25', group: 'progress', name: '进度 25%', kind: 'progress', value: 25, color: '#3D82D9' },
  { id: 'progress-50', group: 'progress', name: '进度 50%', kind: 'progress', value: 50, color: '#2F9C8F' },
  { id: 'progress-75', group: 'progress', name: '进度 75%', kind: 'progress', value: 75, color: '#D9952B' },
  { id: 'progress-100', group: 'progress', name: '进度 100%', kind: 'progress', value: 100, color: '#2E9B6B' },
  { id: 'star', group: 'symbol', name: '星标', kind: 'icon', icon: 'Star', color: '#E2A01F' },
  { id: 'flag', group: 'symbol', name: '重点', kind: 'icon', icon: 'Flag', color: '#E0603A' },
  { id: 'question', group: 'symbol', name: '疑问', kind: 'icon', icon: 'CircleHelp', color: '#3B7DD8' },
  { id: 'idea', group: 'symbol', name: '灵感', kind: 'icon', icon: 'Lightbulb', color: '#D79A1E' },
  { id: 'check', group: 'symbol', name: '已完成', kind: 'icon', icon: 'CircleCheck', color: '#2E9B72' },
  { id: 'warning', group: 'symbol', name: '风险', kind: 'icon', icon: 'TriangleAlert', color: '#E0782F' },
  { id: 'heart', group: 'symbol', name: '心动', kind: 'icon', icon: 'Heart', color: '#D9537A' },
];

export const MARKER_MAP = Object.fromEntries(MARKERS.map((m) => [m.id, m]));

export function getMarker(id) {
  return MARKER_MAP[id] || null;
}

export function markerHtml(id) {
  const m = getMarker(id);
  if (!m) return '';
  const tip = ` data-tip="${m.name}"`;
  if (m.kind === 'priority') {
    return `<span class="mk mk-priority" style="--mk:${m.color}"${tip}><b>${m.n}</b></span>`;
  }
  if (m.kind === 'progress') {
    const r = 5.2;
    const c = 2 * Math.PI * r;
    const dash = (c * m.value) / 100;
    return `<span class="mk mk-progress" style="--mk:${m.color}"${tip}><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2.2"/><circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 8 8)"/></svg></span>`;
  }
  return `<span class="mk mk-icon" style="--mk:${m.color}"${tip}>${ic(m.icon, 'mk-ic')}</span>`;
}

/** Marker geometry for standalone SVG export. Returns an SVG group string anchored at (x, y) as the left-center. */
export function markerSvg(id, x, y) {
  const m = getMarker(id);
  if (!m) return '';
  const cy = y;
  if (m.kind === 'priority') {
    return `<g transform="translate(${x + 8},${cy})"><circle r="7.6" fill="${m.color}"/><text x="0" y="3.3" text-anchor="middle" font-family="Manrope,Segoe UI,Arial,sans-serif" font-size="10" font-weight="800" fill="#FFFFFF">${m.n}</text></g>`;
  }
  if (m.kind === 'progress') {
    const r = 5.4;
    const c = 2 * Math.PI * r;
    const dash = (c * m.value) / 100;
    return `<g transform="translate(${x + 8},${cy})"><circle r="${r}" fill="none" stroke="${m.color}" stroke-opacity="0.25" stroke-width="2.4"/><circle r="${r}" fill="none" stroke="${m.color}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90)"/></g>`;
  }
  return `<g transform="translate(${x + 1},${cy - 7}) scale(0.6)" fill="none" stroke="${m.color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${iconInner(m.icon)}</g>`;
}

export function markerWidth(id) {
  const m = getMarker(id);
  return m ? 19 : 0;
}

/** Simple marker line used when converting to plain-text formats. */
export function markerPlain(id) {
  const m = getMarker(id);
  if (!m) return '';
  if (m.kind === 'priority') return `[P${m.n}]`;
  if (m.kind === 'progress') return `[${m.value}%]`;
  const map = { star: '★', flag: '⚑', question: '[?]', idea: '[!]', check: '[✓]', warning: '[!]', heart: '♥' };
  return map[id] || '';
}
