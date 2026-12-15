// Standalone SVG rendering (used for image export and home/template live previews).
import { computeLayout } from './layouts.js';
import { escapeXml, mix, normalizeHex, bytesToBase64, clamp } from './util.js';
import { markerSvg, getMarker } from './markers.js';

function f(n) {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(1)).toString();
}

function backgroundDefs(theme, prefix) {
  let defs = '';
  if (theme.decoration === 'glow') {
    const c1 = theme.palette[0];
    const c2 = theme.palette[2] || theme.palette[1];
    defs += `<radialGradient id="${prefix}-glowA" cx="12%" cy="8%" r="72%"><stop offset="0" stop-color="${c1}" stop-opacity="${theme.mode === 'dark' ? 0.2 : 0.16}"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>`;
    defs += `<radialGradient id="${prefix}-glowB" cx="92%" cy="96%" r="66%"><stop offset="0" stop-color="${c2}" stop-opacity="${theme.mode === 'dark' ? 0.15 : 0.12}"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient>`;
  }
  if (theme.decoration === 'grid') {
    defs += `<pattern id="${prefix}-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M 34 0 L 0 0 0 34" fill="none" stroke="${theme.border}" stroke-width="1" opacity="0.55"/></pattern>`;
  }
  if (theme.decoration === 'dots') {
    defs += `<pattern id="${prefix}-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.15" fill="${theme.border}"/></pattern>`;
  }
  if (theme.decoration === 'paper') {
    defs += `<radialGradient id="${prefix}-paperA" cx="18%" cy="12%" r="80%"><stop offset="0" stop-color="#ffffff" stop-opacity="${theme.mode === 'dark' ? 0.03 : 0.5}"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`;
  }
  return defs;
}

function backgroundSvg(theme, prefix, x, y, w, h) {
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${theme.bg}"/>`;
  if (theme.decoration === 'glow') {
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${prefix}-glowA)"/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${prefix}-glowB)"/>`;
  } else if (theme.decoration === 'grid') {
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${prefix}-grid)"/>`;
  } else if (theme.decoration === 'dots') {
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${prefix}-dots)"/>`;
  } else if (theme.decoration === 'paper') {
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${prefix}-paperA)"/>`;
  }
  return s;
}

function nodeSvg(p, prefix) {
  const v = p.visual;
  const left = p.x - p.w / 2;
  const top = p.y - p.h / 2;
  let out = '';
  if (v.shape === 'underline' || v.shape === 'plain') {
    out += `<g>`;
    if (v.shape === 'underline') {
      const c = v.lineColor || v.color;
      out += `<line x1="${f(left + 2)}" y1="${f(p.y + p.h / 2 - 1.5)}" x2="${f(p.x + p.w / 2 - 2)}" y2="${f(p.y + p.h / 2 - 1.5)}" stroke="${c}" stroke-width="${p.depth === 0 ? 3 : 2.3}" stroke-linecap="round"/>`;
    }
  } else {
    const rx = Math.min(v.radius, p.h / 2, p.w / 2);
    const filter = v.shadow ? ` filter="url(#${prefix}-shadow)"` : '';
    out += `<g${filter}>`;
    out += `<rect x="${f(left)}" y="${f(top)}" width="${f(p.w)}" height="${f(p.h)}" rx="${f(rx)}" ry="${f(rx)}" fill="${v.fill}"${v.borderWidth ? ` stroke="${v.border}" stroke-width="${v.borderWidth}"` : ''}/>`;
  }

  // content block (markers + text) follows the same geometry as the HTML nodes
  const contentW = p.markerW + p.textW;
  const centered = v.textAlign !== 'left';
  const startX = centered ? p.x - contentW / 2 : left + v.paddingX;
  let mx = startX;
  let markerOut = '';
  if (p.depth > 0) {
    for (const m of p.markers || []) {
      if (!getMarker(m)) continue;
      markerOut += markerSvg(m, mx, p.y);
      mx += 19;
    }
  }
  const textX = startX + p.markerW;
  const totalTextH = p.lines.length * p.lineH;
  const firstTop = p.y - totalTextH / 2;
  const fam = escapeXml(v.fontFamily);
  let tspans = '';
  for (let i = 0; i < p.lines.length; i++) {
    const baseY = firstTop + i * p.lineH + p.lineH / 2 + v.fontSize * 0.34;
    const txt = p.lines[i] === '' ? '\u00A0' : p.lines[i];
    tspans += `<tspan x="${f(textX)}" y="${f(baseY)}">${escapeXml(txt)}</tspan>`;
  }
  out += `${markerOut}<text font-family="${fam}" font-size="${v.fontSize}" font-weight="${v.fontWeight}" font-style="${v.fontStyle}" fill="${v.color}" xml:space="preserve">${tspans}</text></g>`;
  return out;
}

function labelWidth(text, fontSize = 12) {
  let w = 0;
  for (const ch of Array.from(text)) w += /[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? fontSize * 1.02 : fontSize * 0.58;
  return w;
}

/**
 * Render a document to a standalone SVG string.
 * Options: padding, thumbnail (lighter visuals), prefix (unique id prefix), includeBackground.
 */
export function docToSvg(doc, opts = {}) {
  const { padding = 48, prefix = 'tw', includeBackground = true } = opts;
  const L = computeLayout(doc);
  const theme = L.theme;
  const b = L.bounds;
  const pad = padding;
  const vbX = b.minX - pad;
  const vbY = b.minY - pad;
  const vw = Math.max(48, b.width + pad * 2);
  const vh = Math.max(48, b.height + pad * 2);
  const safePrefix = String(prefix).replace(/[^a-zA-Z0-9_-]/g, '') || 'tw';

  let defs = '';
  if (includeBackground) defs += backgroundDefs(theme, safePrefix);
  defs += `<filter id="${safePrefix}-shadow" x="-30%" y="-30%" width="160%" height="190%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000000" flood-opacity="${theme.mode === 'dark' ? 0.34 : 0.16}"/></filter>`;

  let body = '';
  if (includeBackground) body += backgroundSvg(theme, safePrefix, vbX, vbY, vw, vh);

  body += '<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
  for (const l of L.extras.lines) {
    body += `<path d="${l.d}" stroke="${l.color}" stroke-width="${l.width}" opacity="0.95"/>`;
  }
  for (const e of L.edges) {
    body += `<path d="${e.d}" stroke="${e.color}" stroke-width="${e.width}" opacity="0.96"/>`;
  }
  for (const rel of L.rels) {
    const color = rel.rel.color || theme.accent;
    body += `<path d="${rel.lineD}" stroke="${color}" stroke-width="2" opacity="0.92"/>`;
    body += `<polygon points="${rel.points}" fill="${color}" stroke="none"/>`;
  }
  body += '</g>';

  for (const d of L.extras.dots) {
    body += `<circle cx="${f(d.x)}" cy="${f(d.y)}" r="${d.r}" fill="${d.color}"${d.stroke ? ` stroke="${d.stroke}" stroke-width="${d.strokeWidth || 2}"` : ''}/>`;
  }

  for (const p of L.list) {
    body += nodeSvg(p, safePrefix);
  }

  // Relationship labels on top of everything (matching the editor).
  for (const rel of L.rels) {
    const label = rel.rel.label || '';
    if (!label) continue;
    const color = rel.rel.color || theme.accent;
    const fs = 12;
    const w = labelWidth(label, fs) + 20;
    const h = 25;
    const x = rel.midX - w / 2;
    const y = rel.midY - h / 2;
    body += `<g><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${h / 2}" fill="${theme.surface}" stroke="${mix(color, theme.surface, 0.4)}" stroke-width="1.2"/><text x="${f(rel.midX)}" y="${f(rel.midY + 4.2)}" text-anchor="middle" font-family="Manrope,Segoe UI,Microsoft YaHei UI,sans-serif" font-size="${fs}" font-weight="600" fill="${theme.text}">${escapeXml(label)}</text></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(vw)}" height="${Math.round(vh)}" viewBox="${f(vbX)} ${f(vbY)} ${f(vw)} ${f(vh)}" role="img" aria-label="${escapeXml(doc.title || '思维导图')}"><defs>${defs}</defs>${body}</svg>`;
}

/** Rasterize an SVG string to PNG bytes (base64), auto-limiting the maximum side. */
export async function svgToPngBase64(svg, scale = 2) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('图像渲染失败。'));
      im.src = url;
    });
    const w = img.naturalWidth || img.width || 800;
    const h = img.naturalHeight || img.height || 600;
    const maxSide = 8192;
    const s = Math.min(scale, maxSide / w, maxSide / h);
    const cw = Math.max(1, Math.round(w * s));
    const ch = Math.max(1, Math.round(h * s));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, cw, ch);
    const out = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 编码失败。'))), 'image/png');
    });
    const bytes = new Uint8Array(await out.arrayBuffer());
    return { base64: bytesToBase64(bytes), width: cw, height: ch };
  } finally {
    URL.revokeObjectURL(url);
  }
}

void clamp;
void normalizeHex;
