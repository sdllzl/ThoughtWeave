// Document schema helpers: normalization, traversal, clipboard-safe cloning.
import { uid, normalizeHex, clamp } from './util.js';
import { THEME_MAP, DEFAULT_THEME } from './themes.js';
import { LAYOUT_IDS } from './catalog.js';
import { MARKER_MAP } from './markers.js';

export const DOC_FORMAT = 'thoughtweave';
export const DOC_VERSION = 1;

const STYLE_KEYS = ['shape', 'fill', 'color', 'fontSize', 'bold', 'italic'];
const VALID_SHAPES = ['rounded', 'pill', 'rect', 'underline', 'plain'];

function cleanText(v) {
  return String(v ?? '').replace(/\r\n?/g, '\n');
}

export function cleanStyle(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  if (VALID_SHAPES.includes(raw.shape)) out.shape = raw.shape;
  if (raw.fill && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(raw.fill))) out.fill = normalizeHex(raw.fill);
  if (raw.color && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(raw.color))) out.color = normalizeHex(raw.color);
  if (Number.isFinite(Number(raw.fontSize))) out.fontSize = clamp(Math.round(Number(raw.fontSize)), 11, 44);
  if (typeof raw.bold === 'boolean') out.bold = raw.bold;
  if (typeof raw.italic === 'boolean') out.italic = raw.italic;
  return Object.keys(out).length ? out : undefined;
}

export function normalizeNode(raw, depth = 0, seen = new Set()) {
  if (!raw || typeof raw !== 'object') raw = { text: '主题' };
  let id = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(raw.id) ? raw.id : uid('n');
  if (seen.has(id)) id = uid('n');
  seen.add(id);
  const node = {
    id,
    text: cleanText(raw.text ?? raw.title ?? ''),
    children: [],
  };
  if (raw.note != null && String(raw.note) !== '') node.note = cleanText(raw.note).slice(0, 8000);
  if (Array.isArray(raw.markers)) {
    const ms = [...new Set(raw.markers.filter((m) => MARKER_MAP[m]))];
    if (ms.length) node.markers = ms;
  }
  if (typeof raw.href === 'string' && raw.href.trim()) node.href = raw.href.trim().slice(0, 2000);
  if (raw.collapsed === true) node.collapsed = true;
  if (raw.offset && Number.isFinite(Number(raw.offset.x)) && Number.isFinite(Number(raw.offset.y))) {
    const x = Math.round(Number(raw.offset.x) * 100) / 100;
    const y = Math.round(Number(raw.offset.y) * 100) / 100;
    if (x !== 0 || y !== 0) node.offset = { x, y };
  }
  const style = cleanStyle(raw.style);
  if (style) node.style = style;
  if (Array.isArray(raw.children)) {
    for (const c of raw.children) {
      if (c && typeof c === 'object') node.children.push(normalizeNode(c, depth + 1, seen));
    }
  }
  return node;
}

export function normalizeDoc(raw) {
  if (!raw || typeof raw !== 'object' || !raw.root || typeof raw.root !== 'object') {
    throw new Error('文件内容不是有效的思维导图。');
  }
  const now = Date.now();
  const seen = new Set();
  const root = normalizeNode(raw.root, 0, seen);
  if (!root.text) root.text = '中心主题';
  const doc = {
    format: DOC_FORMAT,
    version: DOC_VERSION,
    id: typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(raw.id) ? raw.id : uid('d'),
    title: String(raw.title || root.text || '未命名导图').slice(0, 200),
    titleAuto: raw.titleAuto === true,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
    rev: Number(raw.rev) || 0,
    theme: THEME_MAP[raw.theme] ? raw.theme : DEFAULT_THEME,
    layout: LAYOUT_IDS.includes(raw.layout) ? raw.layout : 'mindmap',
    line: ['auto', 'curve', 'straight', 'elbow'].includes(raw.line) ? raw.line : 'auto',
    density: [0.82, 1, 1.22].includes(Number(raw.density)) ? Number(raw.density) : 1,
    root,
    relationships: [],
  };
  if (Array.isArray(raw.relationships)) {
    const ids = new Set();
    const allIds = new Set();
    walk(root, (n) => allIds.add(n.id));
    for (const r of raw.relationships) {
      if (!r || !allIds.has(r.from) || !allIds.has(r.to) || r.from === r.to) continue;
      let rid = typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(r.id) ? r.id : uid('r');
      if (ids.has(rid)) rid = uid('r');
      ids.add(rid);
      doc.relationships.push({
        id: rid,
        from: r.from,
        to: r.to,
        label: String(r.label || '').slice(0, 80),
        color: r.color && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(r.color)) ? normalizeHex(r.color) : null,
        curve: r.curve === -1 ? -1 : 1,
      });
    }
  }
  return doc;
}

/** Depth-first walk. branchIndex = index of the top-level ancestor (0 for root). */
export function walk(node, fn, parent = null, depth = 0, branchIndex = 0) {
  if (!node) return;
  fn(node, parent, depth, branchIndex);
  const kids = node.children || [];
  for (let i = 0; i < kids.length; i++) {
    walk(kids[i], fn, node, depth + 1, depth === 0 ? i : branchIndex);
  }
}

export function findNode(root, id) {
  if (!root || !id) return null;
  if (root.id === id) return root;
  const stack = [...(root.children || [])];
  while (stack.length) {
    const n = stack.pop();
    if (n.id === id) return n;
    if (n.children && n.children.length) stack.push(...n.children);
  }
  return null;
}

export function findParent(root, id) {
  if (!root || root.id === id) return null;
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    for (const c of n.children || []) {
      if (c.id === id) return n;
      stack.push(c);
    }
  }
  return null;
}

export function countDescendants(node) {
  if (!node) return 0;
  let c = 0;
  for (const ch of node.children || []) c += 1 + countDescendants(ch);
  return c;
}

export function countNodes(root) {
  return 1 + countDescendants(root);
}

export function isDescendant(root, ancestorId, targetId) {
  const anc = findNode(root, ancestorId);
  if (!anc) return false;
  return !!findNode(anc, targetId);
}

/** Clone a subtree with brand new ids (used for copy/paste). */
export function cloneSubtree(node) {
  const copy = normalizeNode(node);
  const renew = (n) => {
    n.id = uid('n');
    for (const c of n.children) renew(c);
  };
  renew(copy);
  return copy;
}

/** Deep clone an existing subtree preserving ids (native paste of full doc snapshots not needed). */
export function cloneKeep(node) {
  return JSON.parse(JSON.stringify(node));
}

export function plainOutline(node, indent = 0, lines = []) {
  lines.push('  '.repeat(indent) + '- ' + (node.text || '').replace(/\n/g, ' '));
  for (const c of node.children || []) plainOutline(c, indent + 1, lines);
  return lines;
}

export function escapeDoc(raw) {
  return normalizeDoc(raw);
}
