// Import / export for mainstream mind-map formats:
// - ThoughtWeave native JSON (.tww)
// - XMind (modern content.json + legacy XMind 8 content.xml)
// - FreeMind / Freeplane (.mm)
// - OPML 2.0
// - Markdown / plain outline
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { uid, escapeXml, base64ToBytes, normalizeHex } from './util.js';
import { normalizeDoc, DOC_FORMAT, DOC_VERSION } from './doc.js';
import { getMarker } from './markers.js';

function newDoc({ title, layout = 'mindmap', theme, root }) {
  const now = Date.now();
  return normalizeDoc({
    format: DOC_FORMAT,
    version: DOC_VERSION,
    id: uid('d'),
    title: title || root.text || '未命名导图',
    titleAuto: false,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    theme: theme || themeForLayout(layout),
    layout,
    line: 'auto',
    density: 1,
    root,
    relationships: [],
  });
}

export function themeForLayout(layout) {
  const map = {
    mindmap: 'ink',
    'logic-right': 'celadon',
    'logic-left': 'celadon',
    'org-down': 'fjord',
    'org-up': 'fjord',
    tree: 'porcelain',
    timeline: 'dune',
    fishbone: 'obsidian',
    brace: 'mono',
    radial: 'aurora',
  };
  return map[layout] || 'ink';
}

// ---------------------------------------------------------------------------
// XML helpers
// ---------------------------------------------------------------------------
function parseXml(text) {
  if (typeof DOMParser === 'undefined') throw new Error('当前环境不支持 XML 解析。');
  let xml;
  try {
    xml = new DOMParser().parseFromString(String(text || '').replace(/^\uFEFF/, ''), 'application/xml');
  } catch {
    throw new Error('XML 内容无法解析。');
  }
  const root = xml && xml.documentElement;
  if (!root || root.nodeName === 'parsererror' || (root.getElementsByTagName && root.getElementsByTagName('parsererror').length)) {
    throw new Error('XML 文件格式无效或已损坏。');
  }
  return xml;
}

function localName(el) {
  return String((el && (el.localName || el.nodeName)) || '').toLowerCase().replace(/^.*:/, '');
}

function childEls(el, name) {
  const out = [];
  if (!el) return out;
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && (!name || localName(n) === name)) out.push(n);
  }
  return out;
}

function firstChild(el, name) {
  return childEls(el, name)[0] || null;
}

function allByLocal(root, name) {
  const out = [];
  const want = name.toLowerCase();
  const walkEl = (el) => {
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType !== 1) continue;
      if (localName(n) === want) out.push(n);
      walkEl(n);
    }
  };
  if (root) walkEl(root);
  return out;
}

function attr(el, name) {
  if (!el) return '';
  if (el.getAttribute) {
    const v = el.getAttribute(name);
    if (v != null) return v;
    // xmldom / some parsers are case-sensitive; try a manual scan.
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i++) {
        const a = el.attributes[i];
        if (a.nodeName && a.nodeName.toLowerCase() === name.toLowerCase()) return a.nodeValue;
      }
    }
  }
  return '';
}

function stripHtml(html) {
  const s = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

function cleanLegacyText(el) {
  if (!el) return '';
  return String(el.textContent || '').replace(/\r\n?/g, '\n').trim();
}

// ---------------------------------------------------------------------------
// XMind
// ---------------------------------------------------------------------------
const XMIND_STRUCTURE_BY_LAYOUT = {
  mindmap: 'org.xmind.ui.map.unbalanced',
  'logic-right': 'org.xmind.ui.logic.right',
  'logic-left': 'org.xmind.ui.logic.left',
  'org-down': 'org.xmind.ui.org-chart.down',
  'org-up': 'org.xmind.ui.org-chart.up',
  tree: 'org.xmind.ui.tree.chart',
  timeline: 'org.xmind.ui.timeline.horizontal',
  fishbone: 'org.xmind.ui.fishbone.rightHeaded',
  brace: 'org.xmind.ui.logic.right',
  radial: 'org.xmind.ui.map.clockwise',
};

const XMIND_MARKER_OUT = {
  'priority-1': 'priority-1',
  'priority-2': 'priority-2',
  'priority-3': 'priority-3',
  'priority-4': 'priority-4',
  'priority-5': 'priority-5',
  'progress-25': 'task-quarter',
  'progress-50': 'task-half',
  'progress-75': 'task-3quar',
  'progress-100': 'task-done',
  star: 'star-yellow',
  flag: 'flag-red',
  question: 'symbol-question',
  idea: 'symbol-plus',
  check: 'symbol-right',
  warning: 'symbol-wrong',
  heart: 'smiley-laugh',
};

const XMIND_MARKER_IN = {
  'priority-1': 'priority-1',
  'priority-2': 'priority-2',
  'priority-3': 'priority-3',
  'priority-4': 'priority-4',
  'priority-5': 'priority-5',
  'priority-6': 'priority-4',
  'priority-7': 'priority-5',
  'task-start': 'progress-25',
  'task-oct': 'progress-25',
  'task-quarter': 'progress-25',
  'task-3oct': 'progress-50',
  'task-half': 'progress-50',
  'task-5oct': 'progress-75',
  'task-3quar': 'progress-75',
  'task-7oct': 'progress-75',
  'task-done': 'progress-100',
  'task-full': 'progress-100',
  'star-red': 'star',
  'star-orange': 'star',
  'star-yellow': 'star',
  'star-green': 'star',
  'star-blue': 'star',
  'star-purple': 'star',
  'star-gray': 'star',
  'flag-red': 'flag',
  'flag-orange': 'flag',
  'flag-yellow': 'flag',
  'flag-green': 'flag',
  'flag-blue': 'flag',
  'flag-purple': 'flag',
  'flag-gray': 'flag',
  'symbol-question': 'question',
  'symbol-plus': 'idea',
  'symbol-exclam': 'idea',
  'symbol-right': 'check',
  'symbol-wrong': 'warning',
  'symbol-info': 'idea',
  'smiley-laugh': 'heart',
  'smiley-love': 'heart',
  'smiley-smile': 'heart',
};

function layoutFromXmindStructure(cls) {
  const s = String(cls || '');
  if (/logic\.right/.test(s)) return 'logic-right';
  if (/logic\.left/.test(s)) return 'logic-left';
  if (/org-chart\.down/.test(s)) return 'org-down';
  if (/org-chart\.up/.test(s)) return 'org-up';
  if (/tree/.test(s)) return 'tree';
  if (/timeline/.test(s)) return 'timeline';
  if (/fishbone/.test(s)) return 'fishbone';
  if (/brace/.test(s)) return 'brace';
  if (/radial/.test(s)) return 'radial';
  if (/map\./.test(s)) return 'mindmap';
  return 'mindmap';
}

function xmindTopicOut(node) {
  const t = { id: node.id, class: 'topic', title: node.text || '' };
  if (node.note) t.notes = { plain: { content: node.note } };
  if (Array.isArray(node.markers) && node.markers.length) {
    const ms = node.markers.map((m) => XMIND_MARKER_OUT[m]).filter(Boolean);
    if (ms.length) t.markers = ms.map((markerId) => ({ markerId }));
  }
  if (node.href) t.href = node.href;
  if (node.collapsed) t.branch = 'folded';
  const props = {};
  const st = node.style || {};
  if (st.fill) props['svg:fill'] = st.fill;
  if (st.color) props['fo:color'] = st.color;
  if (st.bold === true) props['fo:font-weight'] = 'bold';
  if (st.italic === true) props['fo:font-style'] = 'italic';
  if (st.fontSize) props['fo:font-size'] = `${st.fontSize}pt`;
  if (Object.keys(props).length) t.style = { id: uid('s'), properties: props };
  if (Array.isArray(node.children) && node.children.length) {
    t.children = { attached: node.children.map(xmindTopicOut) };
  }
  return t;
}

export function exportXMind(doc) {
  const d = normalizeDoc(doc);
  const now = Date.now();
  const rootTopic = xmindTopicOut(d.root);
  rootTopic.structureClass = XMIND_STRUCTURE_BY_LAYOUT[d.layout] || XMIND_STRUCTURE_BY_LAYOUT.mindmap;
  const sheetId = d.id || uid('sheet');
  const sheet = {
    id: sheetId,
    class: 'sheet',
    title: d.title || d.root.text || 'ThoughtWeave',
    rootTopic,
    topicPositioning: 'fixed',
  };
  if (d.relationships.length) {
    sheet.relationships = d.relationships.map((r) => ({
      id: r.id,
      end1Id: r.from,
      end2Id: r.to,
      title: r.label || '',
    }));
  }
  const content = [sheet];
  const metadata = {
    dataStructureVersion: '3',
    layoutEngineVersion: '5',
    creator: { name: 'ThoughtWeave', version: '1.0.0' },
    activeSheetId: sheetId,
  };
  const manifest = { 'file-entries': { 'content.json': {}, 'metadata.json': {} } };
  const files = {
    'content.json': strToU8(JSON.stringify(content)),
    'metadata.json': strToU8(JSON.stringify(metadata)),
    'manifest.json': strToU8(JSON.stringify(manifest)),
  };
  return zipSync(files, { level: 6, mtime: now });
}

function noteFromXmind(t) {
  const notes = t && t.notes;
  if (!notes) return '';
  if (typeof notes === 'string') return notes.trim();
  const plain = notes.plain && (notes.plain.content || notes.plain);
  if (typeof plain === 'string' && plain.trim()) return plain.trim();
  const html = notes.realHTML && notes.realHTML.content;
  if (typeof html === 'string') return stripHtml(html);
  const html2 = notes.html && notes.html.content;
  if (typeof html2 === 'string') return stripHtml(html2);
  if (notes.content && typeof notes.content === 'string') return stripHtml(notes.content);
  return '';
}

function xmindTopicIn(t, seen) {
  const node = { text: '' };
  if (!t || typeof t !== 'object') {
    node.text = String(t ?? '');
    return node;
  }
  node.text = String(t.title ?? t.text ?? '');
  if (typeof t.id === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(t.id) && !seen.has(t.id)) {
    node.id = t.id;
    seen.add(t.id);
  }
  const note = noteFromXmind(t);
  if (note) node.note = note;
  if (Array.isArray(t.markers)) {
    const ms = [];
    for (const m of t.markers) {
      const id = typeof m === 'string' ? m : m && m.markerId;
      const mapped = XMIND_MARKER_IN[id];
      if (mapped && !ms.includes(mapped)) ms.push(mapped);
    }
    if (ms.length) node.markers = ms;
  }
  if (typeof t.href === 'string' && t.href) node.href = t.href;
  if (t.branch === 'folded') node.collapsed = true;
  const p = t.style && t.style.properties;
  if (p && typeof p === 'object') {
    const st = {};
    const fill = p['svg:fill'] || p.fill;
    const color = p['fo:color'] || p.color;
    if (typeof fill === 'string' && /^#[0-9a-fA-F]{6}$/.test(fill)) st.fill = fill;
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) st.color = color;
    const fw = p['fo:font-weight'] || p['fo:font-weight'];
    if (typeof fw === 'string' && /bold|[6-9]00/.test(fw)) st.bold = true;
    if (st.fill || st.color || st.bold) node.style = st;
  }
  if (t.children && typeof t.children === 'object') {
    const attached = Array.isArray(t.children.attached) ? t.children.attached : [];
    const kids = attached.map((c) => xmindTopicIn(c, seen)).filter(Boolean);
    if (kids.length) node.children = kids;
  }
  return node;
}

function countXmindTopic(t) {
  if (!t) return 0;
  let n = 1;
  const att = t.children && Array.isArray(t.children.attached) ? t.children.attached : [];
  for (const c of att) n += countXmindTopic(c);
  return n;
}

function importXmindJson(content) {
  let sheets = [];
  if (Array.isArray(content)) sheets = content;
  else if (content && Array.isArray(content.sheets)) sheets = content.sheets;
  else if (content && content.rootTopic) sheets = [content];
  if (!sheets.length) throw new Error('XMind 文件中没有找到画布。');
  const valid = sheets.filter((s) => s && s.rootTopic);
  if (!valid.length) throw new Error('XMind 文件中没有找到主题。');
  valid.sort((a, b) => countXmindTopic(b.rootTopic) - countXmindTopic(a.rootTopic));
  const sheet = valid[0];
  const seen = new Set();
  const root = xmindTopicIn(sheet.rootTopic, seen);
  if (!root.text) root.text = sheet.title || '中心主题';
  const structure = sheet.rootTopic.structureClass || sheet.structureClass || '';
  const layout = layoutFromXmindStructure(structure);
  const doc = newDoc({ title: sheet.title || root.text, layout, root });
  if (Array.isArray(sheet.relationships)) {
    const ids = new Set();
    walkIds(doc.root, ids);
    const rels = [];
    for (const r of sheet.relationships) {
      if (!r || typeof r !== 'object') continue;
      const from = r.end1Id || (r.end1 && r.end1.topicId);
      const to = r.end2Id || (r.end2 && r.end2.topicId);
      if (!from || !to || from === to || !ids.has(from) || !ids.has(to)) continue;
      rels.push({ id: uid('r'), from, to, label: String(r.title || r.label || '').slice(0, 80), color: null, curve: 1 });
    }
    doc.relationships = rels;
  }
  return doc;
}

function walkIds(node, set) {
  if (!node) return;
  set.add(node.id);
  for (const c of node.children || []) walkIds(c, set);
}

function importXmindLegacy(xmlText) {
  const xml = parseXml(xmlText);
  const sheets = allByLocal(xml.documentElement, 'sheet');
  if (!sheets.length) throw new Error('XMind 文件中没有找到画布。');
  // Pick the sheet whose root topic has the most text.
  let best = null;
  let bestLen = -1;
  for (const sheet of sheets) {
    const rootEl = firstChild(sheet, 'topic');
    if (!rootEl) continue;
    const len = JSON.stringify(parseLegacyTopic(rootEl)).length;
    if (len > bestLen) {
      best = { sheet, rootEl };
      bestLen = len;
    }
  }
  if (!best) throw new Error('XMind 文件中没有找到主题。');
  const root = parseLegacyTopic(best.rootEl);
  if (!root.text) root.text = cleanLegacyText(firstChild(best.sheet, 'title')) || '中心主题';
  const title = cleanLegacyText(firstChild(best.sheet, 'title')) || root.text;
  const structure = attr(best.rootEl, 'structure-class') || attr(best.sheet, 'structure-class');
  const layout = layoutFromXmindStructure(structure);
  return newDoc({ title, layout, root });
}

function parseLegacyTopic(el) {
  const node = { text: '' };
  const titleEl = firstChild(el, 'title');
  node.text = titleEl ? String(titleEl.textContent || '').trim() : '';
  const rawId = attr(el, 'id');
  if (rawId && /^[a-zA-Z0-9_-]{1,60}$/.test(rawId)) node.id = rawId;
  if (attr(el, 'branch') === 'folded') node.collapsed = true;
  if (attr(el, 'href')) node.href = attr(el, 'href');
  for (const c of childEls(el)) {
    const name = localName(c);
    if (name === 'notes') {
      // notes/plain or notes/html
      const plain = allByLocal(c, 'plain')[0] || allByLocal(c, 'html')[0];
      const txt = plain ? String(plain.textContent || '').trim() : '';
      if (txt) node.note = txt;
    } else if (name === 'marker-refs') {
      const ms = [];
      for (const ref of allByLocal(c, 'marker-ref')) {
        const mapped = XMIND_MARKER_IN[attr(ref, 'marker-id')];
        if (mapped && !ms.includes(mapped)) ms.push(mapped);
      }
      if (ms.length) node.markers = ms;
    } else if (name === 'children') {
      const kids = [];
      for (const topics of childEls(c, 'topics')) {
        const type = attr(topics, 'type') || 'attached';
        if (type !== 'attached') continue;
        for (const t of childEls(topics, 'topic')) kids.push(parseLegacyTopic(t));
      }
      if (kids.length) node.children = kids;
    }
  }
  return node;
}

export function importXMind(bytes) {
  let entries;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new Error('无法读取 XMind 文件，压缩包可能已损坏。');
  }
  const dec = new TextDecoder('utf-8');
  try {
    if (entries['content.json']) {
      const json = JSON.parse(dec.decode(entries['content.json']).replace(/^\uFEFF/, ''));
      return { doc: importXmindJson(json), format: 'xmind' };
    }
    if (entries['content.xml']) {
      return { doc: importXmindLegacy(dec.decode(entries['content.xml'])), format: 'xmind' };
    }
  } catch (err) {
    if (err && /XMind|画布|主题|导图/.test(err.message || '')) throw err;
    throw new Error('XMind 文件内容无法解析。');
  }
  throw new Error('无法识别该 XMind 文件：缺少 content.json / content.xml。');
}

// ---------------------------------------------------------------------------
// FreeMind / Freeplane (.mm)
// ---------------------------------------------------------------------------
export function exportFreeMind(doc) {
  const d = normalizeDoc(doc);
  const nodeXml = (node, isRoot = false) => {
    const attrs = [`TEXT="${escapeXml(node.text || '')}"`, `ID="${escapeXml(node.id)}"`];
    if (node.collapsed) attrs.push('FOLDED="true"');
    if (node.style && node.style.color) attrs.push(`COLOR="${node.style.color}"`);
    let out = `<node ${attrs.join(' ')}>`;
    if (node.note) {
      const html = node.note
        .split('\n')
        .map((l) => `<p>${escapeXml(l) || '<br/>'}</p>`)
        .join('');
      out += `<richcontent TYPE="NOTE"><html><head/><body>${html}</body></html></richcontent>`;
    }
    for (const c of node.children || []) out += nodeXml(c, false);
    out += '</node>';
    return out;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<map version="1.0.1">\n${nodeXml(d.root, true)}\n</map>\n`;
}

function mmNodeIn(el) {
  let text = attr(el, 'TEXT');
  if (!text) {
    for (const c of childEls(el, 'richcontent')) {
      if (attr(c, 'TYPE') !== 'NOTE') {
        text = stripHtml(c.textContent || '').replace(/\n+/g, ' ');
        if (text) break;
      }
    }
  }
  const node = { text: String(text || '').replace(/\r\n?/g, '\n') };
  const rawId = attr(el, 'ID');
  if (rawId && /^[a-zA-Z0-9_-]{1,60}$/.test(rawId)) node.id = rawId;
  if (attr(el, 'FOLDED') === 'true') node.collapsed = true;
  for (const c of childEls(el, 'richcontent')) {
    if (attr(c, 'TYPE') !== 'NOTE') continue;
    const body = allByLocal(c, 'body')[0] || c;
    const paras = allByLocal(body, 'p');
    let note = '';
    if (paras.length) {
      note = paras.map((p) => String(p.textContent || '').trim()).join('\n').trim();
    } else {
      note = String(body.textContent || '').trim();
    }
    if (note) node.note = note;
  }
  const color = attr(el, 'COLOR');
  const bg = attr(el, 'BACKGROUND_COLOR');
  const st = {};
  if (/^#[0-9a-fA-F]{6}$/.test(color)) st.color = color;
  if (/^#[0-9a-fA-F]{6}$/.test(bg)) st.fill = bg;
  if (Object.keys(st).length) node.style = st;
  const kids = childEls(el, 'node').map(mmNodeIn);
  if (kids.length) node.children = kids;
  return node;
}

export function importFreeMind(text) {
  const xml = parseXml(String(text || '').replace(/^\uFEFF/, ''));
  const mapEl = localName(xml.documentElement) === 'map' ? xml.documentElement : allByLocal(xml.documentElement, 'map')[0];
  const rootEl = mapEl && firstChild(mapEl, 'node');
  if (!rootEl) throw new Error('FreeMind 文件中没有找到主题节点。');
  const root = mmNodeIn(rootEl);
  if (!root.text) root.text = '中心主题';
  // FreeMind positions top-level topics left/right; it is still a classic mind map.
  return newDoc({ title: root.text, layout: 'mindmap', theme: 'ink', root });
}

// ---------------------------------------------------------------------------
// OPML
// ---------------------------------------------------------------------------
export function exportOPML(doc) {
  const d = normalizeDoc(doc);
  const outline = (node) => {
    const attrs = [`text="${escapeXml(node.text || '')}"`];
    if (node.note) attrs.push(`_note="${escapeXml(node.note)}"`);
    if (node.href) attrs.push(`htmlUrl="${escapeXml(node.href)}"`);
    if (node.children && node.children.length) {
      return `<outline ${attrs.join(' ')}>${node.children.map(outline).join('')}</outline>`;
    }
    return `<outline ${attrs.join(' ')}/>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n<head>\n<title>${escapeXml(d.title)}</title>\n<dateCreated>${new Date().toUTCString()}</dateCreated>\n</head>\n<body>\n${outline(d.root)}\n</body>\n</opml>\n`;
}

function opmlOutlineIn(el, isTop) {
  const node = { text: attr(el, 'text') || attr(el, 'title') || '' };
  const note = attr(el, '_note') || attr(el, 'note');
  if (note) node.note = note;
  const kids = childEls(el, 'outline').map((c) => opmlOutlineIn(c, false));
  if (kids.length) node.children = kids;
  return node;
}

export function importOPML(text) {
  const xml = parseXml(String(text || '').replace(/^\uFEFF/, ''));
  const body = allByLocal(xml.documentElement, 'body')[0] || xml.documentElement;
  const tops = childEls(body, 'outline').map((c) => opmlOutlineIn(c, true));
  if (!tops.length) throw new Error('OPML 文件中没有找到大纲节点。');
  const headTitle = allByLocal(xml.documentElement, 'title')[0];
  const titleText = headTitle ? String(headTitle.textContent || '').trim() : '';
  let root;
  if (tops.length === 1) root = tops[0];
  else root = { text: titleText || '导入的导图', children: tops };
  if (!root.text) root.text = titleText || '中心主题';
  return newDoc({ title: titleText || root.text, layout: 'mindmap', theme: 'ink', root });
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------
function mdInline(text) {
  return String(text || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function exportMarkdown(doc) {
  const d = normalizeDoc(doc);
  const lines = [];
  const one = (t) => String(t || '').replace(/\s*\n\s*/g, ' ').trim();
  const quoteNote = (note, prefix = '') => {
    if (!note) return;
    for (const l of String(note).split('\n')) lines.push(`${prefix}> ${l}`);
  };
  lines.push(`# ${one(d.root.text) || '未命名导图'}`);
  const rootMarkers = (d.root.markers || []).join(' ');
  if (rootMarkers) lines.push('');
  quoteNote(d.root.note);
  if (d.root.note) lines.push('');
  const bullet = (node, depth) => {
    const indent = '  '.repeat(Math.max(0, depth - 2));
    lines.push(`${indent}- ${one(node.text)}`);
    if (node.note) {
      for (const l of String(node.note).split('\n')) lines.push(`${indent}  > ${l}`);
    }
    for (const c of node.children || []) bullet(c, depth + 1);
  };
  for (const l1 of d.root.children || []) {
    lines.push('');
    lines.push(`## ${one(l1.text) || '主题'}`);
    if (l1.note) {
      lines.push('');
      quoteNote(l1.note);
    }
    if (l1.children && l1.children.length) {
      lines.push('');
      for (const c of l1.children) bullet(c, 2);
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function importMarkdown(text, fallbackTitle = '导入的导图') {
  const rawLines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  // Skip YAML front matter.
  let start = 0;
  if (rawLines[0] && rawLines[0].trim() === '---') {
    for (let i = 1; i < Math.min(rawLines.length, 80); i++) {
      if (rawLines[i].trim() === '---') {
        start = i + 1;
        break;
      }
    }
  }
  const lines = rawLines.slice(start);
  let root = null;
  let headingStack = [];
  let bulletStack = [];
  let currentNode = null;
  let inFence = false;
  let lastNode = null;
  const plainLines = [];

  const attach = (parent, node) => {
    if (!parent.children) parent.children = [];
    parent.children.push(node);
  };

  const addNote = (node, line) => {
    if (!node) return;
    const t = line.replace(/^\s*>\s?/, '').trim();
    if (!t) return;
    node.note = node.note ? `${node.note}\n${t}` : t;
  };

  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li];
    const trimmed = raw.trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!trimmed) continue;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) continue;

    if (trimmed.startsWith('>')) {
      addNote(lastNode || root, raw);
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const text = mdInline(heading[2]);
      if (!text) continue;
      if (!root) {
        root = { text, children: [] };
        headingStack = [{ level, node: root }];
        currentNode = root;
        lastNode = root;
        bulletStack = [];
        continue;
      }
      while (headingStack.length && headingStack[headingStack.length - 1].level >= level) headingStack.pop();
      const parent = headingStack.length ? headingStack[headingStack.length - 1].node : root;
      const node = { text, children: [] };
      attach(parent, node);
      headingStack.push({ level, node });
      currentNode = node;
      lastNode = node;
      bulletStack = [];
      continue;
    }

    const bullet = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    if (bullet) {
      const indent = bullet[1].replace(/\t/g, '  ').length;
      const text = mdInline(bullet[2]);
      if (!text) continue;
      if (!root) {
        // Outline without headings: the first top-level bullet becomes the central topic.
        root = { text, children: [] };
        headingStack = [];
        bulletStack = [{ indent, node: root }];
        currentNode = root;
        lastNode = root;
        continue;
      }
      while (bulletStack.length && bulletStack[bulletStack.length - 1].indent >= indent) bulletStack.pop();
      const parent = bulletStack.length ? bulletStack[bulletStack.length - 1].node : currentNode || root;
      const node = { text, children: [] };
      attach(parent, node);
      bulletStack.push({ indent, node });
      lastNode = node;
      continue;
    }

    // Plain text line: remember it for the fallback case.
    plainLines.push({ raw, trimmed });
  }

  if (!root) {
    const usable = plainLines.map((p) => p.trimmed).filter((t) => t && !t.startsWith('<!--'));
    if (!usable.length) throw new Error('没有从文件中解析出可用的内容。');
    // Raw text fallback: first line becomes the central topic, following lines children.
    root = { text: mdInline(usable[0]) || fallbackTitle, children: [] };
    for (const t of usable.slice(1)) {
      attach(root, { text: t, children: [] });
    }
  }
  if (!root.text) root.text = fallbackTitle || '中心主题';
  return newDoc({ title: root.text, layout: 'mindmap', theme: 'ink', root });
}

// ---------------------------------------------------------------------------
// Unified import dispatcher
// ---------------------------------------------------------------------------
export function parseImportFile({ name = '', ext = '', base64 = '' }) {
  const lowerExt = String(ext || '').toLowerCase();
  const bytes = base64ToBytes(base64);
  const dec = new TextDecoder('utf-8');
  const text = () => dec.decode(bytes).replace(/^\uFEFF/, '');
  const fresh = (doc) => {
    // Imported documents always become independent drafts with fresh ids.
    const now = Date.now();
    const d = normalizeDoc(doc);
    d.id = uid('d');
    d.createdAt = now;
    d.updatedAt = now;
    d.rev = 0;
    return d;
  };
  const baseName = String(name || '').replace(/\.[^.]+$/, '') || '导入的导图';

  if (lowerExt === 'xmind') {
    const res = importXMind(bytes);
    return { doc: fresh(res.doc), format: 'xmind' };
  }
  if (lowerExt === 'mm') {
    return { doc: fresh(importFreeMind(text())), format: 'mm' };
  }
  if (lowerExt === 'opml') {
    return { doc: fresh(importOPML(text())), format: 'opml' };
  }
  if (['md', 'markdown', 'txt'].includes(lowerExt)) {
    const t = text();
    if (lowerExt === 'txt' && /^\s*<(\?xml|map|opml)\b/i.test(t)) {
      // A .txt file containing XML: try known XML formats.
      if (/<opml\b/i.test(t)) return { doc: fresh(importOPML(t)), format: 'opml' };
      if (/<map\b/i.test(t)) return { doc: fresh(importFreeMind(t)), format: 'mm' };
    }
    return { doc: fresh(importMarkdown(t, baseName)), format: 'markdown' };
  }
  if (lowerExt === 'tww' || lowerExt === 'json') {
    let raw;
    try {
      raw = JSON.parse(text());
    } catch {
      throw new Error('JSON 文件无法解析，可能已损坏。');
    }
    if (!raw || !raw.root) throw new Error('不是有效的 ThoughtWeave 导图文件。');
    return { doc: fresh(raw), format: 'thoughtweave' };
  }
  // Unknown extension: sniff content.
  const t = text();
  if (t.trim().startsWith('{')) {
    try {
      const raw = JSON.parse(t);
      if (raw && raw.root) return { doc: fresh(raw), format: 'thoughtweave' };
    } catch {}
  }
  if (/<opml\b/i.test(t)) return { doc: fresh(importOPML(t)), format: 'opml' };
  if (/<map\b/i.test(t)) return { doc: fresh(importFreeMind(t)), format: 'mm' };
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) return { doc: fresh(importXMind(bytes).doc), format: 'xmind' };
  throw new Error('暂不支持该文件格式。支持 XMind、FreeMind、OPML、Markdown 与原生 .tww。');
}

export const FORMAT_INFO = {
  xmind: { name: 'XMind', ext: 'xmind' },
  mm: { name: 'FreeMind', ext: 'mm' },
  opml: { name: 'OPML', ext: 'opml' },
  md: { name: 'Markdown', ext: 'md' },
  tww: { name: 'ThoughtWeave', ext: 'tww' },
};

// Keep import of normalizeHex referenced for tree-shakers / future style mapping.
void normalizeHex;
void getMarker;
