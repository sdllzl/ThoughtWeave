// ThoughtWeave renderer application controller.
import { ic } from './icons.js';
import { getTheme, THEMES } from './themes.js';
import { getAppearance } from './appearances.js';
import { LAYOUT_MAP, LAYOUTS } from './catalog.js';
import { buildTemplate, TEMPLATES } from './templates.js';
import { MARKERS, MARKER_MAP } from './markers.js';
import {
  normalizeDoc, findNode, findParent, countNodes, countDescendants, walk, cloneSubtree,
} from './doc.js';
import { computeLayout, getNodeVisual } from './layouts.js';
import {
  parseImportFile, exportXMind, exportFreeMind, exportOPML, exportMarkdown, themeForLayout,
} from './formats.js';
import { docToSvg, svgToPngBase64 } from './svg.js';
import {
  uid, clamp, escapeHtml, formatClock, formatDateTime, formatLongDate, mix, withAlpha, readableOn,
  utf8ToBase64, bytesToBase64, safeFileName,
} from './util.js';
import {
  homeView, editorShellHtml, canvasView, inspectorView, popoverView, contextMenuView, modalView,
  modalDismissible, getSelectionInfo,
} from './views.js';

const api = window.tww;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
  view: 'home',
  home: {
    tab: 'templates', category: '全部', recents: [], previews: new Map(), loading: true, info: null, scrollTop: 0,
  },
  doc: null,
  filePath: null,
  isDraft: true,
  selection: null,
  editingId: null,
  undo: { can: false, label: '' },
  redo: { can: false, label: '' },
  save: { status: 'saved', at: 0, error: null },
  vt: { zoom: 1, panX: 0, panY: 0 },
  inspector: { open: true, tab: 'node' },
  settings: { inspector: true },
  appearance: 'paper',
  mini: false,
  pinned: false,
  pinSetting: false,
  maximized: false,
  popover: null,
  ctxMenu: null,
  modal: null,
  connect: null,
  search: { open: false, query: '', ids: [], index: 0 },
  drag: null,
  pan: null,
  space: false,
  lastLayout: null,
};

const app = {
  undoStack: [],
  redoStack: [],
  maxRev: 0,
  clipboard: null,
  saveTimer: null,
  saveChain: Promise.resolve(),
  editBefore: null,
  editSelectAll: false,
  confirmResolver: null,
  recoveryCandidates: [],
  historyToken: 0,
  titleTimer: null,
  lastSaveErrMsg: '',
  lastSaveErrAt: 0,
  lastRecoveryFocus: 0,
  leaving: false,
  opening: false,
  rafFit: 0,
};

let els = {};

// ===========================================================================
// Small helpers
// ===========================================================================
function snap() {
  return JSON.stringify(state.doc);
}

function basename(p) {
  return String(p || '').split(/[\\/]/).pop() || '';
}

function shortText(s, n = 16) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + '…' : t;
}

function isEditableTarget(t) {
  if (!t || !t.tagName) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable;
}

function walkOffsets(node, fn) {
  if (node.offset) fn(node);
  for (const k of node.children || []) walkOffsets(k, fn);
}

function hasAnyOffset() {
  let has = false;
  if (state.doc) walk(state.doc.root, (n) => { if (n.offset) has = true; });
  return has;
}

function locateNode(id) {
  let out = null;
  if (!state.doc || !id) return null;
  walk(state.doc.root, (node, parent, depth, branchIndex) => {
    if (!out && node.id === id) out = { node, parent, depth, branchIndex };
  });
  return out;
}

function selectedNodeInfo() {
  if (!state.doc || !state.selection || state.selection.type !== 'node') return null;
  return locateNode(state.selection.id);
}

function visualFor(info) {
  if (!info || !info.node || !state.doc) return null;
  return getNodeVisual(state.doc, info.node, info.depth, info.branchIndex, state.doc.layout, getTheme(state.doc.theme));
}

function selectionInfo() {
  return getSelectionInfo(state);
}

// ===========================================================================
// Toast / modal / popover / context menu
// ===========================================================================
function trimToasts(max) {
  const root = $('#toast-root');
  if (!root) return;
  while (root.children.length > max) root.firstElementChild.remove();
}

function toast(message, type = 'info', opts = {}) {
  const root = $('#toast-root');
  if (!root) return () => {};
  const node = document.createElement('div');
  node.className = `toast toast-${type}`;
  const iconName = type === 'success' ? 'CircleCheck' : type === 'error' ? 'CircleAlert' : type === 'warn' ? 'TriangleAlert' : 'Info';
  node.innerHTML = `${ic(iconName, 'toast-ic')}<span class="toast-msg"></span>${opts.action ? '<button type="button" class="toast-action"></button>' : ''}<button type="button" class="toast-x" aria-label="关闭">${ic('X')}</button>`;
  node.querySelector('.toast-msg').textContent = message;
  let gone = false;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 220);
  };
  if (opts.action) {
    const btn = node.querySelector('.toast-action');
    btn.textContent = opts.action.label;
    btn.addEventListener('click', () => {
      dismiss();
      try { opts.action.fn && opts.action.fn(); } catch (e) { console.error(e); }
    });
  }
  node.querySelector('.toast-x').addEventListener('click', dismiss);
  root.appendChild(node);
  const maxStack = window.innerWidth < 620 ? 1 : 4;
  while (root.children.length > maxStack) root.firstElementChild.remove();
  const dur = opts.duration ?? (type === 'error' ? 6200 : type === 'info' ? 2600 : 3500);
  if (dur > 0) setTimeout(dismiss, dur);
  return dismiss;
}

function renderModal() {
  const root = $('#modal-root');
  if (!root) return;
  const m = state.modal;
  if (!m) {
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  const settledHistory = m.type === 'history' && !m.loading;
  root.innerHTML = `<div class="modal-backdrop${settledHistory ? ' no-enter' : ''}" data-action="modal-backdrop">${modalView(state)}</div>`;
  document.body.classList.add('modal-open');
}

function cancelConfirmIfAny(result = false) {
  if (app.confirmResolver) {
    const r = app.confirmResolver;
    app.confirmResolver = null;
    r(result);
  }
}

function setModal(m) {
  cancelConfirmIfAny(false);
  state.modal = m;
  renderModal();
}

function closeModal(result = false) {
  const m = state.modal;
  if (!m) return;
  if (m.type === 'confirm') {
    const r = app.confirmResolver;
    app.confirmResolver = null;
    state.modal = null;
    renderModal();
    if (r) r(result === true);
    return;
  }
  state.modal = null;
  renderModal();
}

function confirmDialog(opts) {
  cancelConfirmIfAny(false);
  return new Promise((resolve) => {
    app.confirmResolver = resolve;
    state.modal = {
      type: 'confirm', title: opts.title, message: opts.message,
      confirmText: opts.confirmText || '确定', cancelText: opts.cancelText || '取消', danger: !!opts.danger,
    };
    renderModal();
  });
}

function showErrorModal(title, message, detail = '') {
  setModal({ type: 'error', title, message, detail });
}

function closePopover() {
  if (!state.popover) return;
  state.popover = null;
  renderPopover();
}

function closeCtx() {
  if (!state.ctxMenu) return;
  state.ctxMenu = null;
  renderCtxMenu();
}

function renderPopover() {
  const root = $('#popover-root');
  if (!root) return;
  const pop = state.popover;
  const homePop = !!pop && pop.type === 'appearance' && state.view === 'home';
  if (!pop || (!homePop && (state.view !== 'editor' || !state.doc))) {
    root.innerHTML = '';
    return;
  }
  root.innerHTML = popoverView(state, state.doc ? selectionInfo() : null);
  const popEl = root.firstElementChild;
  if (!popEl) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = popEl.getBoundingClientRect();
  let left;
  let top;
  let minTop = 52;
  if (pop.type === 'appearance') {
    const a = pop.anchor || { x: 120, y: vh - 30 };
    left = a.x - rect.width / 2;
    top = a.y - rect.height - 12;
    if (top < 12) top = 12;
    minTop = 12;
  } else if (pop.type === 'markers') {
    const a = pop.anchor || { x: vw / 2, y: vh - 80 };
    left = a.x - rect.width / 2;
    top = a.y - rect.height - 14;
    if (top < 12) top = Math.min(vh - rect.height - 12, a.y + 20);
  } else {
    const a = pop.anchor || { x: vw / 2, y: 56 };
    if (pop.type === 'layouts') left = a.x - rect.width / 2;
    else left = a.x - rect.width * 0.46;
    top = 58;
  }
  left = clamp(left, 12, Math.max(12, vw - rect.width - 12));
  top = clamp(top, minTop, Math.max(minTop, vh - rect.height - 12));
  popEl.style.left = `${Math.round(left)}px`;
  popEl.style.top = `${Math.round(top)}px`;
}

function renderCtxMenu() {
  const root = $('#ctx-root');
  if (!root) return;
  const ctx = state.ctxMenu;
  if (!ctx || state.view !== 'editor' || !state.doc) {
    root.innerHTML = '';
    return;
  }
  root.innerHTML = contextMenuView(state, selectionInfo());
  const menu = root.firstElementChild;
  if (!menu) return;
  const r = menu.getBoundingClientRect();
  let x = ctx.x;
  let y = ctx.y;
  if (x + r.width > window.innerWidth - 8) x = Math.max(8, window.innerWidth - r.width - 8);
  if (y + r.height > window.innerHeight - 8) y = Math.max(8, window.innerHeight - r.height - 8);
  menu.style.left = `${Math.round(x)}px`;
  menu.style.top = `${Math.round(y)}px`;
}

// ===========================================================================
// Home
// ===========================================================================
function renderHome(opts = {}) {
  if (state.view !== 'home') return;
  const old = $('#home-scroll');
  if (old && !opts.resetScroll) state.home.scrollTop = old.scrollTop;
  if (opts.resetScroll) state.home.scrollTop = 0;
  els.homeRoot.innerHTML = homeView(state);
  const sc = $('#home-scroll');
  if (sc) sc.scrollTop = state.home.scrollTop || 0;
}

async function refreshRecents() {
  try {
    const [listRes, prevRes] = await Promise.all([api.recent.list(), api.recent.previews()]);
    if (listRes && listRes.ok) state.home.recents = listRes.list || [];
    const map = new Map();
    if (prevRes && prevRes.ok && Array.isArray(prevRes.previews)) {
      for (const p of prevRes.previews) if (p && p.ok && p.doc) map.set(p.key, p.doc);
    }
    state.home.previews = map;
  } catch (e) {
    console.error('refreshRecents', e);
  }
  state.home.loading = false;
  if (state.view === 'home') renderHome();
}

async function removeRecentFlow(key) {
  try {
    const res = await api.doc.removeRecent(key);
    if (res && res.ok) {
      state.home.recents = (state.home.recents || []).filter((e) => e.key !== key);
      state.home.previews.delete(key);
      renderHome();
      toast('已从最近列表移除，文件本身不会被删除。', 'info');
    }
  } catch {
    toast('移除记录失败。', 'error');
  }
}

async function openRecentFlow(key) {
  if (app.opening) return;
  app.opening = true;
  try {
    const res = await api.doc.openRecent(key);
    if (!res || !res.ok) {
      if (res && (res.code === 'ENOENT' || res.code === 'MISSING')) {
        await api.doc.removeRecent(key);
        state.home.recents = (state.home.recents || []).filter((e) => e.key !== key);
        state.home.previews.delete(key);
        renderHome();
        toast('文件已不在原位置，已移除该最近记录。', 'error', { duration: 5200 });
      } else {
        showErrorModal('无法打开导图', (res && res.error) || '文件可能已被移动、删除或损坏。');
      }
      return;
    }
    openDocument(res.doc, { filePath: res.filePath, persist: false, savedHint: 'recent' });
    if (res.fromBackup) toast('主文件异常，已从最近的备份中恢复内容。', 'info', { duration: 4800 });
  } catch (e) {
    showErrorModal('无法打开导图', (e && e.message) || '发生未知错误。');
  } finally {
    app.opening = false;
  }
}

// ===========================================================================
// Document history & change propagation
// ===========================================================================
function pushUndo(beforeSnap, label, coalesce = null) {
  const now = Date.now();
  const last = app.undoStack[app.undoStack.length - 1];
  if (coalesce && last && last.coalesce === coalesce && now - last.time < 1500) {
    last.time = now;
    app.redoStack = [];
    return;
  }
  app.undoStack.push({ snapshot: beforeSnap, label, coalesce, time: now });
  if (app.undoStack.length > 120) app.undoStack.shift();
  app.redoStack = [];
}

function syncHistory() {
  state.undo.can = app.undoStack.length > 0;
  state.undo.label = state.undo.can ? app.undoStack[app.undoStack.length - 1].label : '';
  state.redo.can = app.redoStack.length > 0;
  state.redo.label = state.redo.can ? app.redoStack[app.redoStack.length - 1].label : '';
  updateTopbarMeta();
}

function bumpDoc() {
  if (!state.doc) return;
  app.maxRev = Math.max(app.maxRev || 0, Number(state.doc.rev) || 0) + 1;
  state.doc.rev = app.maxRev;
  state.doc.updatedAt = Date.now();
}

function scheduleTitleSync() {
  clearTimeout(app.titleTimer);
  app.titleTimer = setTimeout(() => {
    if (state.doc && state.view === 'editor') {
      api.win.setTitle(`${state.doc.title || '未命名导图'} — ThoughtWeave`).catch(() => {});
    }
  }, 180);
}

function forceTitleInputs() {
  if (!state.doc) return;
  if (els.titleInput && document.activeElement !== els.titleInput) els.titleInput.value = state.doc.title || '';
  if (els.titleInput && document.activeElement === els.titleInput && els.titleInput.value !== (state.doc.title || '')) els.titleInput.value = state.doc.title || '';
  if (els.miniTitle) els.miniTitle.textContent = state.doc.title || '未命名导图';
}

function afterDocChange(opts = {}) {
  if (!state.doc) return;
  if (state.doc.titleAuto) state.doc.title = (state.doc.root.text || '').trim() || '未命名导图';
  forceTitleInputs();
  scheduleTitleSync();
  const mode = opts.render || 'all';
  if (mode === 'all' || mode === 'canvas') renderCanvas();
  if (mode === 'all' || mode === 'inspector') renderInspector();
  updateTopbarMeta();
  updateDockState();
  if (opts.save !== false) scheduleSave();
}

function applyDoc(label, fn, opts = {}) {
  if (!state.doc) return false;
  const before = snap();
  fn(state.doc);
  if (snap() === before) return false;
  pushUndo(before, label, opts.coalesce || null);
  bumpDoc();
  afterDocChange(opts);
  return true;
}

function ensureSelectionValid() {
  if (!state.doc) return;
  const sel = state.selection;
  if (!sel) return;
  if (sel.type === 'node') {
    if (!findNode(state.doc.root, sel.id)) state.selection = { type: 'node', id: state.doc.root.id };
  } else if (sel.type === 'rel') {
    if (!state.doc.relationships.some((r) => r.id === sel.id)) state.selection = { type: 'node', id: state.doc.root.id };
  }
}

function undo(commitFirst = true) {
  if (!state.doc) return;
  if (commitFirst && state.editingId) finishEdit(false);
  const entry = app.undoStack.pop();
  if (!entry) return;
  app.redoStack.push({ snapshot: snap(), label: entry.label, coalesce: null, time: Date.now() });
  closePopover();
  closeCtx();
  state.doc = JSON.parse(entry.snapshot);
  state.editingId = null;
  ensureSelectionValid();
  bumpDoc();
  forceTitleInputs();
  scheduleTitleSync();
  syncHistory();
  renderCanvas();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
  scheduleSave();
}

function redo() {
  if (!state.doc) return;
  if (state.editingId) finishEdit(false);
  const entry = app.redoStack.pop();
  if (!entry) return;
  app.undoStack.push({ snapshot: snap(), label: entry.label, coalesce: null, time: Date.now() });
  closePopover();
  closeCtx();
  state.doc = JSON.parse(entry.snapshot);
  state.editingId = null;
  ensureSelectionValid();
  bumpDoc();
  forceTitleInputs();
  scheduleTitleSync();
  syncHistory();
  renderCanvas();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
  scheduleSave();
}

// ===========================================================================
// Saving & data safety
// ===========================================================================
function saveDetail() {
  const st = state.save;
  if (st.status === 'saving') return { text: '保存中…', cls: 'saving', tip: '正在写入本地文件…' };
  if (st.status === 'error') return { text: '保存失败 · 重试', cls: 'error', tip: `保存失败，点击重试${st.error ? '：' + st.error : ''}` };
  if (state.isDraft) {
    return {
      text: st.at ? `草稿已保存 ${formatClock(st.at)}` : '草稿已保存',
      cls: 'draft',
      tip: '草稿已自动保存在本机数据目录；按 Ctrl+S 可另存为 .tww 文件',
    };
  }
  return {
    text: st.at ? `已保存 ${formatClock(st.at)}` : '已保存',
    cls: 'saved',
    tip: state.filePath ? `已安全保存到 ${state.filePath}` : '文件已安全写入磁盘',
  };
}

function updateSavePill() {
  const pill = els.savePill;
  if (!pill) return;
  const d = saveDetail();
  pill.className = `save-pill is-${d.cls}`;
  pill.dataset.tip = d.tip;
  pill.setAttribute('aria-label', `${d.text}。${d.tip}`);
  const t = $('#save-text', pill);
  if (t) t.textContent = d.text;
}

function handleSaveError(msg) {
  const now = Date.now();
  if (app.lastSaveErrMsg === msg && now - app.lastSaveErrAt < 5000) return;
  app.lastSaveErrMsg = msg;
  app.lastSaveErrAt = now;
  toast(`保存失败：${msg}`, 'error', {
    duration: 6800,
    action: { label: '另存为…', fn: () => { saveAsFlow(false); } },
  });
}

function scheduleSave() {
  if (!state.doc) return;
  state.save.status = 'saving';
  updateSavePill();
  clearTimeout(app.saveTimer);
  app.saveTimer = setTimeout(() => {
    app.saveTimer = null;
    enqueueSave({ reason: 'auto' });
  }, 220);
}

function enqueueSave(opts = {}) {
  const run = async () => {
    if (!state.doc) return { ok: false, canceled: true };
    const doc = state.doc;
    const docId = doc.id;
    const wasDraft = state.isDraft;
    const filePath = wasDraft ? null : state.filePath;
    if (state.doc && state.doc.id === docId) {
      state.save.status = 'saving';
      updateSavePill();
    }
    let res;
    try {
      res = await api.doc.save({ doc, filePath, reason: opts.reason || 'auto', forceBackup: !!opts.forceBackup });
    } catch (e) {
      res = { ok: false, error: (e && e.message) || '保存失败' };
    }
    if (state.doc && state.doc.id === docId) {
      if (res && res.ok) {
        state.save = { status: 'saved', at: res.savedAt || Date.now(), error: null };
      } else {
        state.save = { status: 'error', at: state.save.at, error: (res && res.error) || '保存失败' };
        handleSaveError((res && res.error) || '保存失败');
      }
      updateSavePill();
    }
    return res;
  };
  app.saveChain = app.saveChain.then(run, run);
  return app.saveChain;
}

async function flushSave() {
  if (!state.doc) return { ok: true };
  if (state.editingId) finishEdit(false);
  clearTimeout(app.saveTimer);
  app.saveTimer = null;
  let res = await enqueueSave({ reason: 'auto' });
  if (!res || !res.ok) {
    await new Promise((r) => setTimeout(r, 120));
    res = await enqueueSave({ reason: 'auto' });
  }
  return res;
}

async function saveAsFlow(manual = true) {
  if (!state.doc) return { ok: false };
  if (state.editingId) finishEdit(false);
  clearTimeout(app.saveTimer);
  app.saveTimer = null;
  await app.saveChain.catch(() => {});
  let res;
  try {
    res = await api.doc.saveAs({
      doc: state.doc,
      oldFilePath: state.filePath,
      oldDraft: state.isDraft,
      suggestedName: state.doc.title,
    });
  } catch (e) {
    res = { ok: false, error: (e && e.message) || '保存失败' };
  }
  if (!res || res.canceled) return res || { ok: false, canceled: true };
  if (res.ok) {
    state.filePath = res.path;
    state.isDraft = false;
    state.save = { status: 'saved', at: res.savedAt || Date.now(), error: null };
    updateSavePill();
    updateTopbarMeta();
    toast(`已保存 · ${basename(res.path)}`, 'success', {
      duration: 4600,
      action: { label: '在文件夹中显示', fn: () => api.win.showItem(res.path) },
    });
  } else {
    const msg = res.error || '保存失败';
    state.save = { status: 'error', at: state.save.at, error: msg };
    updateSavePill();
    toast(`保存失败：${msg}`, 'error', { duration: 6500 });
  }
  return res;
}

async function saveNow(opts = {}) {
  if (!state.doc) return { ok: false };
  if (state.editingId) finishEdit(false);
  clearTimeout(app.saveTimer);
  app.saveTimer = null;
  if (state.isDraft) return saveAsFlow(false);
  const res = await enqueueSave({ forceBackup: true, reason: 'manual' });
  if (opts.manual !== false) {
    if (res && res.ok) {
      if (res.backupCreated) toast('已保存，并留下一个历史版本', 'success');
      else toast('文件已是最新状态', 'success', { duration: 2000 });
    } else {
      toast(`保存失败：${(res && res.error) || '未知错误'}`, 'error', {
        duration: 6500,
        action: { label: '另存为…', fn: () => { saveAsFlow(false); } },
      });
    }
  }
  return res;
}

// ===========================================================================
// Editor rendering
// ===========================================================================
function chromeTokens(theme) {
  const dark = theme.mode === 'dark';
  const chrome = dark ? mix(theme.bg, '#ffffff', 0.06) : mix(theme.bg, '#ffffff', 0.72);
  const chrome2 = dark ? mix(theme.bg, '#ffffff', 0.1) : mix(theme.bg, '#ffffff', 0.5);
  const border = dark ? mix(theme.bg, '#ffffff', 0.16) : mix(theme.border, '#000000', 0.05);
  const tokens = {
    '--ed-bg': theme.bg,
    '--ed-chrome': chrome,
    '--ed-chrome2': chrome2,
    '--ed-glass': withAlpha(chrome, dark ? 0.84 : 0.86),
    '--ed-border': border,
    '--ed-text': theme.text,
    '--ed-muted': theme.muted,
    '--ed-accent': theme.accent,
    '--ed-accent-ink': readableOn(theme.accent),
    '--ed-hover': withAlpha(theme.text, dark ? 0.1 : 0.065),
    '--ed-active': withAlpha(theme.text, dark ? 0.16 : 0.1),
    '--ed-input': dark ? withAlpha('#000000', 0.24) : withAlpha('#000000', 0.045),
    '--ed-sel': theme.accent,
    '--ed-shadow': dark ? '0 24px 60px rgba(0,0,0,.56)' : '0 22px 54px rgba(50,36,20,.18)',
    '--ed-card-shadow': dark ? '0 6px 18px rgba(0,0,0,.28)' : '0 6px 18px rgba(50,36,20,.08)',
  };
  return { tokens, dark };
}

function applyTokens(el, tokens, dark) {
  if (!el) return;
  for (const [k, v] of Object.entries(tokens)) el.style.setProperty(k, v);
  el.classList.toggle('mode-dark', !!dark);
  el.classList.toggle('mode-light', !dark);
}

function applyOverlayTokens(theme) {
  const { tokens, dark } = chromeTokens(theme);
  for (const el of [els.popoverRoot, els.ctxRoot, els.modalRoot]) applyTokens(el, tokens, dark);
}

function applyEditorChrome(theme) {
  if (!els.editorRoot) return;
  const dark = theme.mode === 'dark';
  const { tokens } = chromeTokens(theme);
  applyTokens(els.editorRoot, tokens, dark);
  els.editorRoot.dataset.mode = dark ? 'dark' : 'light';
  // Overlays (pickers, context menu, modals) live outside the editor root, so they receive the same tokens explicitly.
  applyOverlayTokens(theme);
  els.canvasBg.className = `canvas-bg deco-${theme.decoration || 'none'}`;
  els.canvasBg.style.backgroundColor = theme.bg;
  els.canvasBg.style.setProperty('--deco-a', withAlpha(theme.palette[0], dark ? 0.2 : 0.14));
  els.canvasBg.style.setProperty('--deco-b', withAlpha(theme.palette[2] || theme.palette[1], dark ? 0.16 : 0.1));
  els.canvasBg.style.setProperty('--deco-line', withAlpha(theme.text, dark ? 0.065 : 0.06));
}

function applyTransform() {
  if (!els.world) return;
  const v = state.vt;
  els.world.style.transform = `translate(${v.panX}px, ${v.panY}px) scale(${v.zoom})`;
  if (els.zoomValue) els.zoomValue.textContent = `${Math.round(v.zoom * 100)}%`;
}

function setZoomAt(z2, clientX, clientY) {
  const rect = els.canvasWrap.getBoundingClientRect();
  const next = clamp(z2, 0.2, 2.8);
  const cx = clientX == null ? rect.left + rect.width / 2 : clientX;
  const cy = clientY == null ? rect.top + rect.height / 2 : clientY;
  const mx = cx - rect.left;
  const my = cy - rect.top;
  const v = state.vt;
  const wx = (mx - v.panX) / v.zoom;
  const wy = (my - v.panY) / v.zoom;
  v.zoom = next;
  v.panX = mx - wx * next;
  v.panY = my - wy * next;
  applyTransform();
}

function zoomStep(factor) {
  setZoomAt(state.vt.zoom * factor);
}

function zoomTo(z) {
  setZoomAt(z);
}

function fitView() {
  if (state.view !== 'editor' || !state.doc || !state.lastLayout || !els.canvasWrap) return;
  const w = els.canvasWrap.clientWidth;
  const h = els.canvasWrap.clientHeight;
  if (w < 20 || h < 20) return;
  const b = state.lastLayout.bounds;
  const mini = state.mini;
  const padX = mini ? 22 : 54;
  const padTop = mini ? 44 : 30;
  const padBottom = mini ? 22 : (h < 520 ? 68 : 88);
  const availW = Math.max(80, w - padX * 2);
  const availH = Math.max(60, h - padTop - padBottom);
  const bw = Math.max(1, b.width);
  const bh = Math.max(1, b.height);
  let z = Math.min(availW / bw, availH / bh, mini ? 1.0 : 1.08);
  z = clamp(z, 0.2, 2.8);
  const cx = b.minX + b.width / 2;
  const cy = b.minY + b.height / 2;
  state.vt.zoom = z;
  state.vt.panX = w / 2 - cx * z;
  state.vt.panY = padTop + availH / 2 - cy * z;
  applyTransform();
}

function scheduleFit() {
  cancelAnimationFrame(app.rafFit);
  app.rafFit = requestAnimationFrame(() => {
    app.rafFit = 0;
    fitView();
  });
}

function revealNode(id) {
  const p = state.lastLayout && state.lastLayout.nodes.get(id);
  if (!p || !els.canvasWrap) return;
  const w = els.canvasWrap.clientWidth;
  const h = els.canvasWrap.clientHeight;
  const v = state.vt;
  const sx = p.x * v.zoom + v.panX;
  const sy = p.y * v.zoom + v.panY;
  const mX = 64;
  const topM = 48;
  const botM = state.mini ? 20 : 90;
  let dx = 0;
  let dy = 0;
  if (sx < mX) dx = mX - sx;
  else if (sx > w - mX) dx = w - mX - sx;
  if (sy < topM) dy = topM - sy;
  else if (sy > h - botM) dy = h - botM - sy;
  if (dx || dy) {
    v.panX += dx;
    v.panY += dy;
    applyTransform();
  }
}

function centerOnNode(id) {
  const p = state.lastLayout && state.lastLayout.nodes.get(id);
  if (!p || !els.canvasWrap) return;
  const w = els.canvasWrap.clientWidth;
  const h = els.canvasWrap.clientHeight;
  const v = state.vt;
  if (v.zoom < 0.72) v.zoom = 0.9;
  v.panX = w / 2 - p.x * v.zoom;
  v.panY = (h - (state.mini ? 0 : 54)) / 2 - p.y * v.zoom;
  applyTransform();
}

function renderCanvas() {
  if (!state.doc || state.view !== 'editor') return;
  const L = computeLayout(state.doc);
  state.lastLayout = L;
  applyEditorChrome(L.theme);
  const v = canvasView(state, L);
  els.edgeSvg.innerHTML = v.edgesHtml;
  els.nodesLayer.innerHTML = v.nodesHtml;
  els.labelLayer.innerHTML = v.labelsHtml;
  els.canvasInfo.textContent = `${countNodes(state.doc.root)} 个主题`;
  updateModeBanner();
  applyTransform();
  if (state.editingId) {
    const ta = els.nodesLayer.querySelector('.node-input');
    if (ta) {
      attachNodeInput(ta);
      ta.focus({ preventScroll: true });
      if (app.editSelectAll) {
        ta.select();
        app.editSelectAll = false;
      } else {
        const len = ta.value.length;
        try { ta.setSelectionRange(len, len); } catch {}
      }
    }
  }
}

function renderInspector() {
  if (!els.inspector) return;
  // The side panel is hidden purely by a root class, so both the topbar toggle and the panel's own close button collapse it.
  if (els.editorRoot) els.editorRoot.classList.toggle('insp-closed', !state.inspector.open);
  if (!state.doc) {
    els.inspector.innerHTML = '';
    return;
  }
  els.inspector.innerHTML = inspectorView(state, selectionInfo());
}

function updateTopbarMeta() {
  if (!els.editorRoot || !state.doc) return;
  const doc = state.doc;
  const l = LAYOUT_MAP[doc.layout] || LAYOUT_MAP.mindmap;
  const theme = getTheme(doc.theme);
  if (els.layoutLabel) els.layoutLabel.textContent = l.name;
  if (els.themeLabel) els.themeLabel.textContent = theme.name;
  if (els.themeDots) els.themeDots.innerHTML = [theme.rootFill, ...theme.palette.slice(0, 3)].map((c) => `<i style="background:${c}"></i>`).join('');
  if (els.btnUndo) {
    els.btnUndo.disabled = !state.undo.can;
    els.btnUndo.dataset.tip = state.undo.can ? `撤销「${state.undo.label}」 · Ctrl Z` : '撤销 · Ctrl Z';
  }
  if (els.btnRedo) {
    els.btnRedo.disabled = !state.redo.can;
    els.btnRedo.dataset.tip = state.redo.can ? `重做「${state.redo.label}」 · Ctrl Y` : '重做 · Ctrl Y';
  }
  if (els.btnPin) {
    els.btnPin.classList.toggle('active', state.mini ? true : state.pinSetting);
    els.btnPin.dataset.tip = state.pinSetting ? '取消窗口置顶' : '窗口置顶';
  }
  if (els.btnMini) els.btnMini.classList.toggle('active', state.mini);
  if (els.btnInspector) {
    els.btnInspector.classList.toggle('active', !!state.inspector.open && !state.mini);
    els.btnInspector.dataset.tip = state.inspector.open ? '收起外观与画布面板' : '展开外观与画布面板';
    els.btnInspector.setAttribute('aria-expanded', String(!!state.inspector.open));
  }
  if (els.btnWinMax) {
    els.btnWinMax.innerHTML = state.maximized ? ic('Copy') : ic('Square');
    els.btnWinMax.title = state.maximized ? '还原' : '最大化';
    els.btnWinMax.setAttribute('aria-label', state.maximized ? '还原' : '最大化');
  }
  if (els.miniTitle) els.miniTitle.textContent = doc.title || '未命名导图';
  document.documentElement.classList.toggle('mini-mode-active', !!state.mini);
  updateSavePill();
}

function updateDockState() {
  if (!els.dock) return;
  const sel = state.selection;
  const info = state.doc ? selectedNodeInfo() : null;
  const hasNode = !!(info && info.node);
  const isRoot = hasNode && info.depth === 0;
  const rel = sel && sel.type === 'rel' ? state.doc.relationships.find((r) => r.id === sel.id) : null;
  $$('.dock-btn', els.dock).forEach((btn) => {
    const action = btn.dataset.action;
    let enabled = false;
    if (['add-child', 'add-sibling', 'toggle-note', 'open-markers', 'add-relation'].includes(action)) enabled = hasNode;
    else if (action === 'delete-selected') enabled = (hasNode && !isRoot) || !!rel;
    btn.disabled = !enabled;
    btn.classList.toggle('active', (action === 'add-relation' && !!state.connect) || (action === 'toggle-note' && !!(info && info.node && info.node.note) && hasNode) || (action === 'open-markers' && state.popover && state.popover.type === 'markers'));
  });
}

function updateModeBanner() {
  const b = els.modeBanner;
  if (!b) return;
  if (state.connect && state.doc) {
    const n = findNode(state.doc.root, state.connect.fromId);
    b.innerHTML = `<span class="mb-dot"></span><span class="mb-text">从「${escapeHtml(shortText(n ? n.text : '', 14))}」出发，点击另一个主题建立关联</span><span class="mb-hint">Esc 取消</span><button type="button" class="mb-x" data-action="cancel-connect" aria-label="取消">${ic('X')}</button>`;
    b.classList.remove('hidden');
  } else {
    b.classList.add('hidden');
    b.innerHTML = '';
  }
}

// ===========================================================================
// Editor shell & theme / settings
// ===========================================================================
function buildEditorShell() {
  $('#editor-root').innerHTML = editorShellHtml();
  els = {
    ...els,
    homeRoot: $('#home-root'),
    editorRoot: $('#editor-root'),
    editor: $('#editor'),
    topbar: $('#topbar'),
    titleInput: $('#doc-title'),
    savePill: $('#save-pill'),
    layoutLabel: $('#layout-label'),
    themeLabel: $('#theme-label'),
    themeDots: $('#theme-dots'),
    btnUndo: $('#btn-undo'),
    btnRedo: $('#btn-redo'),
    btnPin: $('#btn-pin'),
    btnMini: $('#btn-mini'),
    btnInspector: $('#btn-inspector'),
    btnExport: $('#btn-export'),
    btnWinMax: $('#btn-win-max'),
    miniBar: $('#mini-bar'),
    miniTitle: $('#mini-title'),
    workspace: $('.workspace'),
    canvasWrap: $('#canvas-wrap'),
    canvasBg: $('#canvas-bg'),
    world: $('#world'),
    edgeSvg: $('#edge-svg'),
    nodesLayer: $('#nodes-layer'),
    labelLayer: $('#label-layer'),
    zoomDock: $('#zoom-dock'),
    zoomValue: $('#zoom-value'),
    modeBanner: $('#mode-banner'),
    dock: $('#dock'),
    canvasInfo: $('#canvas-info'),
    inspector: $('#inspector'),
    searchBar: $('#search-bar'),
    searchInput: $('#search-input'),
    searchCount: $('#search-count'),
    modalRoot: $('#modal-root'),
    popoverRoot: $('#popover-root'),
    ctxRoot: $('#ctx-root'),
    toastRoot: $('#toast-root'),
  };
}

async function loadPrefs() {
  try {
    const res = await api.settings.get();
    if (res && res.ok && res.settings) {
      state.settings = res.settings;
      state.appearance = getAppearance(res.settings.appearance).id;
      state.pinSetting = !!res.settings.alwaysOnTop;
      state.pinned = state.pinSetting;
      state.inspector.open = res.settings.inspector !== false && window.innerWidth >= 1080;
    }
  } catch {}
}

function persistInspectorPref() {
  state.settings.inspector = !!state.inspector.open;
  api.settings.set({ inspector: !!state.inspector.open }).catch(() => {});
}

// App-level appearance (home gallery / sidebar / overlays shown on the home screen).
// Mind-map colours and the editor shell stay driven by the document theme (applyEditorChrome).
function applyAppearance(id, opts = {}) {
  const a = getAppearance(id);
  state.appearance = a.id;
  const root = document.documentElement;
  root.dataset.appearance = a.id;
  for (const [k, v] of Object.entries(a.vars)) root.style.setProperty(k, v);
  if (state.view === 'home') applyOverlayTokens(a.overlay);
  if (opts.persist) {
    state.settings.appearance = a.id;
    api.settings.set({ appearance: a.id }).catch(() => {});
  }
}

function toggleInspector() {
  if (!state.doc || state.mini) return;
  state.inspector.open = !state.inspector.open;
  persistInspectorPref();
  closePopover();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
  requestAnimationFrame(() => fitView());
}

function applyMiniLayout() {
  if (!els.editorRoot) return;
  els.editorRoot.classList.toggle('mini-mode', state.mini);
  if (state.mini) {
    closePopover();
    closeCtx();
    closeSearch(true);
    // In the compact window even one lingering export toast shouldn't cover the map.
    trimToasts(1);
  }
  updateTopbarMeta();
  updateDockState();
  requestAnimationFrame(() => fitView());
  setTimeout(() => { if (state.view === 'editor') fitView(); }, 260);
}

async function enterMiniFlow() {
  if (!state.doc || state.mini) return;
  if (state.editingId) finishEdit(false);
  if (state.connect) cancelConnect(false);
  state.mini = true;
  state.pinned = true;
  state.popover = null;
  renderPopover();
  renderCanvas();
  applyMiniLayout();
  try {
    const res = await api.win.setMini(true);
    if (!res || !res.ok) {
      state.mini = false;
      applyMiniLayout();
    }
  } catch {
    state.mini = false;
    applyMiniLayout();
  }
}

async function exitMiniFlow() {
  if (!state.doc) return;
  try {
    const res = await api.win.setMini(false);
    if (res && res.ok) {
      state.mini = false;
      state.pinned = !!res.pinned;
    }
  } catch {}
  applyMiniLayout();
}

async function togglePinFlow() {
  if (!state.doc) return;
  try {
    const res = await api.win.setPin(!state.pinSetting);
    if (res && res.ok) {
      state.pinSetting = !!res.setting;
      state.pinned = state.mini ? true : !!res.pinned;
      updateTopbarMeta();
      toast(state.pinSetting ? '窗口已置顶，可对照其他资料使用' : '已取消窗口置顶', 'info', { duration: 1700 });
    }
  } catch {}
}

// ===========================================================================
// Opening / leaving documents
// ===========================================================================
function openDocument(rawDoc, opts = {}) {
  const doc = normalizeDoc(rawDoc);
  cancelConfirmIfAny(false);
  state.doc = doc;
  state.filePath = opts.filePath || null;
  state.isDraft = !state.filePath;
  state.view = 'editor';
  state.mini = false;
  state.editingId = null;
  state.selection = { type: 'node', id: doc.root.id };
  state.connect = null;
  state.popover = null;
  state.ctxMenu = null;
  state.modal = null;
  state.search = { open: false, query: '', ids: [], index: 0 };
  state.drag = null;
  state.pan = null;
  state.space = false;
  state.undo = { can: false, label: '' };
  state.redo = { can: false, label: '' };
  state.save = { status: 'saved', at: 0, error: null };
  app.undoStack = [];
  app.redoStack = [];
  app.maxRev = Number(doc.rev) || 0;
  app.editBefore = null;
  app.editSelectAll = false;
  app.historyToken++;
  app.lastSaveErrMsg = '';
  els.editorRoot.classList.remove('mini-mode');
  state.inspector.open = state.settings.inspector !== false && window.innerWidth >= 1080;
  state.inspector.tab = 'node';
  state.vt = { zoom: 1, panX: 0, panY: 0 };
  state.home.scrollTop = 0;

  els.homeRoot.classList.add('hidden');
  els.editorRoot.classList.remove('hidden');
  document.documentElement.dataset.view = 'editor';
  els.titleInput.value = doc.title || '';
  els.miniTitle.textContent = doc.title || '未命名导图';
  els.searchBar.classList.add('hidden');
  els.searchInput.value = '';
  els.canvasWrap.classList.remove('connecting', 'panning');
  renderModal();
  renderPopover();
  renderCtxMenu();
  syncHistory();
  renderCanvas();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
  scheduleTitleSync();
  scheduleFit();
  if (opts.persist) {
    enqueueSave({ reason: opts.reason || 'open', forceBackup: !!opts.forceBackup });
  } else {
    state.save.at = 0;
    updateSavePill();
  }
}

async function goHome() {
  if (app.leaving) return;
  app.leaving = true;
  try {
    if (state.editingId) finishEdit(false);
    if (state.doc) await flushSave();
    if (state.mini) {
      try { await api.win.setMini(false); } catch {}
      state.mini = false;
    }
    state.doc = null;
    state.filePath = null;
    state.isDraft = true;
    state.view = 'home';
    state.selection = null;
    state.editingId = null;
    state.connect = null;
    state.search = { open: false, query: '', ids: [], index: 0 };
    state.drag = null;
    state.pan = null;
    state.lastLayout = null;
    app.undoStack = [];
    app.redoStack = [];
    app.editBefore = null;
    cancelConfirmIfAny(false);
    state.modal = null;
    state.popover = null;
    state.ctxMenu = null;
    renderModal();
    renderPopover();
    renderCtxMenu();
    els.editorRoot.classList.add('hidden');
    els.editorRoot.classList.remove('mini-mode');
    els.homeRoot.classList.remove('hidden');
    document.documentElement.dataset.view = 'home';
    applyAppearance(state.appearance);
    document.documentElement.classList.remove('mini-mode-active');
    api.win.setTitle('ThoughtWeave').catch(() => {});
    state.home.tab = state.home.tab || 'templates';
    state.home.scrollTop = 0;
    state.home.loading = true;
    renderHome({ resetScroll: true });
    await refreshRecents();
  } finally {
    app.leaving = false;
  }
}

async function newBlankFlow() {
  if (app.leaving) return;
  if (state.view === 'editor' && state.doc) await flushSave();
  const doc = buildTemplate('blank');
  openDocument(doc, { persist: true, reason: 'open' });
}

async function openTemplateFlow(id) {
  const tpl = TEMPLATES.find((t) => t.id === id);
  if (!tpl) return;
  if (state.view === 'editor' && state.doc) await flushSave();
  const doc = buildTemplate(id);
  openDocument(doc, { persist: true, reason: 'open' });
}

async function importPicked(picked) {
  let parsed;
  try {
    parsed = parseImportFile(picked);
  } catch (e) {
    showErrorModal('无法导入该文件', (e && e.message) || '文件格式无法识别。', picked && picked.name ? picked.name : '');
    return;
  }
  if (state.view === 'editor' && state.doc) await flushSave();
  openDocument(parsed.doc, { persist: false });
  await enqueueSave({ reason: 'import' });
  toast(`已导入「${picked.name}」 · ${countNodes(parsed.doc.root)} 个主题`, 'success', { duration: 3400 });
}

async function importFlow() {
  let picked;
  try {
    picked = await api.fs.pickImport();
  } catch (e) {
    toast('无法打开文件选择器。', 'error');
    return;
  }
  if (!picked || picked.canceled) return;
  if (!picked.ok) {
    showErrorModal('无法读取文件', picked.error || '读取文件失败。');
    return;
  }
  await importPicked(picked);
}

async function openFileDialogFlow() {
  if (app.leaving) return;
  if (state.view === 'editor' && state.doc) await flushSave();
  let res;
  try {
    res = await api.doc.openDialog();
  } catch (e) {
    showErrorModal('无法打开导图', (e && e.message) || '打开文件失败。');
    return;
  }
  if (!res || res.canceled) return;
  if (!res.ok) {
    showErrorModal('无法打开导图', res.error || '文件可能已损坏或不是 ThoughtWeave 导图。');
    return;
  }
  openDocument(res.doc, { filePath: res.path, persist: false });
  if (res.fromBackup) toast('主文件异常，已从最近的备份中恢复内容。', 'info', { duration: 4800 });
}

async function openPathFlow(filePath) {
  if (!filePath) return;
  if (state.view === 'editor' && state.doc) await flushSave();
  try {
    const res = await api.doc.openPath(filePath);
    if (res && res.ok) {
      openDocument(res.doc, { filePath: res.path, persist: false });
      if (res.fromBackup) toast('主文件异常，已从最近的备份中恢复内容。', 'info', { duration: 4800 });
    } else if (res && !res.canceled) {
      showErrorModal('无法打开导图', res.error || '文件可能已损坏。', filePath);
    }
  } catch (e) {
    showErrorModal('无法打开导图', (e && e.message) || '打开文件失败。', filePath);
  }
}

// ===========================================================================
// Node editing & tree operations
// ===========================================================================
function autoGrowTextarea(ta) {
  const wrap = ta.closest('.node');
  const base = wrap ? parseFloat(wrap.style.height) || 0 : 0;
  ta.style.height = 'auto';
  ta.style.height = `${Math.max(base, ta.scrollHeight + 2)}px`;
}

function attachNodeInput(ta) {
  ta.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      finishEdit(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      finishEdit(false);
      addChild();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finishEdit(true);
    }
  });
  ta.addEventListener('blur', () => {
    if (state.editingId) finishEdit(false);
  });
  ta.addEventListener('input', () => autoGrowTextarea(ta));
}

function startEdit(id, opts = {}) {
  if (!state.doc) return;
  const node = findNode(state.doc.root, id);
  if (!node) return;
  if (state.connect) cancelConnect(false);
  if (state.editingId && state.editingId !== id) finishEdit(false);
  if (!opts.fromAdd) app.editBefore = snap();
  state.selection = { type: 'node', id };
  state.inspector.tab = 'node';
  state.editingId = id;
  app.editSelectAll = !!opts.selectAll;
  closePopover();
  renderCanvas();
  renderInspector();
  updateDockState();
  updateTopbarMeta();
}

function finishEdit(cancel = false) {
  const id = state.editingId;
  if (!id || !state.doc) return;
  const ta = els.nodesLayer.querySelector('.node-input');
  const raw = ta ? ta.value : null;
  const before = app.editBefore;
  state.editingId = null;
  app.editBefore = null;
  let changed = false;
  if (!cancel && ta) {
    const node = findNode(state.doc.root, id);
    if (node) {
      const cleaned = String(raw ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
      const newText = cleaned || (node.text && node.text.trim()) || (id === state.doc.root.id ? '中心主题' : '未命名主题');
      if (newText !== node.text) {
        node.text = newText;
        changed = true;
        if (state.doc.titleAuto && id === state.doc.root.id) state.doc.title = newText || '未命名导图';
      }
    }
  }
  if (changed && before && snap() !== before) {
    pushUndo(before, '编辑主题');
    bumpDoc();
    afterDocChange({});
  } else {
    syncHistory();
    renderCanvas();
    renderInspector();
    updateDockState();
  }
}

function addChild(parentId) {
  if (!state.doc) return;
  if (state.editingId) finishEdit(false);
  const pid = parentId || (state.selection && state.selection.type === 'node' ? state.selection.id : state.doc.root.id);
  const parent = findNode(state.doc.root, pid) || state.doc.root;
  const newId = uid('n');
  let created = false;
  applyDoc('添加子主题', (doc) => {
    const p = findNode(doc.root, parent.id) || doc.root;
    if (!p.children) p.children = [];
    p.children.push({ id: newId, text: '新主题', children: [] });
    if (p.collapsed) p.collapsed = false;
    created = true;
  }, { render: 'none' });
  if (!created) return;
  state.selection = { type: 'node', id: newId };
  state.inspector.tab = 'node';
  app.editBefore = snap();
  state.editingId = newId;
  app.editSelectAll = true;
  closePopover();
  renderCanvas();
  renderInspector();
  updateDockState();
  updateTopbarMeta();
  if (state.mini) fitView();
  else revealNode(newId);
}

function addSibling() {
  if (!state.doc) return;
  const sel = state.selection;
  if (!sel || sel.type !== 'node') return;
  const info = locateNode(sel.id);
  if (!info) return;
  if (!info.parent) {
    addChild(sel.id);
    return;
  }
  const newId = uid('n');
  const after = info.node.id;
  let created = false;
  applyDoc('添加同级主题', (doc) => {
    const par = findParent(doc.root, after);
    if (!par) return;
    const idx = par.children.findIndex((c) => c.id === after);
    if (idx < 0) return;
    par.children.splice(idx + 1, 0, { id: newId, text: '新主题', children: [] });
    created = true;
  }, { render: 'none' });
  if (!created) return;
  state.selection = { type: 'node', id: newId };
  state.inspector.tab = 'node';
  app.editBefore = snap();
  state.editingId = newId;
  app.editSelectAll = true;
  closePopover();
  renderCanvas();
  renderInspector();
  updateDockState();
  updateTopbarMeta();
  if (state.mini) fitView();
  else revealNode(newId);
}

function reorderSelected(delta) {
  const info = selectedNodeInfo();
  if (!info || !info.parent) return;
  const par = info.parent;
  const idx = par.children.findIndex((c) => c.id === info.node.id);
  const next = idx + delta;
  if (next < 0 || next >= par.children.length) return;
  applyDoc(delta < 0 ? '上移主题' : '下移主题', (doc) => {
    const p = findParent(doc.root, info.node.id);
    if (!p) return;
    const i = p.children.findIndex((c) => c.id === info.node.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= p.children.length) return;
    const [item] = p.children.splice(i, 1);
    p.children.splice(j, 0, item);
  }, {});
}

function deleteSelected() {
  if (!state.doc) return;
  const sel = state.selection;
  if (!sel) return;
  if (sel.type === 'rel') {
    deleteRel(sel.id);
    return;
  }
  if (sel.type !== 'node') return;
  if (sel.id === state.doc.root.id) {
    toast('中心主题不能删除，可以双击它修改文字。', 'info');
    return;
  }
  const info = locateNode(sel.id);
  if (!info || !info.parent) return;
  const par = info.parent;
  const idx = par.children.findIndex((c) => c.id === sel.id);
  const nextSel = (par.children[idx + 1] && par.children[idx + 1].id) || (par.children[idx - 1] && par.children[idx - 1].id) || par.id;
  const title = info.node.text || '未命名主题';
  state.selection = { type: 'node', id: nextSel };
  state.editingId = null;
  const ok = applyDoc('删除主题', (doc) => {
    const p = findParent(doc.root, sel.id);
    if (!p) return;
    p.children = p.children.filter((c) => c.id !== sel.id);
    doc.relationships = (doc.relationships || []).filter((r) => r.from !== sel.id && r.to !== sel.id);
  }, {});
  if (ok) {
    toast(`已删除「${shortText(title, 14)}」`, 'info', {
      duration: 4400,
      action: { label: '撤销', fn: () => undo(false) },
    });
  }
}

function deleteRel(relId) {
  if (!state.doc) return;
  const id = relId || (state.selection && state.selection.type === 'rel' ? state.selection.id : null);
  if (!id) return;
  const rel = state.doc.relationships.find((r) => r.id === id);
  if (!rel) return;
  const fallback = findNode(state.doc.root, rel.from) ? rel.from : state.doc.root.id;
  state.selection = { type: 'node', id: fallback };
  state.inspector.tab = 'node';
  const ok = applyDoc('删除关联线', (doc) => {
    doc.relationships = doc.relationships.filter((r) => r.id !== id);
  }, {});
  if (ok) toast('已删除关联线', 'info', { duration: 3200, action: { label: '撤销', fn: () => undo(false) } });
}

function toggleCollapse(id) {
  if (!state.doc) return;
  const node = findNode(state.doc.root, id);
  if (!node || !node.children || !node.children.length) return;
  const collapsing = !node.collapsed;
  if (collapsing) {
    if (state.editingId && findNode(node, state.editingId)) {
      state.editingId = null;
      app.editBefore = null;
    }
    if (state.selection && state.selection.type === 'node' && state.selection.id !== id && findNode(node, state.selection.id)) {
      state.selection = { type: 'node', id };
    }
  }
  applyDoc(collapsing ? '折叠主题' : '展开主题', (doc) => {
    const n = findNode(doc.root, id);
    if (n) n.collapsed = collapsing;
  }, {});
}

function toggleMarker(markerId) {
  if (!MARKER_MAP[markerId]) return;
  const info = selectedNodeInfo();
  if (!info) return;
  const id = info.node.id;
  applyDoc('设置标记', (doc) => {
    const n = findNode(doc.root, id);
    if (!n) return;
    const set = new Set(n.markers || []);
    if (set.has(markerId)) set.delete(markerId);
    else set.add(markerId);
    const ordered = MARKERS.map((m) => m.id).filter((m) => set.has(m));
    if (ordered.length) n.markers = ordered;
    else delete n.markers;
  }, {});
  if (state.popover && state.popover.type === 'markers') renderPopover();
}

function cleanupStyle(node) {
  if (node.style && Object.keys(node.style).length === 0) delete node.style;
}

function setNodeShape(value) {
  const info = selectedNodeInfo();
  if (!info) return;
  applyDoc('调整形状', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    if (value === 'auto') delete n.style.shape;
    else n.style.shape = value;
    cleanupStyle(n);
  }, {});
}

function setNodeFill(value) {
  const info = selectedNodeInfo();
  if (!info) return;
  applyDoc('调整填充', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    if (!value || value === 'auto') delete n.style.fill;
    else n.style.fill = value;
    cleanupStyle(n);
  }, {});
}

function setNodeColor(value) {
  const info = selectedNodeInfo();
  if (!info) return;
  applyDoc('调整文字颜色', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    if (!value || value === 'auto') delete n.style.color;
    else n.style.color = value;
    cleanupStyle(n);
  }, {});
}

function toggleBold() {
  const info = selectedNodeInfo();
  if (!info) return;
  const v = visualFor(info);
  const cur = v ? v.fontWeight >= 700 : false;
  applyDoc('调整字重', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    n.style.bold = !cur;
    cleanupStyle(n);
  }, {});
}

function toggleItalic() {
  const info = selectedNodeInfo();
  if (!info) return;
  const cur = !!info.node.style && info.node.style.italic === true;
  applyDoc('调整斜体', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    if (cur) delete n.style.italic;
    else n.style.italic = true;
    cleanupStyle(n);
  }, {});
}

function stepFontSize(delta) {
  const info = selectedNodeInfo();
  if (!info) return;
  const v = visualFor(info);
  const cur = v ? v.fontSize : 14;
  const next = clamp(cur + delta, 11, 44);
  if (next === cur) return;
  applyDoc('调整字号', (doc) => {
    const n = findNode(doc.root, info.node.id);
    if (!n) return;
    n.style = n.style || {};
    n.style.fontSize = next;
    cleanupStyle(n);
  }, {});
}

function resetStyle(nodeId) {
  const id = nodeId || (selectedNodeInfo() && selectedNodeInfo().node.id);
  if (!id) return;
  applyDoc('重置主题样式', (doc) => {
    const n = findNode(doc.root, id);
    if (n) delete n.style;
  }, {});
}

function setRelColor(value) {
  const sel = state.selection;
  if (!sel || sel.type !== 'rel') return;
  applyDoc('调整关联颜色', (doc) => {
    const r = doc.relationships.find((x) => x.id === sel.id);
    if (!r) return;
    r.color = !value || value === 'auto' ? null : value;
  }, {});
}

function flipRel(value) {
  const sel = state.selection;
  if (!sel || sel.type !== 'rel') return;
  const rel = state.doc.relationships.find((x) => x.id === sel.id);
  if (!rel) return;
  const next = value != null ? (Number(value) === -1 ? -1 : 1) : rel.curve === -1 ? 1 : -1;
  if (next === (rel.curve === -1 ? -1 : 1)) return;
  applyDoc('翻转关联弯曲方向', (doc) => {
    const r = doc.relationships.find((x) => x.id === sel.id);
    if (r) r.curve = next;
  }, {});
}

function resetNodeOffset(nodeId) {
  const id = nodeId || (selectedNodeInfo() && selectedNodeInfo().node.id);
  if (!id) return;
  applyDoc('恢复自动位置', (doc) => {
    const n = findNode(doc.root, id);
    if (n) delete n.offset;
  }, {});
}

function resetAllOffsets() {
  if (!state.doc) return;
  if (!hasAnyOffset()) {
    fitView();
    return;
  }
  applyDoc('重置所有拖动位置', (doc) => {
    walkOffsets(doc.root, (n) => { delete n.offset; });
  }, {});
  fitView();
  toast('已恢复自动布局，所有主题回到整齐的位置。', 'success', { duration: 2800 });
}

// ===========================================================================
// Layout / theme / canvas settings
// ===========================================================================
function setLayout(layoutId) {
  if (!state.doc || !LAYOUT_MAP[layoutId] || state.doc.layout === layoutId) {
    closePopover();
    return;
  }
  applyDoc('切换布局', (doc) => { doc.layout = layoutId; }, {});
  scheduleFit();
}

function setTheme(themeId) {
  if (!state.doc || !THEMES.some((t) => t.id === themeId) || state.doc.theme === themeId) {
    closePopover();
    return;
  }
  applyDoc('切换配色主题', (doc) => { doc.theme = themeId; }, {});
}

function setLine(value) {
  if (!state.doc) return;
  applyDoc('切换连接线', (doc) => { doc.line = value; }, {});
}

function setDensity(value) {
  if (!state.doc) return;
  const v = Number(value);
  if (![0.82, 1, 1.22].includes(v) || state.doc.density === v) return;
  applyDoc('调整间距', (doc) => { doc.density = v; }, {});
  scheduleFit();
}

// ===========================================================================
// Inspector helpers
// ===========================================================================
function onInspectorInput(e) {
  const t = e.target;
  const field = t && t.dataset ? t.dataset.field : null;
  if (!field || !state.doc) return;
  if (field === 'note' || field === 'href') {
    const info = selectedNodeInfo();
    if (!info) return;
    const id = info.node.id;
    const val = t.value;
    applyDoc(field === 'note' ? '编辑备注' : '编辑链接', (doc) => {
      const n = findNode(doc.root, id);
      if (!n) return;
      if (field === 'note') {
        if (val) n.note = val;
        else delete n.note;
      } else {
        const v = val.trim();
        if (v) n.href = v.slice(0, 2000);
        else delete n.href;
      }
    }, { coalesce: `${field}:${id}`, render: 'none' });
    updateDockState();
  } else if (field === 'rel-label') {
    const sel = state.selection;
    if (!sel || sel.type !== 'rel') return;
    const id = sel.id;
    const val = t.value.replace(/\s*\n\s*/g, ' ');
    applyDoc('编辑关联标签', (doc) => {
      const r = doc.relationships.find((x) => x.id === id);
      if (r) r.label = val.slice(0, 80);
    }, { coalesce: `rel-label:${id}`, render: 'canvas' });
  }
}

function focusInspectorField(field) {
  if (!state.doc) return;
  if (state.selection && state.selection.type === 'rel' && field !== 'rel-label') {
    state.selection = { type: 'node', id: state.doc.root.id };
  }
  if (!state.inspector.open) {
    state.inspector.open = true;
    persistInspectorPref();
    state.inspector.tab = 'node';
    renderInspector();
    updateTopbarMeta();
    updateDockState();
    scheduleFit();
  } else {
    state.inspector.tab = 'node';
    renderInspector();
  }
  requestAnimationFrame(() => {
    const f = els.inspector.querySelector(`[data-field="${field}"]`);
    if (f) {
      try {
        f.focus({ preventScroll: true });
        f.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {}
    }
  });
}

function openSelectedHref() {
  const info = selectedNodeInfo();
  if (!info) return;
  let href = String(info.node.href || '').trim();
  if (!href) {
    focusInspectorField('href');
    return;
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) href = 'https://' + href;
  if (!/^https?:\/\//i.test(href)) {
    toast('仅支持打开 http / https 链接。', 'error');
    return;
  }
  api.app.openExternal(href);
}

// ===========================================================================
// Connect mode, search, escape
// ===========================================================================
function startConnect() {
  if (!state.doc) return;
  const info = selectedNodeInfo();
  if (!info) return;
  closePopover();
  state.connect = { fromId: info.node.id };
  els.canvasWrap.classList.add('connecting');
  updateModeBanner();
  renderCanvas();
}

function cancelConnect(render = true) {
  if (!state.connect) return;
  state.connect = null;
  els.canvasWrap.classList.remove('connecting');
  if (render) {
    updateModeBanner();
    renderCanvas();
    updateDockState();
  } else {
    updateModeBanner();
    updateDockState();
  }
}

function handleConnectClick(targetId) {
  if (!state.doc || !state.connect) return;
  const fromId = state.connect.fromId;
  cancelConnect(false);
  if (targetId === fromId || !findNode(state.doc.root, targetId)) {
    renderCanvas();
    return;
  }
  const existing = state.doc.relationships.find(
    (r) => (r.from === fromId && r.to === targetId) || (r.from === targetId && r.to === fromId)
  );
  if (existing) {
    state.selection = { type: 'rel', id: existing.id };
    state.inspector.tab = 'node';
    renderCanvas();
    renderInspector();
    updateDockState();
    focusInspectorField('rel-label');
    toast('这两个主题之间已有关联线。', 'info', { duration: 2200 });
    return;
  }
  const relId = uid('r');
  state.selection = { type: 'rel', id: relId };
  state.inspector.tab = 'node';
  applyDoc('添加关联线', (doc) => {
    doc.relationships.push({ id: relId, from: fromId, to: targetId, label: '', color: null, curve: 1 });
  }, { render: 'none' });
  renderCanvas();
  renderInspector();
  updateDockState();
  focusInspectorField('rel-label');
}

function openMarkersPopover(anchorEl, explicitRect = null) {
  if (!state.doc) return;
  if (state.popover && state.popover.type === 'markers') {
    closePopover();
    return;
  }
  const info = selectedNodeInfo();
  if (!info) return;
  let rect = explicitRect || (anchorEl && anchorEl.isConnected ? anchorEl.getBoundingClientRect() : null);
  if (!rect || (!rect.width && !rect.height)) {
    const btn = els.dock ? els.dock.querySelector('[data-action="open-markers"]') : null;
    const br = btn ? btn.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight - 90, width: 0, height: 0 };
    rect = { left: br.left, top: br.top, width: br.width, height: br.height };
  }
  state.popover = { type: 'markers', anchor: { x: rect.left + rect.width / 2, y: rect.top } };
  renderPopover();
  updateDockState();
}

function openSearch() {
  if (!state.doc) return;
  closePopover();
  closeCtx();
  state.search = { open: true, query: '', ids: [], index: 0 };
  els.searchBar.classList.remove('hidden');
  els.searchInput.value = '';
  updateSearchUI();
  requestAnimationFrame(() => { els.searchInput.focus(); els.searchInput.select(); });
}

function closeSearch(silent = false) {
  if (!state.search.open) return;
  const had = state.search.open;
  state.search = { open: false, query: '', ids: [], index: 0 };
  if (els.searchBar) els.searchBar.classList.add('hidden');
  if (els.searchInput) els.searchInput.value = '';
  if (had && !silent) renderCanvas();
  if (had && silent) renderCanvas();
}

function updateSearchUI() {
  if (!els.searchCount) return;
  const s = state.search;
  if (!s.open) return;
  const q = s.query.trim();
  if (!q) els.searchCount.textContent = '输入关键词';
  else if (!s.ids.length) els.searchCount.textContent = '无匹配';
  else els.searchCount.textContent = `${s.index + 1} / ${s.ids.length}`;
}

function runSearch(query) {
  if (!state.doc) return;
  const q = String(query || '').trim();
  let ids = [];
  if (q && state.lastLayout) {
    const lower = q.toLowerCase();
    for (const p of state.lastLayout.list) {
      const n = findNode(state.doc.root, p.id);
      if (n && String(n.text || '').toLowerCase().includes(lower)) ids.push(p.id);
    }
  }
  state.search.query = query;
  state.search.ids = ids;
  state.search.index = 0;
  if (ids.length) {
    state.editingId = null;
    state.selection = { type: 'node', id: ids[0] };
    renderCanvas();
    renderInspector();
    updateDockState();
    centerOnNode(ids[0]);
    updateSearchUI();
  } else {
    renderCanvas();
    updateSearchUI();
  }
}

function searchNavigate(delta) {
  const s = state.search;
  if (!s.open || !s.ids.length) return;
  s.index = (s.index + delta + s.ids.length) % s.ids.length;
  const id = s.ids[s.index];
  state.selection = { type: 'node', id };
  state.editingId = null;
  renderCanvas();
  renderInspector();
  updateDockState();
  centerOnNode(id);
  updateSearchUI();
}

function onSearchKeyDown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeSearch();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();
    searchNavigate(e.shiftKey ? -1 : 1);
  }
}

function handleEscapeEditor() {
  if (state.connect) { cancelConnect(); return; }
  if (state.search.open) { closeSearch(); return; }
  if (state.popover) { closePopover(); return; }
  if (state.ctxMenu) { closeCtx(); return; }
  if (state.editingId) { finishEdit(true); return; }
  if (state.selection) {
    state.selection = null;
    renderCanvas();
    renderInspector();
    updateDockState();
  }
}

// ===========================================================================
// Clipboard
// ===========================================================================
function writeSystemText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
  } catch {}
}

function setClipboardFromNode(node) {
  app.clipboard = { kind: 'thoughtweave', node: JSON.parse(JSON.stringify(node)) };
  const outline = [];
  const rec = (n, depth) => {
    outline.push('  '.repeat(depth) + '- ' + String(n.text || '').replace(/\n/g, ' '));
    for (const c of n.children || []) rec(c, depth + 1);
  };
  rec(node, 0);
  writeSystemText(outline.join('\n'));
}

function copySelected() {
  const info = selectedNodeInfo();
  if (!info) return;
  if (!info.parent) {
    toast('中心主题不能复制，请选择它的子主题。', 'info');
    return;
  }
  setClipboardFromNode(info.node);
  toast('已复制主题及其全部子主题', 'info', { duration: 1700 });
}

function cutSelected() {
  const info = selectedNodeInfo();
  if (!info) return;
  if (!info.parent) {
    toast('中心主题不能剪切或删除。', 'info');
    return;
  }
  setClipboardFromNode(info.node);
  deleteSelected();
}

async function pastePlainText(targetId) {
  let text = '';
  try {
    if (navigator.clipboard && navigator.clipboard.readText) text = await navigator.clipboard.readText();
  } catch {
    text = '';
  }
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) {
    toast('剪贴板中没有可粘贴的内容。', 'info');
    return;
  }
  const newIds = [];
  const ok = applyDoc('粘贴文本', (doc) => {
    const t = findNode(doc.root, targetId);
    if (!t) return;
    t.children = t.children || [];
    for (const line of lines.slice(0, 80)) {
      const id = uid('n');
      t.children.push({ id, text: line.slice(0, 600), children: [] });
      newIds.push(id);
    }
    if (t.collapsed) t.collapsed = false;
  }, {});
  if (ok && newIds.length) {
    state.selection = { type: 'node', id: newIds[0] };
    renderCanvas();
    renderInspector();
    updateDockState();
    if (state.mini) fitView();
    else revealNode(newIds[0]);
    toast(`已粘贴 ${newIds.length} 个主题`, 'success', { duration: 1800 });
  }
}

function pasteIntoSelected() {
  if (!state.doc) return;
  let targetId = null;
  if (state.selection && state.selection.type === 'node') targetId = state.selection.id;
  if (!targetId) {
    toast('请先选择一个主题，再粘贴为它的子主题。', 'info');
    return;
  }
  const clip = app.clipboard;
  if (clip && clip.kind === 'thoughtweave' && clip.node) {
    const copy = cloneSubtree(clip.node);
    let ok = false;
    applyDoc('粘贴主题', (doc) => {
      const t = findNode(doc.root, targetId);
      if (!t) return;
      t.children = t.children || [];
      t.children.push(copy);
      if (t.collapsed) t.collapsed = false;
      ok = true;
    }, {});
    if (ok) {
      state.selection = { type: 'node', id: copy.id };
      renderCanvas();
      renderInspector();
      updateDockState();
      if (state.mini) fitView();
      else revealNode(copy.id);
      toast('已粘贴到所选主题下', 'success', { duration: 1800 });
    }
    return;
  }
  pastePlainText(targetId);
}

function pasteRoot() {
  if (!state.doc) return;
  state.selection = { type: 'node', id: state.doc.root.id };
  pasteIntoSelected();
}

// ===========================================================================
// Exports, history, recovery, versions
// ===========================================================================
function openExportModal() {
  if (!state.doc) return;
  closePopover();
  setModal({ type: 'export' });
}

async function exportFormatFlow(format) {
  if (!state.doc) return;
  closeModal(false);
  const doc = state.doc;
  const baseName = safeFileName(doc.title || doc.root.text || '未命名导图');
  if (format === 'tww') {
    await saveAsFlow(false);
    return;
  }
  try {
    let res;
    if (format === 'png') {
      const svg = docToSvg(doc, { padding: 58, prefix: 'twx' });
      const png = await svgToPngBase64(svg, 2);
      res = await api.doc.exportSave({ ext: 'png', suggestedName: baseName, dataBase64: png.base64 });
    } else if (format === 'svg') {
      const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + docToSvg(doc, { padding: 58, prefix: 'twx' });
      res = await api.doc.exportSave({ ext: 'svg', suggestedName: baseName, dataBase64: utf8ToBase64(svg) });
    } else if (format === 'xmind') {
      const bytes = exportXMind(doc);
      res = await api.doc.exportSave({ ext: 'xmind', suggestedName: baseName, dataBase64: bytesToBase64(bytes) });
    } else if (format === 'mm') {
      res = await api.doc.exportSave({ ext: 'mm', suggestedName: baseName, dataBase64: utf8ToBase64(exportFreeMind(doc)) });
    } else if (format === 'opml') {
      res = await api.doc.exportSave({ ext: 'opml', suggestedName: baseName, dataBase64: utf8ToBase64(exportOPML(doc)) });
    } else if (format === 'md') {
      res = await api.doc.exportSave({ ext: 'md', suggestedName: baseName, dataBase64: utf8ToBase64(exportMarkdown(doc)) });
    } else {
      return;
    }
    if (!res || res.canceled) return;
    if (!res.ok) {
      toast(`导出失败：${res.error || '未知错误'}`, 'error', { duration: 6000 });
      return;
    }
    toast(`已导出 ${format.toUpperCase()} · ${basename(res.path)}`, 'success', {
      duration: 5200,
      action: { label: '在文件夹中显示', fn: () => api.win.showItem(res.path) },
    });
  } catch (e) {
    toast(`导出失败：${(e && e.message) || '未知错误'}`, 'error', { duration: 6000 });
  }
}

function openShortcutsModal() {
  closePopover();
  closeCtx();
  setModal({ type: 'shortcuts' });
}

async function openHistoryModal() {
  if (!state.doc) return;
  const docId = state.doc.id;
  const token = ++app.historyToken;
  closePopover();
  closeCtx();
  state.modal = { type: 'history', loading: true, list: null, error: null };
  renderModal();
  let res;
  try {
    res = await api.backup.list(docId);
  } catch (e) {
    res = { ok: false, error: (e && e.message) || '读取失败' };
  }
  if (token !== app.historyToken) return;
  if (!state.modal || state.modal.type !== 'history') return;
  if (res && res.ok) state.modal = { type: 'history', loading: false, list: res.list || [], error: null };
  else state.modal = { type: 'history', loading: false, list: null, error: (res && res.error) || '读取版本记录失败。' };
  renderModal();
}

async function saveVersionFlow() {
  if (!state.doc) return;
  if (state.editingId) finishEdit(false);
  try {
    const res = await api.backup.create({ doc: state.doc, reason: 'manual' });
    if (res && res.ok) {
      if (res.created) toast('已保存一个版本快照，可在「版本历史」中恢复。', 'success');
      else toast('当前内容已在版本记录中，无需重复保存。', 'info');
    } else {
      toast(`创建版本失败：${(res && res.error) || '未知错误'}`, 'error', { duration: 5200 });
    }
  } catch (e) {
    toast(`创建版本失败：${(e && e.message) || '未知错误'}`, 'error');
  }
}

async function restoreBackupFlow(name) {
  if (!state.doc) return;
  const docId = state.doc.id;
  const ok = await confirmDialog({
    title: '恢复到这个历史版本？',
    message: '当前内容会先自动备份为一个新版本，然后画布替换为所选的历史版本。恢复后仍可撤销，也可以另存为副本。',
    confirmText: '恢复此版本',
  });
  if (!ok) {
    openHistoryModal();
    return;
  }
  if (!state.doc || state.doc.id !== docId) return;
  try {
    await api.backup.create({ doc: state.doc, reason: 'before-restore' });
  } catch {}
  let res;
  try {
    res = await api.backup.read({ docId, name });
  } catch (e) {
    res = { ok: false, error: (e && e.message) || '读取失败' };
  }
  if (!res || !res.ok) {
    showErrorModal('恢复失败', (res && res.error) || '无法读取该历史版本。');
    return;
  }
  let restored;
  try {
    restored = normalizeDoc(res.doc);
  } catch (e) {
    showErrorModal('恢复失败', '历史版本的内容无效，无法恢复。');
    return;
  }
  const before = snap();
  const cur = state.doc;
  restored.id = cur.id;
  restored.createdAt = cur.createdAt || restored.createdAt;
  restored.titleAuto = cur.titleAuto;
  state.doc = restored;
  state.editingId = null;
  if (state.selection && state.selection.type === 'node' && !findNode(restored.root, state.selection.id)) {
    state.selection = { type: 'node', id: restored.root.id };
  } else if (state.selection && state.selection.type === 'rel' && !restored.relationships.some((r) => r.id === state.selection.id)) {
    state.selection = { type: 'node', id: restored.root.id };
  }
  pushUndo(before, '恢复历史版本');
  bumpDoc();
  forceTitleInputs();
  scheduleTitleSync();
  syncHistory();
  closePopover();
  closeCtx();
  renderCanvas();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
  fitView();
  const saveRes = await enqueueSave({ forceBackup: true, reason: 'restore' });
  if (saveRes && saveRes.ok) toast('已恢复到所选的历史版本', 'success');
  else toast(`已载入历史版本，但保存失败：${(saveRes && saveRes.error) || '未知错误'}`, 'error', {
    duration: 6500,
    action: { label: '另存为…', fn: () => { saveAsFlow(false); } },
  });
}

function openRecoveryModal(candidates) {
  app.recoveryCandidates = candidates.slice();
  state.modal = { type: 'recovery', candidates: candidates.slice() };
  renderModal();
}

async function restoreRecoveryFlow(docId) {
  const c = app.recoveryCandidates.find((x) => x.docId === docId);
  if (!c) return;
  app.recoveryCandidates = app.recoveryCandidates.filter((x) => x.docId !== docId);
  openDocument(c.doc, { filePath: c.filePath || null, persist: false });
  const res = await enqueueSave({ forceBackup: true, reason: 'recovered' });
  if (res && res.ok) {
    toast('已恢复未保存的内容，并写回原来的位置。', 'success', { duration: 3800 });
  } else {
    toast(`恢复的内容已载入，但写回文件失败：${(res && res.error) || '未知错误'}`, 'error', {
      duration: 7200,
      action: { label: '另存为…', fn: () => { saveAsFlow(false); } },
    });
  }
  if (app.recoveryCandidates.length) {
    state.modal = { type: 'recovery', candidates: app.recoveryCandidates.slice() };
    renderModal();
  }
}

async function discardRecoveryFlow(docId) {
  try {
    await api.recovery.discard(docId);
  } catch {}
  app.recoveryCandidates = app.recoveryCandidates.filter((x) => x.docId !== docId);
  if (app.recoveryCandidates.length) {
    state.modal = { type: 'recovery', candidates: app.recoveryCandidates.slice() };
    renderModal();
  } else {
    state.modal = null;
    renderModal();
  }
  toast('已忽略该恢复记录，已保存的文件不受影响。', 'info');
}

// ===========================================================================
// Context menu & popover openers
// ===========================================================================
function openCtxMenu(x, y, kind) {
  state.ctxMenu = { x, y, kind };
  renderCtxMenu();
}

function onCanvasContextMenu(e) {
  if (state.view !== 'editor' || !state.doc) return;
  if (e.target.closest('.search-bar, input, textarea')) return;
  if (e.target.closest('.float-layer')) return;
  e.preventDefault();
  closePopover();
  if (state.connect) cancelConnect(false);
  const nodeEl = e.target.closest('.node');
  const relEl = e.target.closest('[data-rel-id]');
  if (nodeEl && !e.target.closest('.node-input')) {
    const id = nodeEl.dataset.id;
    if (state.editingId && state.editingId !== id) finishEdit(false);
    if (!(state.selection && state.selection.type === 'node' && state.selection.id === id)) {
      state.selection = { type: 'node', id };
      renderCanvas();
      renderInspector();
      updateDockState();
    }
    openCtxMenu(e.clientX, e.clientY, 'node');
  } else if (relEl) {
    const rid = relEl.dataset.relId;
    if (!(state.selection && state.selection.type === 'rel' && state.selection.id === rid)) {
      state.selection = { type: 'rel', id: rid };
      renderCanvas();
      renderInspector();
      updateDockState();
    }
    openCtxMenu(e.clientX, e.clientY, 'rel');
  } else if (!nodeEl) {
    openCtxMenu(e.clientX, e.clientY, 'blank');
  }
}

// ===========================================================================
// Pointer interactions: pan, drag (free + Shift reparent), wheel
// ===========================================================================
function clearDropHighlight() {
  if (!els.nodesLayer) return;
  $$('.drop-target', els.nodesLayer).forEach((el) => el.classList.remove('drop-target'));
}

function isDescendantOf(ancId, targetId) {
  if (!state.doc) return false;
  const anc = findNode(state.doc.root, ancId);
  return !!(anc && findNode(anc, targetId));
}

function startPan(e, leftBlank) {
  state.pan = {
    startX: e.clientX, startY: e.clientY, origPanX: state.vt.panX, origPanY: state.vt.panY,
    moved: false, leftBlank: !!leftBlank,
  };
  els.canvasWrap.classList.add('panning');
}

function restoreDocSnapshot(snapshot) {
  if (!state.doc || !snapshot) return;
  state.doc = JSON.parse(snapshot);
  ensureSelectionValid();
  renderCanvas();
  renderInspector();
  updateTopbarMeta();
  updateDockState();
}

function cancelActiveDrag() {
  const drag = state.drag;
  if (!drag) return;
  state.drag = null;
  els.canvasWrap.classList.remove('dragging-node', 'is-reparenting');
  clearDropHighlight();
  if (drag.raf) cancelAnimationFrame(drag.raf);
  if (drag.moved && drag.mode === 'free') restoreDocSnapshot(drag.before);
  else renderCanvas();
}

function onCanvasPointerDown(e) {
  if (state.view !== 'editor' || !state.doc) return;
  if (e.target.closest('.search-bar')) return;
  if (e.target.closest('[data-action]')) return;
  // middle mouse or Space + left => pan, even over a node
  if (e.button === 1 || (e.button === 0 && state.space)) {
    if (e.target.closest('.float-layer')) return;
    e.preventDefault();
    startPan(e, false);
    return;
  }
  if (e.button !== 0) return;

  const nodeEl = e.target.closest('.node');
  const relEl = e.target.closest('[data-rel-id]');

  if (state.connect) {
    if (nodeEl) {
      e.preventDefault();
      handleConnectClick(nodeEl.dataset.id);
      return;
    }
    if (relEl) return;
    e.preventDefault();
    cancelConnect();
    return;
  }

  if (nodeEl) {
    const id = nodeEl.dataset.id;
    if (e.target.closest('.node-input')) return;
    if (state.editingId && state.editingId !== id) finishEdit(false);
    e.preventDefault();
    if (!(state.selection && state.selection.type === 'node' && state.selection.id === id)) {
      state.selection = { type: 'node', id };
      renderCanvas();
      renderInspector();
      updateDockState();
    }
    const node = findNode(state.doc.root, id);
    if (!node) return;
    state.drag = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      mode: 'free',
      before: snap(),
      origOffset: node.offset ? { x: node.offset.x, y: node.offset.y } : { x: 0, y: 0 },
      targetId: null,
      raf: 0,
    };
    return;
  }

  if (relEl) {
    e.preventDefault();
    if (state.editingId) finishEdit(false);
    state.selection = { type: 'rel', id: relEl.dataset.relId };
    state.inspector.tab = 'node';
    renderCanvas();
    renderInspector();
    updateDockState();
    return;
  }

  // blank canvas → pan / deselect
  e.preventDefault();
  if (state.editingId) finishEdit(false);
  startPan(e, true);
}

function onPointerMove(e) {
  if (state.pan) {
    const dx = e.clientX - state.pan.startX;
    const dy = e.clientY - state.pan.startY;
    if (!state.pan.moved && Math.hypot(dx, dy) > 3) state.pan.moved = true;
    if (state.pan.moved) {
      state.vt.panX = state.pan.origPanX + dx;
      state.vt.panY = state.pan.origPanY + dy;
      applyTransform();
    }
    return;
  }
  const drag = state.drag;
  if (!drag || !state.doc) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    els.canvasWrap.classList.add('dragging-node');
  }
  if (e.shiftKey) {
    if (drag.mode !== 'reparent') {
      drag.mode = 'reparent';
      const node = findNode(state.doc.root, drag.id);
      if (node) {
        if (drag.origOffset.x || drag.origOffset.y) node.offset = { ...drag.origOffset };
        else delete node.offset;
      }
      drag.targetId = null;
      els.canvasWrap.classList.add('is-reparenting');
      renderCanvas();
    }
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const el = under && under.closest ? under.closest('.node') : null;
    let tid = el ? el.dataset.id : null;
    if (tid && (tid === drag.id || isDescendantOf(drag.id, tid))) tid = null;
    if (tid !== drag.targetId) {
      clearDropHighlight();
      drag.targetId = tid;
      if (tid) {
        const tel = els.nodesLayer.querySelector(`.node[data-id="${tid}"]`);
        if (tel) tel.classList.add('drop-target');
      }
    }
  } else {
    if (drag.mode !== 'free') {
      drag.mode = 'free';
      drag.targetId = null;
      els.canvasWrap.classList.remove('is-reparenting');
      clearDropHighlight();
    }
    const node = findNode(state.doc.root, drag.id);
    if (!node) return;
    const ox = drag.origOffset.x + dx / state.vt.zoom;
    const oy = drag.origOffset.y + dy / state.vt.zoom;
    node.offset = { x: Math.round(ox * 10) / 10, y: Math.round(oy * 10) / 10 };
    if (!drag.raf) {
      drag.raf = requestAnimationFrame(() => {
        if (state.drag !== drag) return;
        drag.raf = 0;
        if (drag.mode === 'free') renderCanvas();
      });
    }
  }
}

function onPointerUp(e) {
  if (state.pan) {
    const p = state.pan;
    state.pan = null;
    els.canvasWrap.classList.remove('panning');
    if (p.leftBlank && !p.moved && !state.connect) {
      if (state.selection) {
        state.selection = null;
        renderCanvas();
        renderInspector();
        updateDockState();
      }
    }
    return;
  }
  const drag = state.drag;
  if (!drag || !state.doc) return;
  state.drag = null;
  els.canvasWrap.classList.remove('dragging-node', 'is-reparenting');
  clearDropHighlight();
  if (drag.raf) {
    cancelAnimationFrame(drag.raf);
    drag.raf = 0;
  }
  if (!drag.moved) return;
  if (drag.mode === 'reparent') {
    const tid = drag.targetId;
    if (tid) {
      const targetNode = findNode(state.doc.root, tid);
      const targetName = targetNode ? targetNode.text : '';
      let moved = false;
      applyDoc('移动主题', (doc) => {
        const par = findParent(doc.root, drag.id);
        const m = findNode(doc.root, drag.id);
        const t = findNode(doc.root, tid);
        if (!par || !m || !t) return;
        par.children = par.children.filter((c) => c.id !== drag.id);
        t.children = t.children || [];
        t.children.push(m);
        if (t.collapsed) t.collapsed = false;
        if (m.offset) delete m.offset;
        moved = true;
      }, {});
      if (moved) {
        state.selection = { type: 'node', id: drag.id };
        renderCanvas();
        renderInspector();
        updateDockState();
        revealNode(drag.id);
        toast(`已移动到「${shortText(targetName, 12)}」下，可用 Ctrl+Z 撤销。`, 'success', { duration: 3000 });
      } else {
        renderCanvas();
      }
    } else {
      renderCanvas();
    }
    return;
  }
  // free drag
  const node = findNode(state.doc.root, drag.id);
  if (node && node.offset && Math.abs(node.offset.x) < 0.5 && Math.abs(node.offset.y) < 0.5) delete node.offset;
  if (snap() === drag.before) {
    renderCanvas();
    return;
  }
  pushUndo(drag.before, '移动主题');
  bumpDoc();
  afterDocChange({});
}

function onPointerCancel() {
  if (state.pan) {
    state.pan = null;
    els.canvasWrap.classList.remove('panning');
    return;
  }
  cancelActiveDrag();
}

function onCanvasWheel(e) {
  if (state.view !== 'editor' || !state.doc) return;
  if (e.target.closest('.search-bar')) return;
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 240 : 1;
  if (e.ctrlKey || e.metaKey) {
    const factor = Math.exp(-e.deltaY * unit * 0.0019);
    setZoomAt(state.vt.zoom * factor, e.clientX, e.clientY);
  } else {
    state.vt.panX -= e.deltaX * unit;
    state.vt.panY -= e.deltaY * unit;
    applyTransform();
  }
}

function onCanvasDblClick(e) {
  if (state.view !== 'editor' || !state.doc) return;
  if (e.target.closest('.search-bar')) return;
  const nodeEl = e.target.closest('.node');
  if (nodeEl && !e.target.closest('.node-input') && !e.target.closest('[data-action]') && !state.connect) {
    e.preventDefault();
    startEdit(nodeEl.dataset.id);
    return;
  }
  if (e.target.closest('.rel-label')) {
    focusInspectorField('rel-label');
    return;
  }
  if (
    !nodeEl && !e.target.closest('.float-layer') && !e.target.closest('[data-rel-id]') && !e.target.closest('[data-action]')
  ) {
    if (hasAnyOffset()) resetAllOffsets();
    else fitView();
  }
}

// ===========================================================================
// Keyboard
// ===========================================================================
const DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

function navigateSpatial(key) {
  if (!state.doc || !state.lastLayout) return;
  const dir = DIRS[key];
  if (!dir) return;
  const sel = state.selection;
  if (!sel || sel.type === 'node' && !state.lastLayout.nodes.get(sel.id)) {
    state.selection = { type: 'node', id: state.doc.root.id };
    renderCanvas();
    renderInspector();
    updateDockState();
    return;
  }
  if (sel.type !== 'node') {
    state.selection = { type: 'node', id: state.doc.root.id };
    renderCanvas();
    renderInspector();
    updateDockState();
    return;
  }
  const cur = state.lastLayout.nodes.get(sel.id);
  if (!cur) return;
  const [dx, dy] = dir;
  let best = null;
  let bestScore = Infinity;
  for (const p of state.lastLayout.list) {
    if (p.id === cur.id) continue;
    const vx = p.x - cur.x;
    const vy = p.y - cur.y;
    const primary = vx * dx + vy * dy;
    if (primary <= 6) continue;
    const perp = Math.abs(vx * dy - vy * dx);
    const score = primary + perp * 2.25;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (best) {
    state.selection = { type: 'node', id: best.id };
    state.inspector.tab = state.inspector.tab || 'node';
    renderCanvas();
    renderInspector();
    updateDockState();
    revealNode(best.id);
  }
}

function onKeyDown(e) {
  // Modal first
  if (state.modal) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (modalDismissible(state.modal)) closeModal(false);
    }
    return;
  }
  const t = e.target;
  const inField = isEditableTarget(t);
  if (state.view === 'home') {
    if (inField) return;
    if (e.key === 'Escape' && state.popover) { e.preventDefault(); closePopover(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod) {
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); newBlankFlow(); return; }
      if (k === 'o') { e.preventDefault(); openFileDialogFlow(); return; }
      if (k === '/') { e.preventDefault(); openShortcutsModal(); return; }
      return;
    }
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); openShortcutsModal(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.closest && t.closest('[data-action]')) {
      e.preventDefault();
      t.closest('[data-action]').click();
    }
    return;
  }
  if (state.view !== 'editor' || !state.doc) return;
  if (inField) return; // node textarea, title input, inspector inputs, search input handle their own keys

  // Space held → pan cursor
  if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (t.closest && t.closest('button, a, [data-action]')) return;
    e.preventDefault();
    if (!state.space) {
      state.space = true;
      els.canvasWrap.classList.add('space-pan');
    }
    return;
  }

  const mod = e.ctrlKey || e.metaKey;
  if (mod) {
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (k === 'y') { e.preventDefault(); redo(); return; }
    if (k === 's') { e.preventDefault(); if (e.shiftKey) saveAsFlow(true); else saveNow({ manual: true }); return; }
    if (k === 'n') { e.preventDefault(); newBlankFlow(); return; }
    if (k === 'o') { e.preventDefault(); openFileDialogFlow(); return; }
    if (k === 'f') { e.preventDefault(); openSearch(); return; }
    if (k === 'e') { e.preventDefault(); openExportModal(); return; }
    if (k === 'k') { e.preventDefault(); openSelectedHref(); return; }
    if (k === '0') { e.preventDefault(); fitView(); return; }
    if (k === '1') { e.preventDefault(); zoomTo(1); return; }
    if (k === '=' || k === '+') { e.preventDefault(); zoomStep(1.2); return; }
    if (k === '-') { e.preventDefault(); zoomStep(1 / 1.2); return; }
    if (k === 'c') { e.preventDefault(); copySelected(); return; }
    if (k === 'x') { e.preventDefault(); cutSelected(); return; }
    if (k === 'v') { e.preventDefault(); pasteIntoSelected(); return; }
    if (k === '/') { e.preventDefault(); openShortcutsModal(); return; }
    return;
  }

  if (e.key === 'Escape') { e.preventDefault(); handleEscapeEditor(); return; }
  if (e.key === 'Tab') { e.preventDefault(); addChild(); return; }
  if (e.key === 'Enter') { e.preventDefault(); addSibling(); return; }
  if (e.key === 'F2') { e.preventDefault(); if (state.selection && state.selection.type === 'node') startEdit(state.selection.id); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
  if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); reorderSelected(-1); return; }
  if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); reorderSelected(1); return; }
  if (DIRS[e.key]) { e.preventDefault(); navigateSpatial(e.key); return; }
  if (e.key === '?') { e.preventDefault(); openShortcutsModal(); return; }
}

function onKeyUp(e) {
  if (e.key === ' ' || e.code === 'Space') {
    if (state.space) {
      state.space = false;
      els.canvasWrap.classList.remove('space-pan');
    }
  }
}

// ===========================================================================
// Drag & drop import
// ===========================================================================
let dragDepth = 0;

function showDropOverlay(show) {
  let ov = $('#drop-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'drop-overlay';
    ov.className = 'drop-overlay hidden';
    ov.innerHTML = `<div class="drop-card">${ic('Upload')}<b>松开以导入文件</b><span>支持 XMind / FreeMind / OPML / Markdown / .tww</span></div>`;
    document.body.appendChild(ov);
  }
  ov.classList.toggle('hidden', !show);
}

function hasFiles(e) {
  const dt = e.dataTransfer;
  if (!dt) return false;
  if (dt.types) {
    for (let i = 0; i < dt.types.length; i++) if (dt.types[i] === 'Files') return true;
  }
  return false;
}

async function importDroppedFile(file) {
  if (!file) return;
  if (file.size > 60 * 1024 * 1024) {
    toast('文件过大（超过 60 MB），无法导入。', 'error');
    return;
  }
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    await importPicked({ name: file.name, ext, base64: bytesToBase64(bytes) });
  } catch (e) {
    showErrorModal('无法导入该文件', (e && e.message) || '文件读取失败。', file.name || '');
  }
}

// ===========================================================================
// Global click action dispatch
// ===========================================================================
async function onDocumentClick(e) {
  const actionEl = e.target.closest ? e.target.closest('[data-action]') : null;
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === 'modal-backdrop') {
    if (e.target.classList.contains('modal-backdrop') && state.modal && modalDismissible(state.modal)) closeModal(false);
    return;
  }
  const inCtx = !!actionEl.closest('#ctx-root');
  const inModal = !!actionEl.closest('#modal-root');
  let markersRect = null;
  if (inCtx && action === 'open-markers') markersRect = actionEl.getBoundingClientRect();
  if (inCtx) closeCtx();
  const ds = actionEl.dataset || {};

  switch (action) {
    // ---- modals
    case 'modal-close':
      if (state.modal && modalDismissible(state.modal)) closeModal(false);
      break;
    case 'confirm-ok': closeModal(true); break;
    case 'confirm-cancel': closeModal(false); break;
    case 'export-format': exportFormatFlow(ds.format); break;
    case 'restore-backup': restoreBackupFlow(ds.name); break;
    case 'recovery-restore': restoreRecoveryFlow(ds.id); break;
    case 'recovery-discard': discardRecoveryFlow(ds.id); break;
    case 'recovery-later': state.modal = null; renderModal(); break;

    // ---- home
    case 'home-tab':
      state.home.tab = ds.tab === 'recent' ? 'recent' : 'templates';
      state.home.scrollTop = 0;
      closePopover(); closeCtx();
      renderHome({ resetScroll: true });
      if (state.home.tab === 'recent') refreshRecents();
      break;
    case 'home-category':
      state.home.category = ds.cat || '全部';
      renderHome();
      break;
    case 'new-blank': newBlankFlow(); break;
    case 'use-template': openTemplateFlow(ds.id); break;
    case 'import-file': importFlow(); break;
    case 'open-recent': openRecentFlow(ds.key); break;
    case 'remove-recent': removeRecentFlow(ds.key); break;
    case 'open-shortcuts': openShortcutsModal(); break;
    case 'open-data-dir': api.app.openDataDir(); break;
    case 'refresh-recents': refreshRecents(); break;
    case 'open-appearance': {
      if (state.view !== 'home') break;
      if (state.popover && state.popover.type === 'appearance') {
        closePopover();
        break;
      }
      const r = actionEl.getBoundingClientRect();
      state.popover = { type: 'appearance', anchor: { x: r.left + r.width / 2, y: r.top } };
      renderPopover();
      break;
    }
    case 'set-appearance': {
      if (state.view !== 'home') break;
      applyAppearance(ds.id, { persist: true });
      if (state.popover && state.popover.type === 'appearance') renderPopover();
      break;
    }

    // ---- editor chrome
    case 'go-home': goHome(); break;
    case 'open-layouts': {
      if (!state.doc) break;
      const r = actionEl.getBoundingClientRect();
      if (state.popover && state.popover.type === 'layouts') state.popover = null;
      else state.popover = { type: 'layouts', anchor: { x: r.left + r.width / 2, y: r.bottom } };
      renderPopover();
      break;
    }
    case 'open-themes': {
      if (!state.doc) break;
      const r = actionEl.getBoundingClientRect();
      if (state.popover && state.popover.type === 'themes') state.popover = null;
      else state.popover = { type: 'themes', anchor: { x: r.left + r.width / 2, y: r.bottom } };
      renderPopover();
      break;
    }
    case 'close-popover': closePopover(); break;
    case 'set-layout': closePopover(); setLayout(ds.id); break;
    case 'set-theme': closePopover(); setTheme(ds.id); break;
    case 'set-line': setLine(ds.value); break;
    case 'set-density': setDensity(ds.value); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'toggle-pin': togglePinFlow(); break;
    case 'enter-mini': enterMiniFlow(); break;
    case 'exit-mini': exitMiniFlow(); break;
    case 'toggle-inspector': toggleInspector(); break;
    case 'open-export': openExportModal(); break;
    case 'save-retry': if (state.doc) saveNow({ manual: true }); break;
    case 'win-minimize': api.win.minimize(); break;
    case 'win-maximize': api.win.toggleMaximize(); break;
    case 'win-close': api.win.close(); break;

    // ---- zoom
    case 'zoom-in': zoomStep(1.2); break;
    case 'zoom-out': zoomStep(1 / 1.2); break;
    case 'zoom-fit': fitView(); break;
    case 'zoom-100': zoomTo(1); break;

    // ---- tree operations / dock
    case 'add-child': addChild(); break;
    case 'add-sibling': addSibling(); break;
    case 'start-edit': if (state.selection && state.selection.type === 'node') startEdit(state.selection.id); break;
    case 'delete-selected': deleteSelected(); break;
    case 'toggle-collapse': toggleCollapse(ds.id); break;
    case 'toggle-note': focusInspectorField('note'); break;
    case 'open-markers': openMarkersPopover(actionEl, markersRect); break;
    case 'add-relation': startConnect(); break;
    case 'cancel-connect': cancelConnect(); break;
    case 'copy-selected': copySelected(); break;
    case 'cut-selected': cutSelected(); break;
    case 'paste-selected': pasteIntoSelected(); break;
    case 'paste-root': pasteRoot(); break;

    // ---- inspector
    case 'insp-tab':
      state.inspector.tab = ds.tab === 'canvas' ? 'canvas' : 'node';
      renderInspector();
      updateDockState();
      break;
    case 'set-shape': setNodeShape(ds.value); break;
    case 'set-fill': setNodeFill(ds.value); break;
    case 'set-color': setNodeColor(ds.value); break;
    case 'toggle-bold': toggleBold(); break;
    case 'toggle-italic': toggleItalic(); break;
    case 'font-minus': stepFontSize(-1); break;
    case 'font-plus': stepFontSize(1); break;
    case 'reset-style': resetStyle(); break;
    case 'toggle-marker': toggleMarker(ds.id); break;
    case 'reset-node-offset': resetNodeOffset(ds.id || null); break;
    case 'reset-all-offsets': resetAllOffsets(); break;
    case 'save-version': saveVersionFlow(); break;
    case 'open-history': openHistoryModal(); break;
    case 'open-href': openSelectedHref(); break;
    case 'set-rel-color': setRelColor(ds.value); break;
    case 'flip-rel': flipRel(ds.value != null ? Number(ds.value) : null); break;
    case 'delete-rel': deleteRel(); break;
    case 'focus-rel-label': focusInspectorField('rel-label'); break;

    // ---- search
    case 'search-prev': searchNavigate(-1); break;
    case 'search-next': searchNavigate(1); break;
    case 'search-close': closeSearch(); break;

    default:
      break;
  }
  if (actionEl.tagName === 'BUTTON' && !inModal) {
    try { actionEl.blur(); } catch {}
  }
}

// ===========================================================================
// Event wiring
// ===========================================================================
function onTitleInput() {
  if (!state.doc) return;
  const val = els.titleInput.value;
  applyDoc('重命名导图', (doc) => {
    doc.title = val;
    doc.titleAuto = false;
  }, { coalesce: 'title', render: 'none' });
}

function onTitleBlur() {
  if (!state.doc) return;
  const cur = (state.doc.title || '').trim();
  if (!cur) {
    applyDoc('重命名导图', (doc) => {
      doc.title = (doc.root.text || '').trim() || '未命名导图';
      doc.titleAuto = true;
    }, { coalesce: 'title', render: 'none' });
    els.titleInput.value = state.doc.title;
  } else if (cur !== state.doc.title) {
    applyDoc('重命名导图', (doc) => { doc.title = cur; }, { coalesce: 'title', render: 'none' });
  }
  scheduleTitleSync();
}

function wireEvents() {
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('pointerdown', (e) => {
    if (state.ctxMenu) {
      if (!(e.target.closest && e.target.closest('#ctx-root'))) closeCtx();
    }
    if (state.popover) {
      const inPop = e.target.closest && e.target.closest('#popover-root');
      const trigger = e.target.closest && e.target.closest('[data-action="open-layouts"], [data-action="open-themes"], [data-action="open-markers"], [data-action="open-appearance"]');
      if (!inPop && !trigger) closePopover();
    }
  }, true);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('blur', () => {
    state.space = false;
    if (els.canvasWrap) els.canvasWrap.classList.remove('space-pan');
    if (state.pan) {
      state.pan = null;
      els.canvasWrap.classList.remove('panning');
    }
    if (state.drag) cancelActiveDrag();
  });
  window.addEventListener('resize', () => {
    closePopover();
    closeCtx();
    if (state.view === 'editor' && state.doc) scheduleFit();
  });

  els.titleInput.addEventListener('input', onTitleInput);
  els.titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); els.titleInput.blur(); }
    if (e.key === 'Escape') { e.preventDefault(); els.titleInput.blur(); }
  });
  els.titleInput.addEventListener('blur', onTitleBlur);
  els.titleInput.addEventListener('focus', () => { try { els.titleInput.select(); } catch {} });

  els.inspector.addEventListener('input', onInspectorInput);
  els.inspector.addEventListener('keydown', (e) => {
    if (e.target && e.target.matches && e.target.matches('input.insp-input') && e.key === 'Enter') {
      e.preventDefault();
      e.target.blur();
    }
    if (e.target && e.target.matches && e.target.matches('input.insp-input') && e.key === 'Escape') {
      e.preventDefault();
      e.target.blur();
    }
  });

  els.searchInput.addEventListener('input', (e) => runSearch(e.target.value));
  els.searchInput.addEventListener('keydown', onSearchKeyDown);

  els.canvasWrap.addEventListener('pointerdown', onCanvasPointerDown);
  els.canvasWrap.addEventListener('wheel', onCanvasWheel, { passive: false });
  els.canvasWrap.addEventListener('dblclick', onCanvasDblClick);
  els.canvasWrap.addEventListener('contextmenu', onCanvasContextMenu);

  els.homeRoot.addEventListener('scroll', (e) => {
    const t = e.target;
    if (t && t.id === 'home-scroll') state.home.scrollTop = t.scrollTop;
  }, true);

  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    showDropOverlay(true);
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) showDropOverlay(false);
  });
  window.addEventListener('drop', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    dragDepth = 0;
    showDropOverlay(false);
    importDroppedFile(e.dataTransfer.files[0]);
  });
}

// ===========================================================================
// Boot
// ===========================================================================
async function boot() {
  buildEditorShell();
  wireEvents();
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load('500 14px "Manrope Variable"'),
        document.fonts.load('800 14px "Manrope Variable"'),
        document.fonts.load('400 22px "Newsreader Variable"'),
        document.fonts.load('italic 400 22px "Newsreader Variable"'),
      ]).catch(() => {});
    }
  } catch {}
  await loadPrefs();
  try {
    const info = await api.app.getInfo();
    if (info && info.ok) state.home.info = info;
  } catch {}
  document.documentElement.dataset.view = 'home';
  state.home.loading = true;
  applyAppearance(state.appearance, { persist: false });
  renderHome();
  await refreshRecents();

  // Register main-process events (preload buffers early messages).
  api.onBeforeClose(() => {
    (async () => {
      try {
        if (state.view === 'editor' && state.doc) {
          if (state.editingId) finishEdit(false);
          await flushSave();
        }
      } catch (e) {
        console.error('before-close flush failed', e);
      }
      api.app.closeReady();
    })();
  });
  api.onOpenPath((filePath) => { openPathFlow(filePath); });
  api.onWindowState((ws) => {
    if (!ws) return;
    state.pinned = !!ws.pinned;
    state.maximized = !!ws.maximized;
    if (typeof ws.alwaysOnTopSetting === 'boolean') state.pinSetting = ws.alwaysOnTopSetting;
    if (state.doc && state.view === 'editor' && state.mini !== !!ws.mini) {
      state.mini = !!ws.mini;
      applyMiniLayout();
    }
    updateTopbarMeta();
  });

  // Launch file (double-clicked .tww) takes precedence over recovery prompts.
  let launch = null;
  try {
    const lf = await api.app.takeLaunchFile();
    launch = lf && lf.filePath;
  } catch {}
  if (launch) {
    await openPathFlow(launch);
  } else {
    try {
      const rec = await api.recovery.scan();
      if (rec && rec.ok && rec.candidates && rec.candidates.length) openRecoveryModal(rec.candidates);
    } catch {}
  }
  document.documentElement.classList.add('ready');
}

boot().catch((e) => {
  console.error('boot failed', e);
  try {
    document.body.innerHTML = `<div style="padding:40px;font-family:sans-serif"><h2>ThoughtWeave 启动遇到问题</h2><pre>${escapeHtml((e && e.stack) || String(e))}</pre></div>`;
  } catch {}
});
