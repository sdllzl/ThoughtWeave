// Layout engine + visual resolver + text measurement.
// All coordinates are in "world space"; every node is positioned by its visual center (x, y).

import { getTheme } from './themes.js';
import { mix, readableOn, clamp } from './util.js';
import { LAYOUT_MAP } from './catalog.js';

export const FONT_SANS =
  '"Manrope Variable", "Segoe UI Variable Text", "Microsoft YaHei UI", "PingFang SC", "Noto Sans SC", sans-serif';
export const FONT_SERIF =
  '"Newsreader Variable", "Noto Serif SC", "Source Han Serif SC", "SimSun", "Songti SC", serif';

const VERTICAL_LAYOUTS = new Set(['org-down', 'org-up', 'tree']);

// ---------------------------------------------------------------------------
// Visual resolver
// ---------------------------------------------------------------------------
export function branchColor(theme, branchIndex) {
  const p = theme.palette;
  const i = ((Math.round(branchIndex) % p.length) + p.length) % p.length;
  return p[i];
}

export function resolveShape(theme, layout, depth) {
  if (depth === 0) return 'rounded';
  if (layout === 'brace') return 'plain';
  if (theme.shape === 'underline') return 'underline';
  if (layout === 'radial') return theme.shape === 'rounded' ? 'pill' : theme.shape;
  if (layout === 'timeline') return depth === 1 ? 'rounded' : 'rounded';
  if (depth === 1) return theme.shape;
  return theme.shape === 'pill' ? 'rounded' : 'rounded';
}

function nonCardShape(shape, visuals) {
  return shape === 'underline' || shape === 'plain';
}

function applyShapeGeometry(v, shape, depth) {
  v.shape = shape;
  v.underline = shape === 'underline';
  if (shape === 'pill') v.radius = depth === 0 ? 30 : 999;
  else if (shape === 'rounded') v.radius = depth === 0 ? 18 : depth === 1 ? 13 : 10;
  else if (shape === 'rect') v.radius = depth === 0 ? 8 : 4;
  else v.radius = 0;
  if (nonCardShape(shape, v)) {
    v.paddingX = 9;
    v.paddingY = 5;
  }
}

function branchTint(v, theme, color, { solid = false } = {}) {
  const useSolid = solid || theme.branch === 'solid';
  if (useSolid) {
    v.fill = color;
    v.color = readableOn(color);
    v.border = color;
    v.borderWidth = 0;
    v.shadow = true;
  } else if (theme.mode === 'dark') {
    v.fill = mix(color, theme.bg, 0.78);
    v.border = mix(color, theme.bg, 0.5);
    v.color = mix(color, '#ffffff', 0.54);
    v.borderWidth = 1;
    v.shadow = false;
  } else {
    v.fill = mix(color, '#ffffff', 0.86);
    v.border = mix(color, '#ffffff', 0.6);
    v.color = mix(color, '#181512', 0.34);
    v.borderWidth = 1;
    v.shadow = false;
  }
}

function branchText(theme, color) {
  return theme.mode === 'dark' ? mix(color, '#ffffff', 0.42) : mix(color, '#161310', 0.3);
}

export function getNodeVisual(doc, node, depth, branchIndex, layoutId, themeOverride) {
  const theme = themeOverride || getTheme(doc.theme);
  const layout = layoutId || doc.layout || 'mindmap';
  const color = branchColor(theme, branchIndex);
  const st = (node && node.style) || {};
  const autoShape = resolveShape(theme, layout, depth);
  const shape = st.shape || autoShape;

  const v = {
    shape,
    depth,
    branchIndex,
    lineColor: color,
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: 500,
    fontStyle: 'normal',
    paddingX: 12,
    paddingY: 7,
    radius: 10,
    color: theme.text,
    fill: 'transparent',
    border: 'transparent',
    borderWidth: 0,
    shadow: false,
    underline: false,
    textAlign: 'center',
  };

  if (depth === 0) {
    v.fontSize = 22;
    v.fontWeight = 700;
    v.fontFamily = theme.rootFont === 'serif' ? FONT_SERIF : FONT_SANS;
    v.paddingX = 24;
    v.paddingY = 13;
    applyShapeGeometry(v, shape, 0);
    if (nonCardShape(shape, v)) {
      v.color = theme.text;
    } else {
      v.fill = theme.rootFill;
      v.color = theme.rootText;
      v.border = theme.rootFill;
      v.borderWidth = 0;
      v.shadow = true;
    }
  } else if (nonCardShape(shape, v)) {
    applyShapeGeometry(v, shape, depth);
    v.fontSize = depth === 1 ? 15 : 14;
    v.fontWeight = depth === 1 ? 700 : 500;
    v.textAlign = 'left';
    v.color = depth === 1 && layout === 'brace' ? branchText(theme, color) : depth === 1 && shape === 'underline' && theme.shape === 'underline' ? branchText(theme, color) : depth === 1 ? branchText(theme, color) : theme.text;
  } else {
    v.fontSize = depth === 1 ? 15 : 14;
    v.fontWeight = depth === 1 ? 700 : 500;
    v.paddingX = depth === 1 ? 16 : 12;
    v.paddingY = depth === 1 ? 8 : 7;
    applyShapeGeometry(v, shape, depth);
    if (layout === 'radial' && depth >= 2) {
      branchTint(v, theme, color);
    } else if (depth === 1) {
      if (layout === 'timeline') {
        // Milestones read best as confident solid chips.
        branchTint(v, theme, color, { solid: true });
        if (shape === 'rounded') v.radius = 14;
      } else {
        branchTint(v, theme, color);
      }
    } else {
      v.fill = theme.surface;
      v.color = theme.text;
      v.border = theme.mode === 'dark' ? mix(color, theme.surface, 0.58) : mix(color, theme.surface, 0.68);
      v.borderWidth = 1;
      v.shadow = false;
    }
  }

  // ---- per-node style overrides -------------------------------------------
  if (st.fill) {
    if (nonCardShape(v.shape, v)) {
      // A fill only makes sense on a card: promote the shape automatically.
      const promoted = 'rounded';
      applyShapeGeometry(v, promoted, depth);
      v.fontSize = depth === 0 ? 22 : depth === 1 ? 15 : 14;
      v.fontWeight = depth === 0 ? 700 : depth === 1 ? 700 : 500;
      v.paddingX = depth === 0 ? 22 : depth === 1 ? 14 : 12;
      v.paddingY = depth === 0 ? 12 : depth === 1 ? 8 : 7;
      v.textAlign = 'center';
    }
    v.fill = st.fill;
    v.border = st.fill;
    v.borderWidth = 0;
    v.shadow = false;
    v.color = depth === 0 ? readableOn(st.fill) : readableOn(st.fill);
  }
  if (st.color) v.color = st.color;
  if (st.fontSize) v.fontSize = clamp(Number(st.fontSize), 11, 44);
  if (typeof st.bold === 'boolean') v.fontWeight = st.bold ? 800 : 500;
  if (st.italic) v.fontStyle = 'italic';
  if (st.fill) v.lineColor = st.fill;
  return v;
}

// ---------------------------------------------------------------------------
// Text measurement
// ---------------------------------------------------------------------------
let _ctx = null;
const wrapCache = new Map();

function ctx2d() {
  if (!_ctx) {
    const c = document.createElement('canvas');
    _ctx = c.getContext('2d');
  }
  return _ctx;
}

export function clearMeasureCache() {
  wrapCache.clear();
}

function fontKey(v) {
  return `${v.fontStyle} ${v.fontWeight} ${v.fontSize}px ${v.fontFamily}`;
}

function tokenize(para) {
  if (!para) return [];
  return para.match(/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]|[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]+|\s+/g) || [];
}

function wrapParagraph(para, maxW, font) {
  const c = ctx2d();
  c.font = font;
  const measure = (s) => c.measureText(s).width;
  const tokens = tokenize(para);
  const lines = [];
  let line = '';
  for (const tok of tokens) {
    if (line === '' && /^\s+$/.test(tok)) continue;
    if (measure(line + tok) <= maxW) {
      line += tok;
      continue;
    }
    if (/^\s+$/.test(tok)) {
      lines.push(line.replace(/\s+$/, ''));
      line = '';
      continue;
    }
    if (line.trim() !== '') {
      lines.push(line.replace(/\s+$/, ''));
      line = '';
    }
    if (measure(tok) <= maxW) {
      line = tok;
    } else {
      // Break an over-long token (long URL, unspaced CJK run, ...) character by character.
      let cur = '';
      for (const ch of Array.from(tok)) {
        if (cur && measure(cur + ch) > maxW) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      line = cur;
    }
  }
  lines.push(line.replace(/\s+$/, ''));
  return lines.length ? lines : [''];
}

function wrapText(text, maxW, font) {
  const c = ctx2d();
  c.font = font;
  const paras = String(text ?? '').split('\n');
  const lines = [];
  for (const para of paras) {
    const wrapped = wrapParagraph(para, maxW, font);
    for (const l of wrapped) lines.push(l);
  }
  let maxLineW = 0;
  for (const l of lines) maxLineW = Math.max(maxLineW, c.measureText(l).width);
  if (!maxLineW) maxLineW = c.measureText('中').width * 0.9;
  return { lines, maxLineW };
}

export function measureNode(node, visual, depth) {
  const markers = depth === 0 ? [] : node.markers || [];
  const markerW = markers.length * 19;
  const maxW = depth === 0 ? 300 : depth === 1 ? 236 : 214;
  const padX = visual.paddingX;
  const padY = visual.paddingY;
  const maxTextW = Math.max(36, maxW - markerW - padX * 2);
  const font = fontKey(visual);
  const text = node.text ?? '';
  const key = `${font}|${maxTextW}|${text}`;
  let wrapped = wrapCache.get(key);
  if (!wrapped) {
    wrapped = wrapText(text, maxTextW, font);
    if (wrapCache.size > 2500) wrapCache.clear();
    wrapCache.set(key, wrapped);
  }
  const contentW = wrapped.maxLineW + markerW;
  const minW = depth === 0 ? 108 : depth === 1 ? 62 : 44;
  const w = Math.max(minW, Math.ceil(contentW + padX * 2));
  const lineH = Math.ceil(visual.fontSize * (depth === 0 ? 1.34 : 1.42));
  const h = Math.ceil(wrapped.lines.length * lineH + padY * 2);
  return { w, h, lines: wrapped.lines, lineH, markerW, textW: wrapped.maxLineW };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function rectBoundaryPoint(p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  if (dx === 0 && dy === 0) return { x: p.x, y: p.y };
  const sx = dx === 0 ? Infinity : p.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : p.h / 2 / Math.abs(dy);
  const t = Math.min(sx, sy);
  return { x: p.x + dx * t, y: p.y + dy * t };
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function curveH(x1, y1, x2, y2) {
  const mid = x1 + (x2 - x1) * 0.5;
  return `M ${fmt(x1)} ${fmt(y1)} C ${fmt(mid)} ${fmt(y1)}, ${fmt(mid)} ${fmt(y2)}, ${fmt(x2)} ${fmt(y2)}`;
}

function curveV(x1, y1, x2, y2) {
  const mid = y1 + (y2 - y1) * 0.5;
  return `M ${fmt(x1)} ${fmt(y1)} C ${fmt(x1)} ${fmt(mid)}, ${fmt(x2)} ${fmt(mid)}, ${fmt(x2)} ${fmt(y2)}`;
}

function elbowH(x1, y1, x2, y2) {
  const mid = x1 + (x2 - x1) * 0.5;
  return `M ${fmt(x1)} ${fmt(y1)} H ${fmt(mid)} V ${fmt(y2)} H ${fmt(x2)}`;
}

function elbowV(x1, y1, x2, y2) {
  const mid = y1 + (y2 - y1) * 0.5;
  return `M ${fmt(x1)} ${fmt(y1)} V ${fmt(mid)} H ${fmt(x2)} V ${fmt(y2)}`;
}

function straight(x1, y1, x2, y2) {
  return `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
}

function radialEdgePath(parent, p) {
  const dx = p.x - parent.x;
  const dy = p.y - parent.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const a = rectBoundaryPoint(parent, p.x, p.y);
  const b = rectBoundaryPoint(p, parent.x, parent.y);
  const x1 = a.x + ux * 2;
  const y1 = a.y + uy * 2;
  const x2 = b.x - ux * 2;
  const y2 = b.y - uy * 2;
  const k = Math.max(24, dist * 0.34);
  return `M ${fmt(x1)} ${fmt(y1)} C ${fmt(x1 + ux * k)} ${fmt(y1 + uy * k)}, ${fmt(x2 - ux * k)} ${fmt(y2 - uy * k)}, ${fmt(x2)} ${fmt(y2)}`;
}

function bracePath(xs, xe, tipY, yTop, yBottom) {
  const span = Math.max(8, xe - xs);
  const spineX = xs + Math.min(24, Math.max(10, span * 0.42));
  const arm = (yT) => {
    const diff = yT - tipY;
    if (Math.abs(diff) < 1.5) {
      return `M ${fmt(xs)} ${fmt(tipY)} L ${fmt(spineX)} ${fmt(yT)} Q ${fmt(spineX)} ${fmt(yT)} ${fmt(xe)} ${fmt(yT)}`;
    }
    const sign = Math.sign(diff);
    const r = Math.min(16, Math.abs(diff) / 2);
    return `M ${fmt(xs)} ${fmt(tipY)} Q ${fmt(spineX)} ${fmt(tipY)} ${fmt(spineX)} ${fmt(tipY + sign * r)} L ${fmt(spineX)} ${fmt(yT - sign * r)} Q ${fmt(spineX)} ${fmt(yT)} ${fmt(xe)} ${fmt(yT)}`;
  };
  return `${arm(yTop)} ${arm(yBottom)}`;
}

// ---------------------------------------------------------------------------
// Relationship geometry (shared by canvas and SVG export)
// ---------------------------------------------------------------------------
export function relationshipGeometry(placed, rel) {
  const a = placed.get(rel.from);
  const b = placed.get(rel.to);
  if (!a || !b) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const bend = clamp(dist * 0.2, 26, 110) * (rel.curve === -1 ? -1 : 1);
  const pa = rectBoundaryPoint(a, b.x, b.y);
  const pb = rectBoundaryPoint(b, a.x, a.y);
  const sx = pa.x + ux * 7;
  const sy = pa.y + uy * 7;
  const ex = pb.x - ux * 7;
  const ey = pb.y - uy * 7;
  const c1x = sx + dx * 0.28 + nx * bend;
  const c1y = sy + dy * 0.28 + ny * bend;
  const c2x = sx + dx * 0.72 + nx * bend;
  const c2y = sy + dy * 0.72 + ny * bend;
  const d = `M ${fmt(sx)} ${fmt(sy)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(ex)} ${fmt(ey)}`;
  const midX = (sx + 3 * c1x + 3 * c2x + ex) / 8;
  const midY = (sy + 3 * c1y + 3 * c2y + ey) / 8;
  // Arrow head as an explicit triangle (robust in every SVG renderer).
  let tx = ex - c2x;
  let ty = ey - c2y;
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl;
  ty /= tl;
  const size = 9.5;
  const half = 4.6;
  const bx = ex - tx * size;
  const by = ey - ty * size;
  const ax1 = bx - ty * half;
  const ay1 = by + tx * half;
  const ax2 = bx + ty * half;
  const ay2 = by - tx * half;
  const lineD = `M ${fmt(sx)} ${fmt(sy)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(ex - tx * 5)} ${fmt(ey - ty * 5)}`;
  return {
    d,
    lineD,
    points: `${fmt(ex)},${fmt(ey)} ${fmt(ax1)},${fmt(ay1)} ${fmt(ax2)},${fmt(ay2)}`,
    midX,
    midY,
    sx,
    sy,
    ex,
    ey,
    c1x,
    c1y,
    c2x,
    c2y,
  };
}

// ---------------------------------------------------------------------------
// Layout engine
// ---------------------------------------------------------------------------
export function computeLayout(doc) {
  const theme = getTheme(doc.theme);
  const layout = LAYOUT_MAP[doc.layout] ? doc.layout : 'mindmap';
  const density = clamp(Number(doc.density) || 1, 0.75, 1.4);
  const root = doc.root;
  const placed = new Map();
  const metrics = new Map();

  function getM(node, depth, branchIndex) {
    let m = metrics.get(node.id);
    if (!m) {
      const visual = getNodeVisual(doc, node, depth, branchIndex, layout, theme);
      const size = measureNode(node, visual, depth);
      m = { ...size, visual, depth, branchIndex };
      metrics.set(node.id, m);
    }
    return m;
  }

  function mk(node, m, x, y, extra = {}) {
    return {
      id: node.id,
      x,
      y,
      w: m.w,
      h: m.h,
      lines: m.lines,
      lineH: m.lineH,
      markerW: m.markerW,
      textW: m.textW,
      depth: m.depth,
      branchIndex: m.branchIndex,
      visual: m.visual,
      parentId: extra.parentId ?? null,
      side: extra.side ?? 0,
      collapseDir: extra.collapseDir ?? 'right',
      ...extra,
    };
  }

  const rootM = getM(root, 0, 0);
  const rootKids = root.collapsed ? [] : root.children || [];

  const gapRootH = 64 * density;
  const gapChildH = (depth) => (depth === 0 ? 64 * density : depth === 1 ? 46 * density : 40 * density);
  const gapSiblingsV = (depth) => (depth === 0 ? 24 * density : 15 * density);

  // ---- horizontal trees (mindmap, logic, brace) ----------------------------
  function hSideHeight(node, depth, branchIndex) {
    const m = getM(node, depth, branchIndex);
    const kids = node.collapsed ? [] : node.children || [];
    if (!kids.length) return m.h;
    const gap = gapSiblingsV(depth);
    let sum = 0;
    for (const k of kids) sum += hSideHeight(k, depth + 1, branchIndex) + gap;
    return Math.max(m.h, sum - gap);
  }

  function placeHSide(node, dir, xEdge, top, blockH, depth, branchIndex, parentId) {
    const m = getM(node, depth, branchIndex);
    const kids = node.collapsed ? [] : node.children || [];
    const x = xEdge + dir * m.w / 2;
    const collapseDir = dir === 1 ? 'right' : 'left';
    if (!kids.length) {
      const y = top + blockH / 2;
      placed.set(node.id, mk(node, m, x, y, { parentId, side: dir, collapseDir }));
      return { y };
    }
    const gap = gapSiblingsV(depth);
    let childrenH = 0;
    for (const k of kids) childrenH += hSideHeight(k, depth + 1, branchIndex);
    childrenH += gap * (kids.length - 1);
    let cursor = top + (blockH - childrenH) / 2;
    const childEdge = x + dir * (m.w / 2 + gapChildH(depth));
    let firstY = null;
    let lastY = null;
    for (const k of kids) {
      const h = hSideHeight(k, depth + 1, branchIndex);
      const res = placeHSide(k, dir, childEdge, cursor, h, depth + 1, branchIndex, node.id);
      if (firstY === null) firstY = res.y;
      lastY = res.y;
      cursor += h + gap;
    }
    const y = (firstY + lastY) / 2;
    placed.set(node.id, mk(node, m, x, y, { parentId, side: dir, collapseDir }));
    return { y };
  }

  // ---- vertical trees (org, tree, timeline branches, fishbone branches) ----
  function vSubW(node, depth, branchIndex, opts) {
    const m = getM(node, depth, branchIndex);
    const kids = node.collapsed ? [] : node.children || [];
    if (!kids.length) return m.w;
    let sum = 0;
    for (const k of kids) sum += vSubW(k, depth + 1, branchIndex, opts) + opts.gapX;
    return Math.max(m.w, sum - opts.gapX);
  }

  function placeVSub(node, dir, depth, branchIndex, parentId, x, y, opts, target) {
    const m = getM(node, depth, branchIndex);
    const collapseDir = dir === 1 ? 'bottom' : 'top';
    target.set(node.id, mk(node, m, x, y, { parentId, side: dir, collapseDir, vdir: dir }));
    const kids = node.collapsed ? [] : node.children || [];
    if (!kids.length) return;
    const widths = kids.map((k) => vSubW(k, depth + 1, branchIndex, opts));
    const total = widths.reduce((a, b) => a + b, 0) + opts.gapX * (kids.length - 1);
    let cx = x - total / 2;
    const gapY = opts.gapY(depth);
    for (let i = 0; i < kids.length; i++) {
      const kid = kids[i];
      const km = getM(kid, depth + 1, branchIndex);
      const childY = y + dir * (m.h / 2 + gapY + km.h / 2);
      placeVSub(kid, dir, depth + 1, branchIndex, node.id, cx + widths[i] / 2, childY, opts, target);
      cx += widths[i] + opts.gapX;
    }
  }

  function boundsOf(map) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of map.values()) {
      minX = Math.min(minX, p.x - p.w / 2);
      maxX = Math.max(maxX, p.x + p.w / 2);
      minY = Math.min(minY, p.y - p.h / 2);
      maxY = Math.max(maxY, p.y + p.h / 2);
    }
    return { minX, minY, maxX, maxY };
  }

  // ---- dispatch -------------------------------------------------------------
  if (layout === 'mindmap') {
    placed.set(root.id, mk(root, rootM, 0, 0, { parentId: null, side: 0, collapseDir: 'right' }));
    const heights = rootKids.map((k, i) => hSideHeight(k, 1, i));
    const gapRootV = gapSiblingsV(0);
    const sides = [];
    const load = { 1: 0, [-1]: 0 };
    rootKids.forEach((k, i) => {
      const dir = load[1] <= load[-1] ? 1 : -1;
      sides.push(dir);
      load[dir] += heights[i] + gapRootV;
    });
    for (const dir of [1, -1]) {
      const total = Math.max(0, load[dir] - gapRootV);
      let top = -total / 2;
      const xEdge = dir * (rootM.w / 2 + gapRootH);
      rootKids.forEach((k, i) => {
        if (sides[i] !== dir) return;
        placeHSide(k, dir, xEdge, top, heights[i], 1, i, root.id);
        top += heights[i] + gapRootV;
      });
    }
  } else if (layout === 'logic-right' || layout === 'logic-left' || layout === 'brace') {
    const dir = layout === 'logic-left' ? -1 : 1;
    placed.set(root.id, mk(root, rootM, 0, 0, { parentId: null, side: 0, collapseDir: dir === 1 ? 'right' : 'left' }));
    const gap = gapSiblingsV(0);
    const heights = rootKids.map((k, i) => hSideHeight(k, 1, i));
    const total = heights.reduce((a, b) => a + b, 0) + gap * Math.max(0, rootKids.length - 1);
    let top = -total / 2;
    const xEdge = dir * (rootM.w / 2 + gapRootH);
    rootKids.forEach((k, i) => {
      placeHSide(k, dir, xEdge, top, heights[i], 1, i, root.id);
      top += heights[i] + gap;
    });
  } else if (VERTICAL_LAYOUTS.has(layout)) {
    const dir = layout === 'org-up' ? -1 : 1;
    const opts = {
      gapX: (layout === 'tree' ? 22 : 24) * density,
      gapY: (depth) => (layout === 'tree' ? (depth === 0 ? 58 : 46) : depth === 0 ? 66 : 56) * density,
    };
    placeVSub(root, dir, 0, 0, null, 0, 0, opts, placed);
  } else if (layout === 'timeline') {
    placed.set(root.id, mk(root, rootM, 0, 0, { parentId: null, side: 0, collapseDir: 'right' }));
    const opts = { gapX: 15 * density, gapY: () => 34 * density };
    const axisClear = 30 * density;
    let cursor = rootM.w / 2 + 70 * density;
    rootKids.forEach((kid, i) => {
      const side = i % 2 === 0 ? -1 : 1; // even = above the axis
      const local = new Map();
      placeVSub(kid, side, 1, i, null, 0, 0, opts, local);
      const b = boundsOf(local);
      const w = b.maxX - b.minX;
      const slotW = w + 36 * density;
      const xShift = cursor + slotW / 2 - (b.minX + b.maxX) / 2;
      const yShift = side === -1 ? -axisClear - b.maxY : axisClear - b.minY;
      for (const p of local.values()) {
        p.x += xShift;
        p.y += yShift;
        if (p.id === kid.id) {
          p.baseDotX = p.x;
          p.dotSide = side;
        }
        placed.set(p.id, p);
      }
      cursor += slotW;
    });
  } else if (layout === 'fishbone') {
    const opts = { gapX: 15 * density, gapY: () => 34 * density };
    const clear = 30 * density;
    const slant = 46 * density;
    let cursor = 0;
    rootKids.forEach((kid, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const local = new Map();
      placeVSub(kid, side, 1, i, null, 0, 0, opts, local);
      const b = boundsOf(local);
      const w = b.maxX - b.minX;
      const xShift = cursor - b.minX;
      const yShift = side === -1 ? -clear - b.maxY : clear - b.minY;
      for (const p of local.values()) {
        p.x += xShift;
        p.y += yShift;
        if (p.id === kid.id) {
          p.baseCatX = p.x;
          p.baseJunctionX = p.x + slant;
          p.catSide = side;
        }
        placed.set(p.id, p);
      }
      cursor += w + 46 * density;
    });
    const rootX = cursor + 16 * density + rootM.w / 2;
    placed.set(root.id, mk(root, rootM, rootX, 0, { parentId: null, side: 0, collapseDir: 'right' }));
  } else if (layout === 'radial') {
    placed.set(root.id, mk(root, rootM, 0, 0, { parentId: null, side: 0, collapseDir: 'right' }));
    const leafCount = (node) => {
      const kids = node.collapsed ? [] : node.children || [];
      if (!kids.length) return 1;
      let n = 0;
      for (const k of kids) n += leafCount(k);
      return n;
    };
    const totalLeaves = rootKids.reduce((s, k) => s + leafCount(k), 0);
    const r0 = Math.max(rootM.w / 2, rootM.h / 2) + 104 * density;
    const ring = (totalLeaves >= 14 ? 195 : totalLeaves >= 9 ? 172 : 152) * density;
    const outward = (angle) => ({ x: Math.cos(angle), y: Math.sin(angle) });
    const placeBranch = (node, depth, branchIndex, a0, a1, parentId) => {
      const m = getM(node, depth, branchIndex);
      const mid = (a0 + a1) / 2;
      const r = r0 + (depth - 1) * ring;
      const x = Math.cos(mid) * r;
      const y = Math.sin(mid) * r;
      placed.set(node.id, mk(node, m, x, y, { parentId, side: 1, collapseDir: 'radial', angle: mid, radius: r, outward: outward(mid) }));
      const kids = node.collapsed ? [] : node.children || [];
      if (!kids.length) return;
      const counts = kids.map(leafCount);
      const total = counts.reduce((a, b) => a + b, 0);
      let sub = a0;
      kids.forEach((k, i) => {
        const span = ((a1 - a0) * counts[i]) / total;
        placeBranch(k, depth + 1, branchIndex, sub, sub + span, node.id);
        sub += span;
      });
    };
    if (rootKids.length === 1) {
      const only = rootKids[0];
      const m = getM(only, 1, 0);
      placed.set(only.id, mk(only, m, r0, 0, { parentId: root.id, side: 1, collapseDir: 'radial', angle: 0, radius: r0, outward: outward(0) }));
      const grand = only.collapsed ? [] : only.children || [];
      if (grand.length) {
        const total = grand.reduce((s, k) => s + leafCount(k), 0);
        const start = -Math.PI / 2 + Math.PI / total;
        let cur = start;
        grand.forEach((k, i) => {
          const span = (Math.PI * 2 * leafCount(k)) / total;
          placeBranch(k, 2, 0, cur, cur + span, only.id);
          cur += span;
        });
      }
    } else if (totalLeaves > 0) {
      const start = -Math.PI / 2 + Math.PI / totalLeaves;
      let cursor = start;
      rootKids.forEach((k, i) => {
        const span = (Math.PI * 2 * leafCount(k)) / totalLeaves;
        placeBranch(k, 1, i, cursor, cursor + span, root.id);
        cursor += span;
      });
    }
  }

  // ---- manual offsets (free dragging): offsets cascade to the whole subtree --
  (function applyOffsets(node, carryX, carryY) {
    const p = placed.get(node.id);
    if (!p) return;
    const ox = Number(node.offset && node.offset.x) || 0;
    const oy = Number(node.offset && node.offset.y) || 0;
    p.baseX = p.x;
    p.baseY = p.y;
    p.x = p.baseX + carryX + ox;
    p.y = p.baseY + carryY + oy;
    p.carryX = carryX + ox;
    p.carryY = carryY + oy;
    if (node.collapsed) return;
    for (const k of node.children || []) applyOffsets(k, carryX + ox, carryY + oy);
  })(root, 0, 0);

  // ---- edges & extras -------------------------------------------------------
  const edges = [];
  const extraLines = [];
  const dots = [];
  const extraPts = [];
  const rootP = placed.get(root.id);
  const effLine = doc.line && doc.line !== 'auto' ? doc.line : layout === 'org-down' || layout === 'org-up' ? 'elbow' : 'curve';
  const axisColor = theme.mode === 'dark' ? mix(theme.text, theme.bg, 0.52) : mix(theme.text, theme.bg, 0.42);
  const spineColor = theme.mode === 'dark' ? mix(theme.text, theme.bg, 0.38) : mix(theme.text, theme.bg, 0.45);

  if (layout === 'timeline' && rootKids.length) {
    const axisY = rootP.y;
    let maxDotX = -Infinity;
    for (const kid of rootKids) {
      const p = placed.get(kid.id);
      if (!p) continue;
      const dotX = p.baseDotX + p.carryX;
      maxDotX = Math.max(maxDotX, dotX);
      const color = p.visual.lineColor;
      dots.push({ x: dotX, y: axisY, r: 4.9, color, stroke: theme.bg, strokeWidth: 2.4 });
      const above = p.y < axisY;
      const ay = above ? p.y + p.h / 2 + 1 : p.y - p.h / 2 - 1;
      const sgn = above ? -1 : 1;
      const k = Math.max(18, Math.min(64, Math.abs(ay - axisY) * 0.5));
      const d = `M ${fmt(dotX)} ${fmt(axisY)} C ${fmt(dotX)} ${fmt(axisY + sgn * k)}, ${fmt(p.x)} ${fmt(ay - sgn * k)}, ${fmt(p.x)} ${fmt(ay)}`;
      edges.push({ id: `e_${p.id}`, from: root.id, to: p.id, d, color, width: 2.4, kind: 'timeline', depth: 1 });
    }
    const startX = rootP.x + rootP.w / 2 + 12;
    const endX = Math.max(rootP.x + rootP.w / 2 + 64, maxDotX + 26);
    extraLines.push({ d: `M ${fmt(startX)} ${fmt(axisY)} L ${fmt(endX)} ${fmt(axisY)}`, color: axisColor, width: 2.6, kind: 'axis' });
    extraPts.push({ x: startX, y: axisY }, { x: endX, y: axisY });
  }

  if (layout === 'fishbone') {
    const spineY = rootP.y;
    const rootShiftX = rootP.x - rootP.baseX;
    const junctions = [];
    for (const kid of rootKids) {
      const p = placed.get(kid.id);
      if (!p) continue;
      const jx = p.baseJunctionX + rootShiftX;
      const jy = spineY;
      junctions.push(jx);
      const anchor = rectBoundaryPoint(p, jx, jy);
      const color = p.visual.lineColor;
      edges.push({
        id: `e_${p.id}`,
        from: root.id,
        to: p.id,
        d: `M ${fmt(jx)} ${fmt(jy)} L ${fmt(anchor.x)} ${fmt(anchor.y)}`,
        color,
        width: 2.7,
        kind: 'bone',
        depth: 1,
      });
      dots.push({ x: jx, y: jy, r: 3.3, color, stroke: null });
    }
    const rightX = rootP.x - rootP.w / 2 - 4;
    const leftX = junctions.length ? Math.min(...junctions) - 24 : rightX - 160;
    extraLines.push({ d: `M ${fmt(leftX)} ${fmt(spineY)} L ${fmt(rightX)} ${fmt(spineY)}`, color: spineColor, width: 3.2, kind: 'spine' });
    extraPts.push({ x: leftX, y: spineY }, { x: rightX, y: spineY });
  }

  if (layout === 'brace') {
    // One curly brace per parent, spanning its whole visible descendant block.
    const braceEdges = [];
    const collect = (node, out) => {
      if (node.collapsed) return;
      for (const k of node.children || []) {
        const kp = placed.get(k.id);
        if (kp) out.push(kp);
        collect(k, out);
      }
    };
    for (const p of placed.values()) {
      const node = findNodeById(root, p.id);
      if (!node) continue;
      const kids = node.collapsed ? [] : node.children || [];
      if (!kids.length) continue;
      const desc = [];
      collect(node, desc);
      if (!desc.length) continue;
      let minLeft = Infinity, top = Infinity, bottom = -Infinity;
      for (const d of desc) {
        minLeft = Math.min(minLeft, d.x - d.w / 2);
        top = Math.min(top, d.y - d.h / 2);
        bottom = Math.max(bottom, d.y + d.h / 2);
      }
      const xs = p.x + p.w / 2 + 4;
      const xe = Math.max(xs + 16, minLeft - 13);
      const color = p.depth === 0 ? axisColor : branchColor(theme, p.branchIndex);
      braceEdges.push({
        id: `brace_${p.id}`,
        from: p.id,
        to: kids[0].id,
        d: bracePath(xs, xe, p.y, top - 5, bottom + 5),
        color,
        width: p.depth === 0 ? 2.2 : 2,
        kind: 'brace',
        depth: p.depth + 1,
      });
    }
    edges.push(...braceEdges);
  } else {
    for (const p of placed.values()) {
      if (p.id === root.id) continue;
      if (p.depth === 1 && (layout === 'timeline' || layout === 'fishbone')) continue;
      const parent = placed.get(p.parentId);
      if (!parent) continue;
      const color = p.visual.lineColor;
      const width = layout === 'radial' ? (p.depth === 1 ? 2.6 : 1.9) : VERTICAL_LAYOUTS.has(layout) ? (p.depth === 1 ? 2.6 : 2) : p.depth === 1 ? 3 : p.depth === 2 ? 2.1 : 1.8;
      let d;
      let kind;
      if (layout === 'radial') {
        d = radialEdgePath(parent, p);
        kind = 'radial';
      } else {
        const vertical = VERTICAL_LAYOUTS.has(layout) || ((layout === 'timeline' || layout === 'fishbone') && p.depth >= 2);
        let x1, y1, x2, y2;
        if (vertical) {
          const down = p.y >= parent.y - 0.5;
          const dirY = down ? 1 : -1;
          x1 = parent.x;
          y1 = parent.y + dirY * (parent.h / 2 + 2);
          x2 = p.x;
          y2 = p.y - dirY * (p.h / 2 + 2);
          kind = effLine;
          if (effLine === 'straight') d = straight(x1, y1, x2, y2);
          else if (effLine === 'elbow') d = elbowV(x1, y1, x2, y2);
          else d = curveV(x1, y1, x2, y2);
        } else {
          const dirX = p.x >= parent.x ? 1 : -1;
          x1 = parent.x + dirX * (parent.w / 2 + 2);
          y1 = parent.y;
          x2 = p.x - dirX * (p.w / 2 + 2);
          y2 = p.y;
          kind = effLine;
          if (effLine === 'straight') d = straight(x1, y1, x2, y2);
          else if (effLine === 'elbow') d = elbowH(x1, y1, x2, y2);
          else d = curveH(x1, y1, x2, y2);
        }
      }
      edges.push({ id: `e_${p.id}`, from: parent.id, to: p.id, d, color, width, kind, depth: p.depth });
    }
  }

  // ---- relationships --------------------------------------------------------
  const rels = [];
  for (const rel of doc.relationships || []) {
    const g = relationshipGeometry(placed, rel);
    if (g) rels.push({ rel, ...g });
  }

  // ---- bounds ---------------------------------------------------------------
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of placed.values()) {
    minX = Math.min(minX, p.x - p.w / 2);
    maxX = Math.max(maxX, p.x + p.w / 2);
    minY = Math.min(minY, p.y - p.h / 2);
    maxY = Math.max(maxY, p.y + p.h / 2);
  }
  for (const pt of extraPts) {
    minX = Math.min(minX, pt.x);
    maxX = Math.max(maxX, pt.x);
    minY = Math.min(minY, pt.y);
    maxY = Math.max(maxY, pt.y);
  }
  for (const r of rels) {
    for (const px of [r.sx, r.c1x, r.c2x, r.ex]) {
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
    }
    for (const py of [r.sy, r.c1y, r.c2y, r.ey]) {
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = -100; maxX = 100; minY = -50; maxY = 50;
  }

  return {
    layout,
    line: effLine,
    theme,
    rootId: root.id,
    nodes: placed,
    list: [...placed.values()],
    edges,
    rels,
    extras: { lines: extraLines, dots },
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
  };
}

function findNodeById(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const k of node.children || []) {
    const r = findNodeById(k, id);
    if (r) return r;
  }
  return null;
}
