// Pure-ish HTML builders. They read state and return markup; state transitions live in app.js.
import { ic, iconSvg } from './icons.js';
import { THEMES, THEME_MAP, getTheme } from './themes.js';
import { APPEARANCES, getAppearance } from './appearances.js';
import { TEMPLATES, TEMPLATE_CATEGORIES } from './templates.js';
import { LAYOUTS, LAYOUT_MAP, LINE_STYLES, SHAPES, DENSITIES } from './catalog.js';
import { MARKERS, MARKER_GROUPS, markerHtml } from './markers.js';
import { getNodeVisual, branchColor, FONT_SANS, FONT_SERIF } from './layouts.js';
import { docToSvg } from './svg.js';
import { countNodes, findNode, countDescendants } from './doc.js';
import { brandMark, layoutGlyph, heroArt } from './ui.js';
import { escapeHtml, formatLongDate, relativeTime, formatClock, formatDateTime, escapeRegExp, mix, withAlpha, clamp, safeFileName } from './util.js';

// ---------------------------------------------------------------------------
// Preview caches
// ---------------------------------------------------------------------------
const tplCache = new Map();
const recentSvgCache = new Map();

function hashKey(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function svgForDoc(doc, prefix, padding = 26) {
  try {
    return docToSvg(doc, { padding, prefix });
  } catch {
    return '';
  }
}

function templateData(t) {
  if (!tplCache.has(t.id)) {
    const doc = t.build();
    tplCache.set(t.id, { svg: svgForDoc(doc, `tpl_${t.id}`, 28), nodeCount: countNodes(doc.root) });
  }
  return tplCache.get(t.id);
}

function recentSvg(entry, doc) {
  if (!doc) return '';
  const ck = `${entry.key}|${entry.updatedAt}`;
  if (!recentSvgCache.has(ck)) {
    recentSvgCache.set(ck, svgForDoc(doc, `rc_${hashKey(entry.key)}`, 26));
    if (recentSvgCache.size > 40) {
      const first = recentSvgCache.keys().next().value;
      recentSvgCache.delete(first);
    }
  }
  return recentSvgCache.get(ck);
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------
function homeSidebar(state) {
  const h = state.home;
  const count = (h.recents || []).length;
  return `<aside class="home-side">
    <button class="brand" data-action="home-tab" data-tab="templates" aria-label="ThoughtWeave 首页">
      <span class="brand-mark">${brandMark(38)}</span>
      <span class="brand-text"><span class="brand-name">ThoughtWeave</span><span class="brand-sub">思 绪 工 作 室</span></span>
    </button>
    <div class="side-actions">
      <button class="btn btn-ink btn-new" data-action="new-blank"><span class="btn-new-main">${ic('Plus')}<span>新建空白导图</span></span><kbd>Ctrl N</kbd></button>
      <button class="side-import" data-action="import-file">${ic('Upload')}<span>导入文件</span><small>XMind · FreeMind · OPML · MD</small></button>
    </div>
    <nav class="side-nav" aria-label="工作台导航">
      <div class="side-label">工作台</div>
      <button class="side-item ${h.tab === 'templates' ? 'active' : ''}" data-action="home-tab" data-tab="templates">${ic('LayoutGrid')}<span>模板灵感</span><span class="side-count">${TEMPLATES.length}</span></button>
      <button class="side-item ${h.tab === 'recent' ? 'active' : ''}" data-action="home-tab" data-tab="recent">${ic('Clock3')}<span>最近编辑</span>${count ? `<span class="side-count">${count}</span>` : ''}</button>
    </nav>
    <div class="side-spacer"></div>
    <div class="side-safety">
      <span class="safety-ic">${ic('ShieldCheck')}</span>
      <div><strong>数据只属于你</strong><span>本地离线运行<br>自动保存 · 版本备份 · 崩溃恢复</span></div>
    </div>
    <div class="side-foot">
      <button class="side-link" data-action="open-appearance" title="切换界面外观（当前：${getAppearance(state.appearance).name}）">${ic('Palette')}外观</button>
      <button class="side-link" data-action="open-shortcuts">${ic('Keyboard')}快捷键</button>
      <button class="side-link" data-action="open-data-dir">${ic('HardDrive')}数据目录</button>
    </div>
  </aside>`;
}

function heroSection() {
  return `<section class="hero">
    <div class="hero-copy">
      <div class="hero-eyebrow"><span class="eyebrow-line"></span>${formatLongDate()}</div>
      <h1>把纷繁的思绪，<br><em>织</em>成清晰的地图。</h1>
      <p class="hero-sub">一个安静、迅捷、完全离线的思维导图工作室。<br>没有云端依赖，没有打扰，只有你与你的想法。</p>
      <div class="hero-actions">
        <button class="btn btn-ink btn-lg" data-action="new-blank">${ic('Plus')}开始创作</button>
        <button class="btn btn-paper btn-lg" data-action="import-file">${ic('Upload')}导入已有文件</button>
      </div>
    </div>
    <div class="hero-art">${heroArt()}</div>
  </section>`;
}

function templatesSection(state) {
  const h = state.home;
  const cat = h.category || '全部';
  const list = TEMPLATES.filter((t) => cat === '全部' || t.category === cat);
  const chips = TEMPLATE_CATEGORIES.map(
    (c) => `<button class="chip ${c === cat ? 'active' : ''}" data-action="home-category" data-cat="${c}">${c}</button>`
  ).join('');
  const cards = list
    .map((t) => {
      const data = templateData(t);
      const theme = getTheme(t.theme);
      const layout = LAYOUT_MAP[t.layout] || LAYOUT_MAP.mindmap;
      const tagStyle = `background:${withAlpha(theme.surface, 0.86)};color:${theme.text};border-color:${withAlpha(theme.text, 0.08)}`;
      return `<article class="tpl-card" data-action="use-template" data-id="${t.id}" tabindex="0" role="button" aria-label="使用模板：${escapeHtml(t.name)}">
        <div class="tpl-preview" style="background:${theme.bg}">
          ${data.svg || `<div class="preview-fallback" style="color:${theme.muted}">${ic('LayoutGrid')}</div>`}
          <span class="tpl-tag" style="${tagStyle}">${layoutGlyph(t.layout, 'tpl-tag-glyph')}${layout.name}</span>
          <span class="tpl-cta">使用模板 ${ic('ArrowUpRight')}</span>
        </div>
        <div class="tpl-body">
          <div class="tpl-title-row"><h3>${escapeHtml(t.name)}</h3><span class="tpl-en">${escapeHtml(t.en)}</span></div>
          <p>${escapeHtml(t.description)}</p>
          <div class="tpl-meta">
            <span class="tpl-theme"><i style="background:${theme.palette[0]}"></i><i style="background:${theme.palette[1]}"></i><i style="background:${theme.palette[2]}"></i>${theme.name}</span>
            <span class="dot-sep">·</span><span>${theme.mode === 'dark' ? '暗色' : '亮色'}</span>
            <span class="dot-sep">·</span><span>${data.nodeCount} 个主题</span>
          </div>
        </div>
      </article>`;
    })
    .join('');

  return `<section class="section templates-section" id="templates-section">
    <div class="section-head">
      <div class="section-title">
        <div class="section-eyebrow">CURATED TEMPLATES</div>
        <h2>从一张好结构开始</h2>
      </div>
      <div class="chips" role="tablist" aria-label="模板分类">${chips}</div>
    </div>
    <div class="tpl-grid">${cards}</div>
  </section>`;
}

function recentsSection(state) {
  const h = state.home;
  const recents = h.recents || [];
  let content = '';
  if (h.loading && !recents.length) {
    content = `<div class="recent-grid">${[0, 1, 2].map(() => `<div class="recent-card skeleton"><div class="skeleton-preview"></div><div class="skeleton-line w60"></div><div class="skeleton-line w40"></div></div>`).join('')}</div>`;
  } else if (!recents.length) {
    content = `<div class="empty-recent">
      <div class="empty-recent-art">${ic('Sparkles')}</div>
      <h3>还没有留下足迹</h3>
      <p>从一张空白画布或精选模板开始，你的每一张导图都会自动保存在这里。</p>
      <div class="empty-recent-actions">
        <button class="btn btn-ink" data-action="new-blank">${ic('Plus')}新建空白导图</button>
        <button class="btn btn-paper" data-action="home-tab" data-tab="templates">${ic('LayoutGrid')}逛逛模板库</button>
      </div>
    </div>`;
  } else {
    content = `<div class="recent-grid">${recents
      .map((e) => {
        const doc = h.previews && h.previews.get(e.key);
        const theme = getTheme(e.theme);
        const layout = LAYOUT_MAP[e.layout] || LAYOUT_MAP.mindmap;
        const svg = doc ? recentSvg(e, doc) : '';
        const title = escapeHtml(e.title || '未命名导图');
        return `<article class="recent-card" data-action="open-recent" data-key="${escapeHtml(e.key)}" tabindex="0" role="button" aria-label="打开 ${title}">
          <div class="recent-preview" style="background:${theme.bg}">
            ${svg ? svg : `<div class="preview-fallback"><span>${ic('FileText')}</span><small>${escapeHtml(layout.name)}</small></div>`}
            ${e.draft ? `<span class="recent-badge">草稿</span>` : ''}
            <button class="recent-remove" data-action="remove-recent" data-key="${escapeHtml(e.key)}" title="从最近列表移除" aria-label="从最近列表移除">${ic('X')}</button>
          </div>
          <div class="recent-body">
            <h3>${title}</h3>
            <div class="recent-meta"><span>${e.nodeCount || 1} 个主题</span><span class="dot-sep">·</span><span>${relativeTime(e.updatedAt)}</span><span class="dot-sep">·</span><span>${theme.name}</span></div>
          </div>
        </article>`;
      })
      .join('')}</div>`;
  }
  return `<section class="section recent-section" id="recent-section">
    <div class="section-head">
      <div class="section-title">
        <div class="section-eyebrow">RECENTLY EDITED</div>
        <h2>最近编辑</h2>
      </div>
      <button class="btn btn-paper btn-sm" data-action="home-tab" data-tab="templates">${ic('LayoutGrid')}模板灵感</button>
    </div>
    ${content}
  </section>`;
}

export function homeView(state) {
  const h = state.home;
  const tab = h.tab || 'templates';
  const version = (h.info && h.info.version) || '1.0.0';
  return `<div class="home">
    <div class="home-winbar" aria-hidden="true">
      <div class="win-controls home-win-controls">
        <button class="win-btn" type="button" data-action="win-minimize" aria-label="最小化" title="最小化">${ic('Minus')}</button>
        <button class="win-btn" type="button" data-action="win-maximize" aria-label="最大化" title="最大化">${ic('Square')}</button>
        <button class="win-btn win-close" type="button" data-action="win-close" aria-label="关闭" title="关闭">${ic('X')}</button>
      </div>
    </div>
    ${homeSidebar(state)}
    <main class="home-main">
      <div class="home-scroll" id="home-scroll">
        ${heroSection()}
        ${tab === 'templates' ? templatesSection(state) : recentsSection(state)}
        <footer class="home-footer"><span class="footer-mark">${brandMark(16)}</span>ThoughtWeave v${escapeHtml(version)} · 完全离线运行 · 所有导图仅保存在这台电脑上</footer>
      </div>
    </main>
  </div>`;
}

// ---------------------------------------------------------------------------
// Editor shell
// ---------------------------------------------------------------------------
const DOCK_ITEMS = [
  { action: 'add-child', icon: 'CornerDownRight', label: '子主题', tip: '添加子主题 · Tab', primary: true, need: 'node' },
  { action: 'add-sibling', icon: 'Plus', label: '同级', tip: '添加同级主题 · Enter', need: 'node' },
  { sep: true },
  { action: 'toggle-note', icon: 'StickyNote', label: '备注', tip: '编辑备注', need: 'node' },
  { action: 'open-markers', icon: 'Flag', label: '标记', tip: '添加标记', need: 'node' },
  { action: 'add-relation', icon: 'Link2', label: '关联', tip: '添加关联线', need: 'node' },
  { sep: true },
  { action: 'delete-selected', icon: 'Trash2', label: '删除', tip: '删除所选 · Delete', need: 'any' },
];

export function editorShellHtml() {
  const dock = DOCK_ITEMS.map((d) => {
    if (d.sep) return `<span class="dock-sep"></span>`;
    return `<button class="dock-btn ${d.primary ? 'primary' : ''}" type="button" data-action="${d.action}" data-need="${d.need}" data-tip="${d.tip}" aria-label="${d.label}">${ic(d.icon)}</button>`;
  }).join('');

  return `<div class="editor" id="editor">
    <header class="topbar" id="topbar">
      <div class="tb-left">
        <button class="tb-btn tb-home" type="button" data-action="go-home" data-tip="返回首页并保存">${ic('ChevronLeft')}<span class="tb-brand-mark">${brandMark(20)}</span></button>
        <input id="doc-title" class="doc-title" maxlength="120" spellcheck="false" autocomplete="off" aria-label="导图标题" placeholder="未命名导图" />
        <button class="save-pill" id="save-pill" type="button" data-action="save-retry"><span class="save-dot"></span><span id="save-text">已保存</span></button>
      </div>
      <div class="tb-center">
        <button class="tb-pill" id="btn-layout" type="button" data-action="open-layouts" data-tip="切换结构布局">${ic('Shapes')}<span id="layout-label">经典导图</span>${ic('ChevronDown', 'tb-caret')}</button>
        <button class="tb-pill" id="btn-theme" type="button" data-action="open-themes" data-tip="切换配色主题"><span class="theme-dots" id="theme-dots"></span><span id="theme-label">宣纸墨韵</span>${ic('ChevronDown', 'tb-caret')}</button>
        <button class="tb-btn" id="btn-search" type="button" data-action="open-search" data-tip="查找主题 · Ctrl F">${ic('Search')}</button>
      </div>
      <div class="tb-right">
        <button class="tb-btn" id="btn-undo" type="button" data-action="undo" data-tip="撤销 · Ctrl Z">${ic('Undo2')}</button>
        <button class="tb-btn" id="btn-redo" type="button" data-action="redo" data-tip="重做 · Ctrl Y">${ic('Redo2')}</button>
        <span class="tb-sep"></span>
        <button class="tb-btn" id="btn-pin" type="button" data-action="toggle-pin" data-tip="窗口置顶">${ic('Pin')}</button>
        <button class="tb-btn" id="btn-mini" type="button" data-action="enter-mini" data-tip="精简置顶小窗">${ic('Shrink')}</button>
        <button class="tb-btn" id="btn-inspector" type="button" data-action="toggle-inspector" data-tip="外观与画布面板" aria-label="收起或展开外观与画布面板">${ic('PanelRight')}</button>
        <span class="tb-sep"></span>
        <button class="tb-btn tb-btn-wide" id="btn-export" type="button" data-action="open-export" data-tip="导出与分享 · Ctrl E">${ic('Download')}<span>导出</span></button>
        <div class="win-controls">
          <button class="win-btn" type="button" data-action="win-minimize" aria-label="最小化" title="最小化">${ic('Minus')}</button>
          <button class="win-btn" type="button" data-action="win-maximize" id="btn-win-max" aria-label="最大化" title="最大化">${ic('Square')}</button>
          <button class="win-btn win-close" type="button" data-action="win-close" aria-label="关闭" title="关闭">${ic('X')}</button>
        </div>
      </div>
    </header>
    <div class="workspace">
      <div class="canvas-wrap" id="canvas-wrap">
        <div class="canvas-bg" id="canvas-bg"></div>
        <div class="world" id="world">
          <svg class="edge-svg" id="edge-svg" aria-hidden="true"></svg>
          <div class="nodes-layer" id="nodes-layer"></div>
          <div class="label-layer" id="label-layer"></div>
        </div>
        <div class="float-layer">
          <div class="zoom-dock" id="zoom-dock">
            <button type="button" data-action="zoom-out" data-tip="缩小 · Ctrl −" aria-label="缩小">${ic('Minus')}</button>
            <button type="button" class="zoom-value" id="zoom-value" data-action="zoom-fit" data-tip="适应画布 · Ctrl 0">100%</button>
            <button type="button" data-action="zoom-in" data-tip="放大 · Ctrl +" aria-label="放大">${ic('Plus')}</button>
            <span class="zd-sep"></span>
            <button type="button" data-action="zoom-fit" data-tip="适应画布 · Ctrl 0" aria-label="适应画布">${ic('Scan')}</button>
          </div>
          <div class="mode-banner hidden" id="mode-banner"></div>
          <div class="dock" id="dock" role="toolbar" aria-label="主题工具">${dock}</div>
          <div class="canvas-info" id="canvas-info">1 个主题</div>
        </div>
        <div class="search-bar hidden" id="search-bar">
          ${ic('Search', 'search-ic')}
          <input id="search-input" type="text" placeholder="查找主题…" spellcheck="false" autocomplete="off" aria-label="查找主题" />
          <span class="search-count" id="search-count">输入关键词</span>
          <button type="button" data-action="search-prev" title="上一个 · Shift Enter" aria-label="上一个">${ic('ChevronUp')}</button>
          <button type="button" data-action="search-next" title="下一个 · Enter" aria-label="下一个">${ic('ChevronDown')}</button>
          <button type="button" class="search-close" data-action="search-close" title="关闭 · Esc" aria-label="关闭查找">${ic('X')}</button>
        </div>
      </div>
      <aside class="inspector" id="inspector" aria-label="外观与画布面板"></aside>
    </div>
    <div class="mini-bar" id="mini-bar">
      <div class="mini-brand">${brandMark(18)}<span id="mini-title">未命名导图</span></div>
      <div class="mini-tools">
        <span class="mini-pinned" title="窗口已置顶">${ic('Pin')}</span>
        <button type="button" data-action="exit-mini" title="恢复完整窗口" aria-label="恢复完整窗口">${ic('Expand')}</button>
        <button type="button" data-action="win-close" title="关闭" aria-label="关闭">${ic('X')}</button>
      </div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------
function highlightLine(line, re, cls = 'hit') {
  if (!re) return escapeHtml(line) || '&nbsp;';
  if (line === '') return '&nbsp;';
  const parts = line.split(re);
  if (parts.length === 1) return escapeHtml(line) || '&nbsp;';
  return parts.map((part, i) => (i % 2 === 1 ? `<mark class="${cls}">${escapeHtml(part)}</mark>` : escapeHtml(part))).join('') || '&nbsp;';
}

function collapseDirFor(p, layout) {
  if (p.depth === 0) {
    if (['timeline', 'fishbone', 'brace', 'radial', 'tree'].includes(layout)) return 'top';
    return p.collapseDir || 'right';
  }
  return p.collapseDir || 'right';
}

function collapseBtnHtml(p, node, dir) {
  const kids = node.children || [];
  if (!kids.length) return '';
  const count = countDescendants(node);
  const collapsed = !!node.collapsed;
  const label = collapsed ? `${count > 99 ? '99+' : count}` : ic('Minus');
  const tip = collapsed ? `展开 ${count} 个子主题` : `折叠 ${count} 个子主题`;
  const chev = collapsed
    ? dir === 'left'
      ? 'ChevronLeft'
      : dir === 'top'
        ? 'ChevronUp'
        : dir === 'bottom'
          ? 'ChevronDown'
          : 'ChevronRight'
    : 'Minus';
  if (dir === 'radial') {
    const ox = p.outward ? p.outward.x : 1;
    const oy = p.outward ? p.outward.y : 0;
    const lx = p.w / 2 + ox * 11;
    const ty = p.h / 2 + oy * 11;
    return `<button type="button" class="collapse-btn collapse-radial ${collapsed ? 'is-collapsed' : ''}" data-action="toggle-collapse" data-id="${node.id}" style="left:${lx}px;top:${ty}px" data-tip="${tip}" aria-label="${tip}">${collapsed ? label : ic(chev)}</button>`;
  }
  return `<button type="button" class="collapse-btn collapse-${dir} ${collapsed ? 'is-collapsed' : ''}" data-action="toggle-collapse" data-id="${node.id}" data-tip="${tip}" aria-label="${tip}">${collapsed ? label : ic(chev)}</button>`;
}

export function canvasView(state, L) {
  const doc = state.doc;
  const theme = L.theme;
  const sel = state.selection;
  const searchQ = state.search.open ? state.search.query.trim() : '';
  const searchRe = searchQ ? new RegExp(`(${escapeRegExp(searchQ)})`, 'ig') : null;
  const searchSet = new Set(state.search.open ? state.search.ids || [] : []);
  const searchCurrent = state.search.open && state.search.ids && state.search.ids.length ? state.search.ids[state.search.index] : null;
  const dropTarget = state.drag && state.drag.mode === 'reparent' ? state.drag.targetId : null;

  // ---- edges ----------------------------------------------------------------
  let edgeHtml = '';
  edgeHtml += '<g class="edge-extras">';
  for (const l of L.extras.lines) {
    edgeHtml += `<path d="${l.d}" fill="none" stroke="${l.color}" stroke-width="${l.width}" stroke-linecap="round"/>`;
  }
  edgeHtml += '</g><g class="edge-tree">';
  for (const e of L.edges) {
    edgeHtml += `<path class="edge-path edge-${e.kind}" d="${e.d}" fill="none" stroke="${e.color}" stroke-width="${e.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  edgeHtml += '</g><g class="edge-rels">';
  for (const r of L.rels) {
    const color = r.rel.color || theme.accent;
    const isSel = sel && sel.type === 'rel' && sel.id === r.rel.id;
    edgeHtml += `<path class="rel-hit" data-rel-id="${r.rel.id}" d="${r.lineD}" fill="none" stroke="transparent" stroke-width="16" pointer-events="stroke"/>`;
    edgeHtml += `<path class="rel-path ${isSel ? 'selected' : ''}" d="${r.lineD}" fill="none" stroke="${color}" stroke-width="${isSel ? 2.6 : 2}" stroke-linecap="round" opacity="0.95"/>`;
    edgeHtml += `<polygon class="rel-arrow ${isSel ? 'selected' : ''}" data-rel-id="${r.rel.id}" points="${r.points}" fill="${color}" stroke="none"/>`;
  }
  edgeHtml += '</g><g class="edge-dots">';
  for (const d of L.extras.dots) {
    edgeHtml += `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="${d.color}"${d.stroke ? ` stroke="${d.stroke}" stroke-width="${d.strokeWidth || 2}"` : ''}/>`;
  }
  edgeHtml += '</g>';

  // ---- nodes ----------------------------------------------------------------
  let nodesHtml = '';
  for (const p of L.list) {
    const node = findNode(doc.root, p.id);
    if (!node) continue;
    const v = p.visual;
    const nonCard = v.shape === 'underline' || v.shape === 'plain';
    const radius = nonCard ? 0 : v.radius >= 500 ? p.h / 2 : Math.min(v.radius, p.h / 2);
    const isSelected = sel && sel.type === 'node' && sel.id === p.id;
    const isEditing = state.editingId === p.id;
    const isSearchHit = searchSet.has(p.id);
    const isSearchCur = searchCurrent === p.id;
    const isConnectSource = state.connect && state.connect.fromId === p.id;
    const isDrop = dropTarget === p.id;
    const collapsed = !!node.collapsed;
    const dir = collapseDirFor(p, L.layout);
    const cls = [
      'node',
      `depth-${p.depth}`,
      `shape-${v.shape}`,
      isSelected ? 'selected' : '',
      isEditing ? 'editing' : '',
      isSearchHit ? 'search-hit' : '',
      isSearchCur ? 'search-current' : '',
      isConnectSource ? 'connect-source' : '',
      isDrop ? 'drop-target' : '',
      v.shadow ? 'has-shadow' : '',
      nonCard ? 'is-plain' : '',
    ]
      .filter(Boolean)
      .join(' ');
    let style = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;`;
    if (nonCard) {
      style += `background:transparent;color:${v.color};border:none;`;
    } else {
      style += `background:${v.fill};color:${v.color};border:${v.borderWidth ? `${v.borderWidth}px solid ${v.border}` : 'none'};border-radius:${radius}px;`;
    }
    style += `font-family:${v.fontFamily.replace(/"/g, "'")};font-size:${v.fontSize}px;font-weight:${v.fontWeight};font-style:${v.fontStyle};`;
    style += `--px:${v.paddingX}px;--py:${v.paddingY}px;--lh:${p.lineH}px;`;
    if (isDrop) style += `--drop:${theme.accent};`;

    let inner = '';
    if (isEditing) {
      inner = `<textarea class="node-input" spellcheck="false" autocomplete="off" style="text-align:${p.depth === 0 ? 'center' : 'left'}">${escapeHtml(node.text)}</textarea>`;
    } else {
      const markers = p.depth > 0 && node.markers && node.markers.length ? `<span class="node-markers" style="width:${p.markerW}px">${node.markers.map((m) => markerHtml(m)).join('')}</span>` : '';
      const linesHtml = p.lines.map((line) => `<div class="tl">${highlightLine(line, searchRe)}</div>`).join('');
      inner = `<div class="node-inner ${v.textAlign === 'left' ? 'align-left' : ''}">${markers}<div class="node-text"${p.depth === 0 ? ' style="text-align:center"' : ''}>${linesHtml}</div></div>`;
    }
    nodesHtml += `<div class="${cls}" data-id="${p.id}" data-depth="${p.depth}" style="${style}">${inner}${
      !nonCard || v.shape === 'underline' ? (v.underline ? `<span class="underline-bar" style="background:${v.lineColor}"></span>` : '') : ''
    }${isEditing ? '' : collapseBtnHtml(p, node, dir)}</div>`;
  }

  // ---- relationship labels --------------------------------------------------
  let labelsHtml = '';
  for (const r of L.rels) {
    const label = r.rel.label || '';
    const isSel = sel && sel.type === 'rel' && sel.id === r.rel.id;
    if (!label && !isSel) continue;
    const color = r.rel.color || theme.accent;
    const style = `left:${r.midX}px;top:${r.midY}px;background:${theme.surface};color:${theme.text};border-color:${isSel ? color : mix(color, theme.surface, 0.5)};`;
    labelsHtml += `<div class="rel-label ${isSel ? 'selected' : ''} ${label ? '' : 'empty'}" data-rel-id="${r.rel.id}" style="${style}">${label ? escapeHtml(label) : '添加标签'}</div>`;
  }

  return { edgesHtml: edgeHtml, nodesHtml, labelsHtml };
}

// ---------------------------------------------------------------------------
// Inspector
// ---------------------------------------------------------------------------
function sec(title, body, extra = '') {
  return `<section class="insp-sec"><div class="insp-sec-head"><h4>${title}</h4>${extra}</div>${body}</section>`;
}

function swatches(items, action, activeValue) {
  return `<div class="swatches">${items
    .map((it) => {
      const active = (activeValue ?? 'auto') === (it.value ?? 'auto');
      const style = it.value ? `style="--sw:${it.value}"` : '';
      const inner = it.auto ? `<span class="sw-auto">A</span>` : '';
      return `<button type="button" class="swatch ${it.auto ? 'swatch-auto-btn' : ''} ${active ? 'active' : ''}" data-action="${action}" data-value="${it.value || 'auto'}" ${style} title="${it.name}">${inner}</button>`;
    })
    .join('')}</div>`;
}

function nodeTab(info, state) {
  if (info.selType === 'rel') return relEditor(info, state);
  if (info.selType !== 'node' || !info.node) {
    return `<div class="insp-empty">
      <div class="insp-empty-ic">${ic('MousePointer2')}</div>
      <h3>选择一个主题</h3>
      <p>点击画布中的任意主题，即可调整形状、配色、文字、标记与备注。</p>
      <div class="insp-empty-actions">
        <button class="btn btn-panel btn-sm" data-action="zoom-fit">${ic('Scan')}适应画布</button>
        <button class="btn btn-panel btn-sm" data-action="open-history">${ic('History')}版本历史</button>
      </div>
    </div>`;
  }
  const { node, depth, branchIndex, visual: v, theme } = info;
  const style = node.style || {};
  const currentShape = style.shape || 'auto';
  const autoShapeText = info.autoShapeName;
  const markerSet = new Set(node.markers || []);
  const shapeBtns = SHAPES.map(
    (s) => `<button type="button" class="shape-opt ${currentShape === s.id ? 'active' : ''}" data-action="set-shape" data-value="${s.id}" title="${s.id === 'auto' ? `自动（当前为${autoShapeText}）` : s.name}"><span class="shape-sample ss-${s.id}"></span><span>${s.name}</span></button>`
  ).join('');

  const fillItems = [{ value: '', auto: true, name: '自动填充' }];
  theme.palette.forEach((c, i) => fillItems.push({ value: c, name: `分支色 ${i + 1}` }));
  if (style.fill && !theme.palette.includes(style.fill)) fillItems.push({ value: style.fill, name: '自定义颜色' });

  const textColors = [{ value: '', auto: true, name: '自动文字色' }];
  const seen = new Set();
  for (const c of [theme.text, '#FFFFFF', '#171513', theme.accent, theme.palette[0], theme.palette[1], theme.palette[3], theme.muted]) {
    const h = c.toLowerCase();
    if (!seen.has(h)) {
      seen.add(h);
      textColors.push({ value: c, name: h });
    }
  }
  if (style.color && !seen.has(style.color.toLowerCase())) textColors.push({ value: style.color, name: '自定义颜色' });

  const markerBtns = MARKERS.map(
    (m) => `<button type="button" class="mk-opt ${markerSet.has(m.id) ? 'active' : ''}" data-action="toggle-marker" data-id="${m.id}" title="${m.name}" aria-label="${m.name}">${markerHtml(m.id).replace(/ data-tip="[^"]*"/, '')}</button>`
  ).join('');

  const depthLabel = depth === 0 ? '中心主题' : `第 ${depth + 1} 层`;
  const kidsCount = (node.children || []).length;

  return `<div class="insp-sel-head">
      <span class="insp-dot" style="background:${v.lineColor}"></span>
      <div class="insp-sel-text"><div class="insp-sel-title">${escapeHtml(node.text || '未命名主题')}</div><div class="insp-sel-meta">${depthLabel} · ${kidsCount} 个子主题${node.collapsed && kidsCount ? ' · 已折叠' : ''}</div></div>
    </div>
    ${sec(
      '形状',
      `<div class="shape-grid">${shapeBtns}</div>`,
      `<span class="insp-hint">${currentShape === 'auto' ? `自动 · ${autoShapeText}` : '自定义'}</span>`
    )}
    ${sec('填充', swatches(fillItems, 'set-fill', style.fill || ''))}
    ${sec('文字颜色', swatches(textColors, 'set-color', style.color || ''))}
    ${sec(
      '文字',
      `<div class="type-row">
        <button type="button" class="seg-btn ${v.fontWeight >= 700 ? 'active' : ''}" data-action="toggle-bold" title="加粗"><b>B</b></button>
        <button type="button" class="seg-btn ${v.fontStyle === 'italic' ? 'active' : ''}" data-action="toggle-italic" title="斜体"><i style="font-family:Georgia,serif">I</i></button>
        <div class="font-stepper">
          <button type="button" data-action="font-minus" title="减小字号" aria-label="减小字号">${ic('Minus')}</button>
          <span>${v.fontSize}<small>px</small></span>
          <button type="button" data-action="font-plus" title="增大字号" aria-label="增大字号">${ic('Plus')}</button>
        </div>
        <button type="button" class="insp-mini-btn" data-action="reset-style" ${node.style ? '' : 'disabled'}>${ic('RotateCcw')}重置</button>
      </div>`
    )}
    ${sec('标记', `<div class="mk-grid">${markerBtns}</div>`, `<span class="insp-hint">${markerSet.size ? `已选 ${markerSet.size} 个` : '可多选'}</span>`)}
    ${sec(
      '备注',
      `<textarea class="insp-textarea" data-field="note" rows="4" placeholder="记录补充说明、链接或细节…" spellcheck="false" maxlength="6000">${escapeHtml(node.note || '')}</textarea><div class="field-hint">${ic('Check')}输入后自动保存</div>`
    )}
    ${sec(
      '链接',
      `<div class="input-with-btn"><input class="insp-input" data-field="href" type="text" value="${escapeHtml(node.href || '')}" placeholder="https://example.com" spellcheck="false" autocomplete="off" />${
        node.href ? `<button type="button" class="insp-icon-btn" data-action="open-href" title="打开链接">${ic('ExternalLink')}</button>` : ''
      }</div><div class="field-hint">选中主题后按 Ctrl+K 可快速打开</div>`
    )}
    ${
      node.offset
        ? `<div class="insp-offset-row"><span>${ic('Move')}此主题已手动移动</span><button type="button" class="link-btn" data-action="reset-node-offset">恢复自动位置</button></div>`
        : ''
    }`;
}

function relEditor(info, state) {
  const { rel, fromNode, toNode, theme } = info;
  const color = rel.color || theme.accent;
  const items = [{ value: '', auto: true, name: '主题强调色' }];
  for (const c of [theme.accent, ...theme.palette]) {
    if (!items.some((i) => i.value === c)) items.push({ value: c, name: c });
  }
  return `<div class="insp-sel-head">
      <span class="insp-dot" style="background:${color}"></span>
      <div class="insp-sel-text"><div class="insp-sel-title">关联线</div><div class="insp-sel-meta">${escapeHtml((fromNode && fromNode.text) || '?')} → ${escapeHtml((toNode && toNode.text) || '?')}</div></div>
    </div>
    ${sec(
      '关联标签',
      `<div class="input-with-btn"><input class="insp-input" id="rel-label-input" data-field="rel-label" type="text" value="${escapeHtml(rel.label || '')}" placeholder="例如：依赖、启发、补充说明…" maxlength="60" spellcheck="false" autocomplete="off" /></div><div class="field-hint">${ic('Check')}输入后自动保存，留空则隐藏标签</div>`
    )}
    ${sec('关联颜色', swatches(items, 'set-rel-color', rel.color || ''))}
    ${sec(
      '弯曲方向',
      `<div class="seg-row">
        <button type="button" class="seg-btn wide ${rel.curve !== -1 ? 'active' : ''}" data-action="flip-rel" data-value="1">${ic('Spline')}向上弯曲</button>
        <button type="button" class="seg-btn wide ${rel.curve === -1 ? 'active' : ''}" data-action="flip-rel" data-value="-1">${ic('Spline', 'flip-y')}向下弯曲</button>
      </div>`
    )}
    <div class="insp-danger-zone">
      <button type="button" class="btn btn-danger-ghost btn-block" data-action="delete-rel">${ic('Trash2')}删除这条关联线</button>
    </div>`;
}

function canvasTab(state, info) {
  const doc = state.doc;
  const theme = info.theme;
  const layouts = LAYOUTS.map(
    (l) => `<button type="button" class="ilayout ${doc.layout === l.id ? 'active' : ''}" data-action="set-layout" data-id="${l.id}" title="${l.desc}">
      <span class="ilayout-glyph">${layoutGlyph(l.id)}</span><span class="ilayout-name">${l.name}</span>${doc.layout === l.id ? `<span class="ilayout-check">${ic('Check')}</span>` : ''}
    </button>`
  ).join('');
  const lines = LINE_STYLES.map(
    (l) => `<button type="button" class="seg-btn ${((doc.line || 'auto') === l.id) ? 'active' : ''}" data-action="set-line" data-value="${l.id}" title="${l.desc}">${l.name}</button>`
  ).join('');
  const dens = DENSITIES.map(
    (d) => `<button type="button" class="seg-btn ${Number(doc.density) === d.id ? 'active' : ''}" data-action="set-density" data-value="${d.id}">${d.name}</button>`
  ).join('');
  const themes = THEMES.map(
    (t) => `<button type="button" class="itheme ${t.id === doc.theme ? 'active' : ''}" data-action="set-theme" data-id="${t.id}" title="${t.en} · ${t.mood}">
      <span class="itheme-swatch" style="background:${t.bg}">
        <span class="its-root" style="background:${t.rootFill}"></span>
        <span class="its-pill" style="background:${t.palette[0]}"></span>
        <span class="its-pill" style="background:${t.palette[1]}"></span>
        <span class="its-pill" style="background:${t.palette[2]}"></span>
      </span>
      <span class="itheme-meta"><b>${t.name}</b><small>${t.mode === 'dark' ? '暗色' : '亮色'}</small></span>
      ${t.id === doc.theme ? `<span class="itheme-check">${ic('Check')}</span>` : ''}
    </button>`
  ).join('');

  return `${sec('结构布局', `<div class="ilayout-grid">${layouts}</div>`)}
    ${sec('连接线', `<div class="seg-row">${lines}</div>`)}
    ${sec('间距', `<div class="seg-row">${dens}</div>`)}
    ${sec('配色主题', `<div class="itheme-grid">${themes}</div>`, `<span class="insp-hint">${THEMES.length} 套</span>`)}
    <div class="insp-safety">
      <div class="safety-head">${ic('ShieldCheck')}<div><b>数据安全</b><span>自动保存已开启 · 历史版本仅保存在本机</span></div></div>
      <div class="safety-actions">
        <button type="button" class="btn btn-panel btn-sm" data-action="save-version">${ic('Save')}保存一个版本</button>
        <button type="button" class="btn btn-panel btn-sm" data-action="open-history">${ic('History')}版本历史</button>
      </div>
      <div class="safety-links">
        <button type="button" class="link-btn" data-action="reset-all-offsets">${ic('RotateCcw')}重置所有拖动位置</button>
        <button type="button" class="link-btn" data-action="open-data-dir">${ic('HardDrive')}打开数据目录</button>
      </div>
    </div>`;
}

export function inspectorView(state, info) {
  if (!state.doc) return '';
  const tab = state.inspector.tab || 'node';
  const body = tab === 'node' ? nodeTab(info, state) : canvasTab(state, info);
  return `<div class="insp-head">
      <div class="insp-tabs" role="tablist">
        <button type="button" class="insp-tab ${tab === 'node' ? 'active' : ''}" data-action="insp-tab" data-tab="node" role="tab" aria-selected="${tab === 'node'}">主题</button>
        <button type="button" class="insp-tab ${tab === 'canvas' ? 'active' : ''}" data-action="insp-tab" data-tab="canvas" role="tab" aria-selected="${tab === 'canvas'}">画布</button>
      </div>
      <button type="button" class="insp-close" data-action="toggle-inspector" title="收起面板" aria-label="收起面板">${ic('X')}</button>
    </div>
    <div class="insp-body" id="insp-body">${body}</div>`;
}

// ---------------------------------------------------------------------------
// Popovers & context menu
// ---------------------------------------------------------------------------
const LINE_SAMPLES = {
  curve: `<svg viewBox="0 0 34 12" width="34" height="12"><path d="M2 6 C12 6 22 6 32 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};
void LINE_SAMPLES;

export function popoverView(state, info) {
  const pop = state.popover;
  if (!pop) return '';
  if (pop.type === 'appearance') {
    const cur = getAppearance(state.appearance).id;
    const cards = APPEARANCES.map((a) => {
      const s = a.swatch;
      const active = cur === a.id;
      return `<button type="button" class="ap-opt${active ? ' active' : ''}" data-action="set-appearance" data-id="${a.id}" aria-pressed="${active}">
        <span class="ap-preview" style="background:${s.bg}">
          <span class="ap-side" style="background:${s.side}">
            <i class="ap-dot" style="background:${s.accent}"></i>
            <i style="background:${s.ink};opacity:.26"></i>
            <i style="background:${s.ink};opacity:.16"></i>
            <i style="background:${s.ink};opacity:.16"></i>
          </span>
          <span class="ap-main">
            <span class="ap-title" style="background:${s.ink};opacity:.8"></span>
            <span class="ap-sub" style="background:${s.ink};opacity:.34"></span>
            <span class="ap-row">
              <b style="background:${s.surface};border-color:${withAlpha(s.ink, 0.16)}"><em style="background:${s.accent}"></em></b>
              <b style="background:${s.surface};border-color:${withAlpha(s.ink, 0.16)}"><em style="background:${s.ink};opacity:.3"></em></b>
            </span>
          </span>
          ${active ? `<span class="ap-check">${ic('Check')}</span>` : ''}
        </span>
        <span class="ap-meta"><b>${a.name}</b><small>${a.mode === 'dark' ? '暗色' : '亮色'} · ${a.mood}</small></span>
      </button>`;
    }).join('');
    return `<div class="popover appearance-pop" role="dialog" aria-label="界面外观">
      <div class="picker-head"><div><h3>界面外观</h3><p>${APPEARANCES.length} 套界面配色 · 只改变首页与界面外壳</p></div><button type="button" class="picker-close" data-action="close-popover" aria-label="关闭">${ic('X')}</button></div>
      <div class="ap-grid">${cards}</div>
      <div class="ap-foot">${ic('Info')}导图配色仍在编辑器的「配色主题」中切换，两者互不影响。</div>
    </div>`;
  }
  if (pop.type === 'layouts') {
    const cur = state.doc.layout;
    return `<div class="popover picker layout-picker" role="dialog" aria-label="选择布局">
      <div class="picker-head"><div><h3>选择布局</h3><p>切换结构不会改变主题内容与顺序</p></div><button type="button" class="picker-close" data-action="close-popover" aria-label="关闭">${ic('X')}</button></div>
      <div class="layout-grid">${LAYOUTS.map(
        (l) => `<button type="button" class="layout-opt ${cur === l.id ? 'active' : ''}" data-action="set-layout" data-id="${l.id}">
          <span class="lo-glyph">${layoutGlyph(l.id)}</span>
          <span class="lo-text"><b>${l.name}</b><small>${l.desc}</small></span>
          ${cur === l.id ? `<span class="lo-check">${ic('Check')}</span>` : ''}
        </button>`
      ).join('')}</div>
    </div>`;
  }
  if (pop.type === 'themes') {
    const cur = state.doc.theme;
    return `<div class="popover picker theme-picker" role="dialog" aria-label="选择配色主题">
      <div class="picker-head"><div><h3>配色主题</h3><p>${THEMES.length} 套精选配色 · 亮色与暗色，随时切换</p></div><button type="button" class="picker-close" data-action="close-popover" aria-label="关闭">${ic('X')}</button></div>
      <div class="theme-grid">${THEMES.map((t) => {
        const active = cur === t.id;
        return `<button type="button" class="theme-opt ${active ? 'active' : ''}" data-action="set-theme" data-id="${t.id}">
          <span class="to-preview" style="background:${t.bg};border-color:${withAlpha(t.text, 0.08)}">
            <span class="to-root" style="background:${t.rootFill}"></span>
            <span class="to-lines"><i style="background:${t.palette[0]}"></i><i style="background:${t.palette[1]}"></i><i style="background:${t.palette[2]}"></i></span>
            <span class="to-word" style="color:${t.text}">Aa</span>
          </span>
          <span class="to-meta"><b>${t.name}</b><small>${t.mode === 'dark' ? '暗色' : '亮色'} · ${t.mood}</small></span>
          ${active ? `<span class="to-check">${ic('Check')}</span>` : ''}
        </button>`;
      }).join('')}</div>
    </div>`;
  }
  if (pop.type === 'markers') {
    const node = info.node;
    if (!node) return '';
    const set = new Set(node.markers || []);
    return `<div class="popover marker-pop" role="dialog" aria-label="主题标记">
      <div class="mp-head"><b>主题标记</b><span>${escapeHtml(node.text.length > 14 ? node.text.slice(0, 14) + '…' : node.text || '未命名主题')}</span></div>
      ${MARKER_GROUPS.map((g) => `<div class="mp-group"><div class="mp-label">${g.name}</div><div class="mp-grid">${MARKERS.filter((m) => m.group === g.id)
        .map((m) => `<button type="button" class="mp-opt ${set.has(m.id) ? 'active' : ''}" data-action="toggle-marker" data-id="${m.id}" title="${m.name}" aria-label="${m.name}">${markerHtml(m.id).replace(/ data-tip="[^"]*"/, '')}</button>`)
        .join('')}</div></div>`).join('')}
      <div class="mp-foot">点击即可添加或移除，可同时选择多个标记</div>
    </div>`;
  }
  return '';
}

export function contextMenuView(state, info) {
  const ctx = state.ctxMenu;
  if (!ctx) return '';
  const item = (action, icon, label, shortcut = '', opts = {}) =>
    `<button type="button" class="ctx-item ${opts.danger ? 'danger' : ''}" data-action="${action}" ${opts.disabled ? 'disabled' : ''}>${ic(icon)}<span>${label}</span>${shortcut ? `<kbd>${shortcut}</kbd>` : ''}</button>`;
  const sep = `<div class="ctx-sep"></div>`;
  let html = '';
  if (ctx.kind === 'rel' && info.rel) {
    html += item('focus-rel-label', 'Type', '编辑关联标签', '');
    html += item('flip-rel', 'Spline', info.rel.curve === -1 ? '改为向上弯曲' : '改为向下弯曲');
    html += sep + item('delete-rel', 'Trash2', '删除关联线', 'Del', { danger: true });
  } else if (ctx.kind === 'blank') {
    html += item('zoom-fit', 'Scan', '适应画布', 'Ctrl 0');
    html += item('zoom-100', 'Search', '实际大小 100%', 'Ctrl 1');
    html += sep;
    html += item('paste-root', 'Clipboard', '粘贴到中心主题', 'Ctrl V', { disabled: !(state.doc && state.doc.root) });
    html += item('reset-all-offsets', 'RotateCcw', '重置所有拖动位置', '', { disabled: !info.hasOffsets });
    html += sep;
    html += item('open-history', 'History', '版本历史');
    html += item('open-shortcuts', 'Keyboard', '快捷键与操作指南', '?');
  } else if (info.node) {
    const node = info.node;
    const isRoot = info.depth === 0;
    html += item('start-edit', 'Pencil', '编辑文字', 'F2');
    html += item('add-child', 'CornerDownRight', '添加子主题', 'Tab');
    html += item('add-sibling', 'Plus', '添加同级主题', 'Enter', { disabled: isRoot });
    html += sep;
    html += item('toggle-note', 'StickyNote', '编辑备注', '');
    html += item('open-markers', 'Flag', '添加标记…', '');
    html += item('add-relation', 'Link2', '添加关联线', '');
    html += sep;
    html += item('copy-selected', 'Copy', '复制', 'Ctrl C');
    html += item('cut-selected', 'Scissors', '剪切', 'Ctrl X', { disabled: isRoot });
    html += item('paste-selected', 'Clipboard', '粘贴为子主题', 'Ctrl V');
    html += sep;
    if (node.offset) html += item('reset-node-offset', 'RotateCcw', '恢复自动位置', '');
    if (node.style) html += item('reset-style', 'Paintbrush', '重置主题样式', '');
    html += item('delete-selected', 'Trash2', '删除主题', 'Delete', { danger: true, disabled: isRoot });
  }
  return `<div class="ctx-menu" role="menu" style="left:${ctx.x}px;top:${ctx.y}px">${html}</div>`;
}

// ---------------------------------------------------------------------------
// Modals
// ---------------------------------------------------------------------------
const EXPORT_CARDS = [
  { id: 'png', icon: 'Image', name: 'PNG 图片', desc: '2× 高清位图，适合演示、文档与即时分享', badge: '.png', tint: 'coral' },
  { id: 'svg', icon: 'FileCode2', name: 'SVG 矢量图', desc: '无限放大不失真，可继续在矢量软件中编辑', badge: '.svg', tint: 'blue' },
  { id: 'xmind', icon: 'Workflow', name: 'XMind', desc: '可被 XMind、MindMaster 等主流软件打开', badge: '.xmind', tint: 'green' },
  { id: 'mm', icon: 'Network', name: 'FreeMind', desc: '通用 .mm 格式，兼容 FreeMind / Freeplane / XMind', badge: '.mm', tint: 'amber' },
  { id: 'opml', icon: 'ListTree', name: 'OPML 大纲', desc: '纯文本层级大纲，适合大纲与笔记工具', badge: '.opml', tint: 'violet' },
  { id: 'md', icon: 'FileText', name: 'Markdown', desc: '带标题与列表层级的 Markdown 文档', badge: '.md', tint: 'slate' },
];

const SHORTCUT_GROUPS = [
  {
    title: '创建与编辑',
    items: [
      ['Tab', '添加子主题'],
      ['Enter', '添加同级主题（选中中心主题时添加子主题）'],
      ['F2 / 双击', '编辑所选主题'],
      ['Shift + Enter', '编辑时在主题内换行'],
      ['Delete / Backspace', '删除所选主题或关联线'],
      ['Alt + ↑ / ↓', '在同级主题中前移 / 后移'],
      ['Shift + 拖动主题', '把主题移动到另一个主题下'],
      ['Esc', '结束编辑 / 取消操作 / 关闭浮层'],
    ],
  },
  {
    title: '画布与导航',
    items: [
      ['↑ ↓ ← →', '按方向选择相邻主题'],
      ['拖动空白 / 中键 / 空格 + 拖动', '平移画布'],
      ['滚轮 / 触控板双指', '平移画布'],
      ['Ctrl + 滚轮 / 捏合', '以光标为中心缩放'],
      ['Ctrl + 0', '适应画布'],
      ['Ctrl + 1', '实际大小 100%'],
      ['Ctrl + = / −', '放大 / 缩小'],
      ['Ctrl + F', '查找主题（Enter 下一个）'],
    ],
  },
  {
    title: '通用与文件',
    items: [
      ['Ctrl + Z', '撤销'],
      ['Ctrl + Y / Ctrl + Shift + Z', '重做'],
      ['Ctrl + C / X / V', '复制 / 剪切 / 粘贴（可跨导图）'],
      ['Ctrl + S', '保存（草稿会转为 .tww 文件）'],
      ['Ctrl + Shift + S', '另存为'],
      ['Ctrl + N', '新建空白导图'],
      ['Ctrl + O', '打开 .tww 导图'],
      ['Ctrl + E', '导出与分享'],
      ['Ctrl + K', '打开所选主题的链接（或定位到链接输入框）'],
      ['Ctrl + / 或 ?', '打开本快捷键指南'],
    ],
  },
  {
    title: '窗口与置顶',
    items: [
      ['置顶按钮', '切换窗口置顶，方便对照资料'],
      ['精简小窗', '缩小为置顶小窗，依然可以拖拽与编辑'],
      ['双击标题栏', '最大化 / 还原窗口'],
      ['右键主题 / 空白', '打开上下文菜单'],
      ['双击空白', '重置所有拖动位置（没有手动位置时改为适应画布）'],
    ],
  },
];

function exportModalHtml() {
  const cards = EXPORT_CARDS.map(
    (c) => `<button type="button" class="export-card tint-${c.tint}" data-action="export-format" data-format="${c.id}">
      <span class="export-ic">${ic(c.icon)}</span>
      <span class="export-text"><b>${c.name}</b><small>${c.desc}</small></span>
      <span class="export-badge">${c.badge}</span>
    </button>`
  ).join('');
  return `<div class="modal export-modal" role="dialog" aria-modal="true" aria-label="导出与分享">
    <div class="modal-head">
      <div><div class="modal-eyebrow">EXPORT & SHARE</div><h2>导出与分享</h2><p class="modal-sub">选择一种格式，把清晰的思路带往任何地方。所有转换都在本机完成。</p></div>
      <button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ic('X')}</button>
    </div>
    <div class="export-grid">${cards}</div>
    <button type="button" class="export-native" data-action="export-format" data-format="tww">
      <span class="export-ic">${ic('Save')}</span>
      <span class="export-text"><b>原生工程文件 <em>.tww</em></b><small>完整保留布局、主题、备注、标记、关联线与手动位置，适合备份或在另一台电脑继续编辑</small></span>
      <span class="export-native-cta">另存为… ${ic('ArrowUpRight')}</span>
    </button>
    <div class="modal-foot">${ic('ShieldCheck')}离线导出，不上传任何内容</div>
  </div>`;
}

function shortcutsModalHtml() {
  const groups = SHORTCUT_GROUPS.map(
    (g) => `<div class="sc-group"><h3>${g.title}</h3><div class="sc-list">${g.items
      .map(([keys, desc]) => `<div class="sc-row"><span class="sc-desc">${desc}</span><span class="sc-keys">${keys
        .split(' / ')
        .map((k) => `<kbd>${k}</kbd>`)
        .join('<i>/</i>')}</span></div>`)
      .join('')}</div></div>`
  ).join('');
  return `<div class="modal shortcuts-modal" role="dialog" aria-modal="true" aria-label="快捷键与操作指南">
    <div class="modal-head">
      <div><div class="modal-eyebrow">SHORTCUTS</div><h2>快捷键与操作指南</h2><p class="modal-sub">与主流思维导图一致的按键习惯，让双手不必离开键盘。</p></div>
      <button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ic('X')}</button>
    </div>
    <div class="sc-grid">${groups}</div>
    <div class="sc-tip">${ic('Sparkles')}小贴士：直接拖动任意主题可以自由摆放，整个子树会跟随移动；在「画布」面板或右键空白处可以一键重置所有拖动位置。</div>
  </div>`;
}

function confirmModalHtml(m) {
  return `<div class="modal confirm-modal ${m.danger ? 'danger' : ''}" role="alertdialog" aria-modal="true">
    <div class="confirm-ic">${ic(m.danger ? 'TriangleAlert' : 'CircleHelp')}</div>
    <h2>${escapeHtml(m.title || '请确认')}</h2>
    <p>${escapeHtml(m.message || '')}</p>
    <div class="confirm-actions">
      <button type="button" class="btn btn-panel" data-action="confirm-cancel">${escapeHtml(m.cancelText || '取消')}</button>
      <button type="button" class="btn ${m.danger ? 'btn-danger' : 'btn-ink'}" data-action="confirm-ok">${escapeHtml(m.confirmText || '确定')}</button>
    </div>
  </div>`;
}

const REASON_LABEL = {
  manual: '手动保存',
  auto: '自动备份',
  'save-as': '另存为',
  restore: '恢复版本',
  'before-restore': '恢复前备份',
  recovered: '崩溃恢复',
  open: '初始版本',
  import: '导入',
};

function historyModalHtml(m) {
  let list = '';
  if (m.loading) {
    list = `<div class="hist-loading">${[0, 1, 2].map(() => `<div class="hist-skeleton"><span></span><div><i></i><i></i></div></div>`).join('')}</div>`;
  } else if (m.error) {
    list = `<div class="hist-empty"><div class="hist-empty-ic">${ic('CircleAlert')}</div><h3>无法读取版本记录</h3><p>${escapeHtml(m.error)}</p></div>`;
  } else if (!m.list || !m.list.length) {
    list = `<div class="hist-empty"><div class="hist-empty-ic">${ic('History')}</div><h3>还没有历史版本</h3><p>每次按 Ctrl+S 手动保存时都会创建一个版本，编辑过程中也会自动留下备份。</p></div>`;
  } else {
    list = `<div class="hist-list">${m.list
      .map((b, i) => {
        const label = REASON_LABEL[b.reason] || '自动备份';
        const when = formatDateTime(b.savedAt);
        const min = new Date(b.savedAt);
        const clock = `${String(min.getHours()).padStart(2, '0')}:${String(min.getMinutes()).padStart(2, '0')}`;
        return `<div class="hist-item ${i === 0 ? 'latest' : ''}">
          <span class="hist-node"></span>
          <div class="hist-main">
            <div class="hist-top"><b>${when.slice(0, 10)}</b><span class="hist-time">${clock}</span><span class="hist-chip chip-${b.reason || 'auto'}">${label}</span>${i === 0 ? '<span class="hist-latest">最新</span>' : ''}</div>
            <div class="hist-sub">${escapeHtml(b.title || '未命名导图')} · ${b.nodeCount || 1} 个主题 · 修订 #${b.rev || 0}</div>
          </div>
          <button type="button" class="btn btn-panel btn-sm hist-restore" data-action="restore-backup" data-name="${b.name}" ${b.corrupt ? 'disabled' : ''}>${ic('ArchiveRestore')}恢复</button>
        </div>`;
      })
      .join('')}</div>`;
  }
  return `<div class="modal history-modal" role="dialog" aria-modal="true" aria-label="版本历史">
    <div class="modal-head">
      <div><div class="modal-eyebrow">VERSION HISTORY</div><h2>版本历史</h2><p class="modal-sub">每次手动保存与约每 5 分钟的自动备份都会留在这里，最多保留最近 15 个版本。恢复前会先备份当前内容。</p></div>
      <button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ic('X')}</button>
    </div>
    <div class="hist-body">${list}</div>
    <div class="modal-foot">${ic('ShieldCheck')}版本快照保存在本机数据目录，不会上传</div>
  </div>`;
}

function recoveryModalHtml(m) {
  const items = (m.candidates || [])
    .map(
      (c) => `<div class="recovery-item">
        <span class="recovery-ic">${ic('FilePenLine')}</span>
        <div class="recovery-main"><b>${escapeHtml(c.title || '未命名导图')}</b><small>${c.nodeCount} 个主题 · 最后修改于 ${formatDateTime(c.updatedAt)} · ${c.draft ? '草稿' : '文件'}</small></div>
        <div class="recovery-actions">
          <button type="button" class="btn btn-ghost-danger btn-sm" data-action="recovery-discard" data-id="${escapeHtml(c.docId)}">忽略</button>
          <button type="button" class="btn btn-ink btn-sm" data-action="recovery-restore" data-id="${escapeHtml(c.docId)}">${ic('ArchiveRestore')}恢复</button>
        </div>
      </div>`
    )
    .join('');
  return `<div class="modal recovery-modal" role="dialog" aria-modal="true" aria-label="恢复未保存的修改">
    <div class="recovery-hero"><span class="recovery-hero-ic">${ic('ShieldCheck')}</span><div><div class="modal-eyebrow">CRASH RECOVERY</div><h2>发现未保存的修改</h2><p>上次退出似乎并不完整。别担心，你的内容还安全地留在这里。</p></div></div>
    <div class="recovery-list">${items}</div>
    <div class="recovery-foot">
      <span>${ic('Info')}恢复后将写回原来的位置；忽略只会清除这条恢复记录，不影响已保存的文件。</span>
      <button type="button" class="btn btn-panel btn-sm" data-action="recovery-later">稍后处理</button>
    </div>
  </div>`;
}

function errorModalHtml(m) {
  return `<div class="modal confirm-modal error-modal" role="alertdialog" aria-modal="true">
    <div class="confirm-ic">${ic('CircleAlert')}</div>
    <h2>${escapeHtml(m.title || '出了点问题')}</h2>
    <p>${escapeHtml(m.message || '操作未能完成。')}</p>
    ${m.detail ? `<div class="error-detail">${escapeHtml(m.detail)}</div>` : ''}
    <div class="confirm-actions"><button type="button" class="btn btn-ink" data-action="modal-close">知道了</button></div>
  </div>`;
}

export function modalView(state) {
  const m = state.modal;
  if (!m) return '';
  switch (m.type) {
    case 'export':
      return exportModalHtml();
    case 'shortcuts':
      return shortcutsModalHtml();
    case 'history':
      return historyModalHtml(m);
    case 'confirm':
      return confirmModalHtml(m);
    case 'recovery':
      return recoveryModalHtml(m);
    case 'error':
      return errorModalHtml(m);
    default:
      return '';
  }
}

export function modalDismissible(m) {
  return !!m && !['recovery'].includes(m.type);
}

// ---------------------------------------------------------------------------
// Small helpers exported for app.js
// ---------------------------------------------------------------------------
export function getSelectionInfo(state) {
  const doc = state.doc;
  const theme = getTheme(doc.theme);
  const sel = state.selection;
  const info = { selType: 'none', theme, node: null, rel: null, depth: 0, branchIndex: 0, parent: null, hasOffsets: false };
  walkForOffsets(doc.root, info);
  if (sel && sel.type === 'rel') {
    const rel = doc.relationships.find((r) => r.id === sel.id);
    if (rel) {
      info.selType = 'rel';
      info.rel = rel;
      info.fromNode = findNode(doc.root, rel.from);
      info.toNode = findNode(doc.root, rel.to);
    }
  } else if (sel && sel.type === 'node') {
    const locate = (node, parent, depth, branchIndex) => {
      if (node.id === sel.id) {
        info.selType = 'node';
        info.node = node;
        info.parent = parent;
        info.depth = depth;
        info.branchIndex = branchIndex;
        return true;
      }
      const kids = node.children || [];
      for (let i = 0; i < kids.length; i++) {
        if (locate(kids[i], node, depth + 1, depth === 0 ? i : branchIndex)) return true;
      }
      return false;
    };
    locate(doc.root, null, 0, 0);
    if (info.node) {
      info.visual = getNodeVisual(doc, info.node, info.depth, info.branchIndex, doc.layout, theme);
      const auto = getNodeVisual(doc, { ...info.node, style: undefined }, info.depth, info.branchIndex, doc.layout, theme);
      const shapeNames = { rounded: '圆角', pill: '胶囊', rect: '矩形', underline: '下划线', plain: '无框' };
      info.autoShapeName = shapeNames[auto.shape] || '圆角';
    }
  }
  return info;
}

function walkForOffsets(node, info) {
  if (node.offset) info.hasOffsets = true;
  for (const k of node.children || []) {
    if (info.hasOffsets) return;
    walkForOffsets(k, info);
  }
}

export function brandAssets() {
  return { brandMark, FONT_SANS, FONT_SERIF, clamp, safeFileName };
}
