'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  screen,
  Menu,
  session,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;
const safety = require('./safety');

const {
  ensureDir,
  exists,
  atomicWrite,
  readJson,
  safeId,
  countNodes,
  humanError,
  readNativeDoc,
} = safety;

// ---------------------------------------------------------------------------
// Paths (overridable for automated tests through TWW_USER_DATA)
// ---------------------------------------------------------------------------
if (process.env.TWW_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.TWW_USER_DATA));
} else {
  app.setPath('userData', path.join(app.getPath('appData'), 'ThoughtWeave'));
}
app.setName('ThoughtWeave');

const DATA_ROOT = app.getPath('userData');
const DIRS = {
  drafts: path.join(DATA_ROOT, 'drafts'),
  recovery: path.join(DATA_ROOT, 'recovery'),
  backups: path.join(DATA_ROOT, 'backups'),
  logs: path.join(DATA_ROOT, 'logs'),
};
const FILES = {
  recent: path.join(DATA_ROOT, 'recent.json'),
  settings: path.join(DATA_ROOT, 'settings.json'),
};

const DEFAULT_SETTINGS = {
  alwaysOnTop: false,
  inspector: true,
  appearance: 'paper',
  bounds: null,
  maximized: false,
};

// Window backdrop matches the chosen home appearance so launching in a dark appearance doesn't flash light.
const APPEARANCE_BACKDROPS = {
  paper: '#F3EFE6',
  frost: '#EDF1F7',
  sage: '#EAF0EA',
  lilac: '#F0EEF8',
  midnight: '#15161A',
  pine: '#0F1714',
};

// ---------------------------------------------------------------------------
// Single instance
// ---------------------------------------------------------------------------
function fileArgFromArgv(argv) {
  for (const a of (argv || []).slice(1)) {
    if (typeof a !== 'string' || a.startsWith('-')) continue;
    if (!/\.tww$/i.test(a)) continue;
    try {
      if (fs.existsSync(a)) return path.resolve(a);
    } catch {}
  }
  return null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------
let win = null;
let settings = { ...DEFAULT_SETTINGS };
let settingsTimer = null;
let boundsTimer = null;
let allowClose = false;
let closeRequested = false;
let closeTimer = null;
let isMini = false;
let miniState = null;
let pendingLaunchFile = fileArgFromArgv(process.argv);
let saveQueue = Promise.resolve();
let rendererReady = false;

function enqueue(fn) {
  const p = saveQueue.then(fn, fn);
  saveQueue = p.catch(() => {});
  return p;
}

function nowIso() {
  return new Date().toISOString();
}

async function logError(scope, err) {
  try {
    await ensureDir(DIRS.logs);
    const line = `[${nowIso()}] ${scope}: ${(err && err.stack) || err}\n`;
    await fsp.appendFile(path.join(DIRS.logs, 'main.log'), line, 'utf8');
  } catch {}
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
async function loadSettings() {
  try {
    const raw = await readJson(FILES.settings);
    if (raw && typeof raw === 'object') settings = { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function persistSettings() {
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    atomicWrite(FILES.settings, JSON.stringify(settings, null, 2)).catch((e) => logError('settings', e));
  }, 120);
}

// ---------------------------------------------------------------------------
// Recents
// ---------------------------------------------------------------------------
function draftPathFor(docId) {
  return path.join(DIRS.drafts, `${safeId(docId)}.tww`);
}

function entryFromDoc(doc, filePath, draft) {
  return {
    key: draft ? `draft:${doc.id}` : filePath,
    filePath: draft ? null : filePath,
    draft: !!draft,
    docId: doc.id,
    title: doc.title || (doc.root && doc.root.text) || '未命名导图',
    updatedAt: doc.updatedAt || Date.now(),
    theme: doc.theme || 'ink',
    layout: doc.layout || 'mindmap',
    nodeCount: countNodes(doc.root),
  };
}

async function readRecent() {
  try {
    const raw = await readJson(FILES.recent);
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e === 'object' && e.key) : [];
  } catch {
    return [];
  }
}

async function writeRecent(list) {
  await atomicWrite(FILES.recent, JSON.stringify(list.slice(0, 24), null, 2));
}

async function upsertRecent(doc, filePath, draft) {
  const list = await readRecent();
  const entry = entryFromDoc(doc, filePath, draft);
  const filtered = list.filter(
    (e) =>
      e.key !== entry.key &&
      e.key !== `draft:${doc.id}` &&
      !(filePath && e.filePath === filePath) &&
      !(filePath && e.docId === doc.id && e.draft)
  );
  filtered.unshift(entry);
  await writeRecent(filtered);
  return entry;
}

async function removeRecent(key) {
  const list = await readRecent();
  const next = list.filter((e) => e.key !== key);
  await writeRecent(next);
  return next;
}

// ---------------------------------------------------------------------------
// Journals, drafts, backups
// ---------------------------------------------------------------------------
function journalPathFor(docId) {
  return path.join(DIRS.recovery, `${safeId(docId)}.json`);
}

async function writeJournalDirty(doc, filePath, draft) {
  await ensureDir(DIRS.recovery);
  await atomicWrite(
    journalPathFor(doc.id),
    JSON.stringify({
      docId: doc.id,
      rev: Number(doc.rev) || 0,
      dirty: true,
      draft: !!draft,
      filePath: draft ? null : filePath,
      ts: Date.now(),
      doc,
    })
  );
}

async function writeJournalClean(doc, filePath, draft) {
  await ensureDir(DIRS.recovery);
  await atomicWrite(
    journalPathFor(doc.id),
    JSON.stringify({
      docId: doc.id,
      rev: Number(doc.rev) || 0,
      dirty: false,
      draft: !!draft,
      filePath: draft ? null : filePath,
      ts: Date.now(),
    })
  );
}

function backupDirFor(docId) {
  return path.join(DIRS.backups, safeId(docId));
}

async function listBackupFiles(docId) {
  const dir = backupDirFor(docId);
  let names = [];
  try {
    names = await fsp.readdir(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => /^\d+_\d+\.json$/.test(n))
    .map((name) => {
      const m = /^(\d+)_(\d+)\.json$/.exec(name);
      const ts = Number(m[1]);
      const rev = Number(m[2]);
      return { name, ts, rev, path: path.join(dir, name) };
    })
    .sort((a, b) => b.ts - a.ts || b.rev - a.rev);
}

async function createBackup(doc, reason = 'auto', { force = false } = {}) {
  const files = await listBackupFiles(doc.id);
  const latest = files[0] || null;
  const rev = Number(doc.rev) || 0;
  const AUTO_INTERVAL = 5 * 60 * 1000;
  if (force) {
    if (latest && latest.rev === rev) return { created: false, reason: 'same-rev' };
  } else if (latest && Date.now() - latest.ts < AUTO_INTERVAL) {
    return { created: false, reason: 'throttled' };
  }
  const dir = backupDirFor(doc.id);
  await ensureDir(dir);
  const ts = Date.now();
  const name = `${ts}_${String(rev).padStart(7, '0')}.json`;
  const payload = {
    savedAt: ts,
    savedAtIso: nowIso(),
    rev,
    reason,
    title: doc.title || (doc.root && doc.root.text) || '未命名导图',
    nodeCount: countNodes(doc.root),
    doc,
  };
  await atomicWrite(path.join(dir, name), JSON.stringify(payload));
  // Keep the newest 15 versions per document.
  const all = await listBackupFiles(doc.id);
  for (const old of all.slice(15)) {
    await fsp.rm(old.path, { force: true }).catch(() => {});
  }
  return { created: true, name, savedAt: ts, rev };
}

async function listBackups(docId) {
  const files = await listBackupFiles(docId);
  const out = [];
  for (const f of files) {
    try {
      const raw = await readJson(f.path);
      out.push({
        name: f.name,
        savedAt: raw.savedAt || f.ts,
        rev: raw.rev ?? f.rev,
        reason: raw.reason || 'auto',
        title: raw.title || '未命名导图',
        nodeCount: raw.nodeCount || countNodes(raw.doc && raw.doc.root),
      });
    } catch {
      out.push({ name: f.name, savedAt: f.ts, rev: f.rev, reason: 'auto', title: '未命名导图', nodeCount: 0, corrupt: true });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------
function serializeDoc(doc) {
  return JSON.stringify(doc, null, 2);
}

async function doSave({ doc, filePath = null, reason = 'auto', forceBackup = false }) {
  if (!doc || typeof doc !== 'object' || !doc.root || typeof doc.root !== 'object' || !doc.id) {
    return { ok: false, error: '无效的导图数据。' };
  }
  const draft = !filePath;
  const target = draft ? draftPathFor(doc.id) : filePath;
  try {
    await writeJournalDirty(doc, filePath, draft);
    await atomicWrite(target, serializeDoc(doc), { backup: true });
    let b = { created: false };
    try {
      b = await createBackup(doc, reason, { force: !!forceBackup });
    } catch (backupErr) {
      // The document itself is already safely on disk; a failed history snapshot must not turn that into a save error.
      logError('backup', backupErr);
    }
    await writeJournalClean(doc, filePath, draft);
    const entry = await upsertRecent(doc, filePath, draft);
    return {
      ok: true,
      savedAt: Date.now(),
      path: draft ? null : filePath,
      draft,
      rev: Number(doc.rev) || 0,
      backupCreated: b.created,
      entry,
    };
  } catch (err) {
    logError('save', err);
    return { ok: false, error: humanError(err), code: err.code || 'ESAVE' };
  }
}

async function doSaveAs({ doc, oldFilePath = null, oldDraft = false, suggestedName = '' }) {
  if (!doc || !doc.root || !doc.id) return { ok: false, error: '无效的导图数据。' };
  const defaultDir = path.join(app.getPath('documents'), 'ThoughtWeave');
  await ensureDir(defaultDir).catch(() => {});
  const safeName = String(suggestedName || doc.title || '未命名导图').replace(/[\\/:*?"<>|]/g, '').trim() || '未命名导图';
  const result = await dialog.showSaveDialog(win, {
    title: '保存思维导图',
    buttonLabel: '保存',
    defaultPath: path.join(defaultDir, `${safeName}.tww`),
    filters: [{ name: 'ThoughtWeave 导图 (*.tww)', extensions: ['tww'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation'],
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  let target = result.filePath;
  if (!/\.tww$/i.test(target)) target += '.tww';
  try {
    await writeJournalDirty(doc, target, false);
    await atomicWrite(target, serializeDoc(doc), { backup: true });
    try {
      await createBackup(doc, 'save-as', { force: true });
    } catch (backupErr) {
      logError('backup', backupErr);
    }
    await writeJournalClean(doc, target, false);
    // Remove the old draft once it is safely stored as a real file.
    if (oldDraft) {
      const draft = draftPathFor(doc.id);
      await fsp.rm(draft, { force: true }).catch(() => {});
      await fsp.rm(`${draft}.bak`, { force: true }).catch(() => {});
    }
    const list = await readRecent();
    const next = list.filter(
      (e) => e.key !== target && e.key !== `draft:${doc.id}` && !(oldDraft && e.docId === doc.id && e.draft) && e.filePath !== target
    );
    const entry = entryFromDoc(doc, target, false);
    next.unshift(entry);
    await writeRecent(next);
    return { ok: true, path: target, savedAt: Date.now(), entry };
  } catch (err) {
    logError('save-as', err);
    return { ok: false, error: humanError(err), code: err.code || 'ESAVE' };
  }
}

async function openFileByPath(filePath) {
  const raw = path.resolve(filePath);
  try {
    const { doc, fromBackup, repaired } = await readNativeDoc(raw);
    const entry = await upsertRecent(doc, raw, false);
    return { ok: true, doc, filePath: raw, draft: false, fromBackup: !!fromBackup, repaired: !!repaired, entry };
  } catch (err) {
    return { ok: false, error: humanError(err), code: err.code || 'EOPEN' };
  }
}

// ---------------------------------------------------------------------------
// Recovery scan
// ---------------------------------------------------------------------------
async function scanRecovery() {
  let names = [];
  try {
    names = await fsp.readdir(DIRS.recovery);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    if (!/\.json$/.test(name)) continue;
    const file = path.join(DIRS.recovery, name);
    let j;
    try {
      j = await readJson(file);
    } catch {
      continue;
    }
    if (!j || !j.dirty || !j.doc) continue;
    const doc = j.doc;
    if (!doc.root || !doc.id) continue;
    let persistedRev = -1;
    const target = j.filePath || draftPathFor(doc.id);
    try {
      const saved = await readJson(target);
      persistedRev = Number(saved.rev) || 0;
    } catch {
      persistedRev = -1;
    }
    const jrev = Number(j.rev) || 0;
    if (jrev > persistedRev) {
      out.push({
        docId: doc.id,
        title: doc.title || doc.root.text || '未命名导图',
        rev: jrev,
        updatedAt: doc.updatedAt || j.ts || Date.now(),
        filePath: j.filePath || null,
        draft: !j.filePath,
        nodeCount: countNodes(doc.root),
        doc,
      });
    }
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

// ---------------------------------------------------------------------------
// Imports & exports
// ---------------------------------------------------------------------------
const EXPORT_FILTERS = {
  xmind: ['XMind 导图 (*.xmind)', 'xmind'],
  mm: ['FreeMind 导图 (*.mm)', 'mm'],
  opml: ['OPML 大纲 (*.opml)', 'opml'],
  md: ['Markdown 文档 (*.md)', 'md'],
  svg: ['SVG 矢量图 (*.svg)', 'svg'],
  png: ['PNG 图片 (*.png)', 'png'],
  json: ['JSON 数据 (*.json)', 'json'],
};

// ---------------------------------------------------------------------------
// Window bounds helpers
// ---------------------------------------------------------------------------
function boundsVisible(b) {
  if (!b || typeof b.x !== 'number' || typeof b.y !== 'number' || !(b.width > 200) || !(b.height > 200)) return false;
  return screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return (
      b.x < a.x + a.width - 100 &&
      b.x + b.width > a.x + 100 &&
      b.y >= a.y - 10 &&
      b.y < a.y + a.height - 100
    );
  });
}

function saveNormalBounds() {
  if (!win || win.isDestroyed() || isMini) return;
  if (win.isMaximized() || win.isMinimized()) return;
  settings.bounds = win.getBounds();
  persistSettings();
}

function currentNormalBounds() {
  if (isMini && miniState && miniState.bounds) return miniState.bounds;
  if (win && !win.isDestroyed() && !win.isMaximized() && !win.isMinimized()) return win.getBounds();
  return settings.bounds;
}

function emitWindowState() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('win:state', {
    mini: isMini,
    pinned: !!(win.isAlwaysOnTop && win.isAlwaysOnTop()),
    maximized: win.isMaximized(),
    alwaysOnTopSetting: !!settings.alwaysOnTop,
  });
}

function enterMini() {
  if (isMini) return;
  const prevBounds = win.isMaximized() ? settings.bounds : win.getBounds();
  miniState = {
    bounds: prevBounds,
    maximized: win.isMaximized(),
    pinned: !!settings.alwaysOnTop,
  };
  const display = screen.getDisplayMatching(win.getBounds());
  const wa = display.workArea;
  const width = Math.min(520, Math.max(420, Math.round(wa.width * 0.34)));
  const height = Math.min(430, Math.max(340, Math.round(wa.height * 0.5)));
  const x = wa.x + wa.width - width - 28;
  const y = wa.y + 36;
  isMini = true;
  if (win.isMaximized()) win.unmaximize();
  win.setMinimumSize(380, 300);
  win.setAlwaysOnTop(true, 'floating');
  win.setBounds({ x, y, width, height }, true);
  emitWindowState();
}

function exitMini() {
  if (!isMini) return;
  isMini = false;
  const state = miniState || { bounds: settings.bounds, maximized: false, pinned: false };
  miniState = null;
  win.setMinimumSize(980, 640);
  win.setAlwaysOnTop(!!settings.alwaysOnTop, 'floating');
  const target = state.bounds && boundsVisible(state.bounds)
    ? state.bounds
    : { width: 1320, height: 860, x: 80, y: 60 };
  win.setBounds({ x: target.x, y: target.y, width: target.width, height: target.height }, true);
  if (state.maximized) {
    setTimeout(() => {
      if (win && !win.isDestroyed()) win.maximize();
    }, 60);
  }
  emitWindowState();
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------
function createWindow() {
  const saved = boundsVisible(settings.bounds) ? settings.bounds : null;
  const opts = {
    width: saved ? saved.width : 1320,
    height: saved ? saved.height : 860,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    show: false,
    backgroundColor: APPEARANCE_BACKDROPS[settings.appearance] || '#F3EFE6',
    title: 'ThoughtWeave',
    icon: path.join(app.getAppPath(), 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      devTools: !!process.env.TWW_DEVTOOLS,
      backgroundThrottling: false,
    },
  };
  if (saved) {
    opts.x = saved.x;
    opts.y = saved.y;
  }
  win = new BrowserWindow(opts);
  win.setMenuBarVisibility(false);
  if (settings.alwaysOnTop) win.setAlwaysOnTop(true, 'floating');

  win.once('ready-to-show', () => {
    if (!win || win.isDestroyed()) return;
    win.show();
    if (settings.maximized && !isMini) win.maximize();
  });

  win.on('resize', () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(saveNormalBounds, 300);
  });
  win.on('move', () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(saveNormalBounds, 300);
  });
  win.on('maximize', () => {
    if (!isMini) {
      settings.maximized = true;
      persistSettings();
    }
    emitWindowState();
  });
  win.on('unmaximize', () => {
    if (!isMini) {
      settings.maximized = false;
      persistSettings();
    }
    emitWindowState();
  });

  win.on('close', (e) => {
    if (allowClose) return;
    e.preventDefault();
    saveNormalBounds();
    if (closeRequested) return;
    closeRequested = true;
    try {
      win.webContents.send('app:before-close');
    } catch {}
    closeTimer = setTimeout(() => {
      allowClose = true;
      if (win && !win.isDestroyed()) win.close();
    }, 2600);
  });

  win.on('closed', () => {
    win = null;
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());

  win.webContents.on('did-finish-load', () => {
    rendererReady = true;
    if (pendingLaunchFile) {
      const f = pendingLaunchFile;
      pendingLaunchFile = null;
      win.webContents.send('app:open-path', f);
    }
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    logError('renderer-gone', new Error(JSON.stringify(details)));
  });

  win.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'));
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
function registerIpc() {
  // Documents ---------------------------------------------------------------
  ipcMain.handle('doc:save', (_e, payload) =>
    enqueue(() =>
      doSave({
        doc: payload && payload.doc,
        filePath: payload && payload.filePath ? String(payload.filePath) : null,
        reason: (payload && payload.reason) || 'auto',
        forceBackup: !!(payload && payload.forceBackup),
      })
    )
  );

  ipcMain.handle('doc:save-as', (_e, payload) => enqueue(() => doSaveAs(payload || {})));

  ipcMain.handle('doc:open-dialog', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '打开导图',
      buttonLabel: '打开',
      properties: ['openFile'],
      filters: [
        { name: 'ThoughtWeave 导图 (*.tww)', extensions: ['tww'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths || !result.filePaths[0]) return { ok: false, canceled: true };
    return openFileByPath(result.filePaths[0]);
  });

  ipcMain.handle('doc:open-path', async (_e, filePath) => {
    if (!filePath || typeof filePath !== 'string') return { ok: false, error: '无效的文件路径。' };
    return openFileByPath(filePath);
  });

  ipcMain.handle('doc:open-recent', async (_e, key) => {
    const list = await readRecent();
    const entry = list.find((e) => e.key === key);
    if (!entry) return { ok: false, error: '该记录已不存在。', code: 'MISSING' };
    const target = entry.filePath || draftPathFor(entry.docId);
    try {
      const { doc, fromBackup, repaired } = await readNativeDoc(target);
      const fresh = entryFromDoc(doc, entry.draft ? null : target, !!entry.draft);
      const next = [fresh, ...list.filter((e) => e.key !== key)];
      await writeRecent(next);
      return { ok: true, doc, filePath: entry.draft ? null : target, draft: !!entry.draft, fromBackup: !!fromBackup, repaired: !!repaired };
    } catch (err) {
      return { ok: false, error: humanError(err), code: err.code || 'EOPEN' };
    }
  });

  ipcMain.handle('doc:remove-recent', async (_e, key) => {
    const next = await removeRecent(String(key || ''));
    return { ok: true, list: next };
  });

  ipcMain.handle('recent:list', async () => ({ ok: true, list: await readRecent() }));

  ipcMain.handle('recent:previews', async () => {
    const list = (await readRecent()).slice(0, 9);
    const out = [];
    for (const entry of list) {
      const target = entry.filePath || draftPathFor(entry.docId);
      try {
        const { doc } = await readNativeDoc(target);
        out.push({ key: entry.key, ok: true, doc });
      } catch (err) {
        out.push({ key: entry.key, ok: false, error: humanError(err) });
      }
    }
    return { ok: true, previews: out };
  });

  // Imports & exports --------------------------------------------------------
  ipcMain.handle('file:pick-import', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '导入导图或大纲',
      buttonLabel: '导入',
      properties: ['openFile'],
      filters: [
        { name: '支持的导图与大纲', extensions: ['xmind', 'mm', 'opml', 'md', 'markdown', 'txt', 'tww', 'json'] },
        { name: 'XMind 导图 (*.xmind)', extensions: ['xmind'] },
        { name: 'FreeMind 导图 (*.mm)', extensions: ['mm'] },
        { name: 'OPML 大纲 (*.opml)', extensions: ['opml'] },
        { name: 'Markdown / 文本 (*.md, *.txt)', extensions: ['md', 'markdown', 'txt'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths || !result.filePaths[0]) return { ok: false, canceled: true };
    const filePath = result.filePaths[0];
    try {
      const stat = await fsp.stat(filePath);
      if (stat.size > 60 * 1024 * 1024) return { ok: false, error: '文件过大（超过 60 MB），无法导入。' };
      const buf = await fsp.readFile(filePath);
      return {
        ok: true,
        name: path.basename(filePath),
        ext: path.extname(filePath).slice(1).toLowerCase(),
        base64: buf.toString('base64'),
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  });

  ipcMain.handle('doc:export-save', async (_e, payload) => {
    const ext = String((payload && payload.ext) || '').replace(/^\./, '').toLowerCase();
    if (!EXPORT_FILTERS[ext]) return { ok: false, error: '不支持的导出格式。' };
    const [filterName, filterExt] = EXPORT_FILTERS[ext];
    const dir = path.join(app.getPath('documents'), 'ThoughtWeave');
    await ensureDir(dir).catch(() => {});
    const safeName = String((payload && payload.suggestedName) || '未命名导图').replace(/[\\/:*?"<>|]/g, '').trim() || '未命名导图';
    const result = await dialog.showSaveDialog(win, {
      title: '导出为 ' + ext.toUpperCase(),
      buttonLabel: '导出',
      defaultPath: path.join(dir, `${safeName}.${ext}`),
      filters: [{ name: filterName, extensions: [filterExt] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    let target = result.filePath;
    if (!new RegExp(`\\.${ext}$`, 'i').test(target)) target += `.${ext}`;
    try {
      const buf = Buffer.from(String((payload && payload.dataBase64) || ''), 'base64');
      await atomicWrite(target, buf, { backup: false });
      return { ok: true, path: target };
    } catch (err) {
      logError('export', err);
      return { ok: false, error: humanError(err) };
    }
  });

  // Backups ------------------------------------------------------------------
  ipcMain.handle('backup:list', async (_e, docId) => ({ ok: true, list: await listBackups(String(docId || '')) }));

  ipcMain.handle('backup:read', async (_e, { docId, name }) => {
    if (!docId || !name || !/^\d+_\d+\.json$/.test(String(name))) return { ok: false, error: '无效的版本记录。' };
    try {
      const raw = await readJson(path.join(backupDirFor(docId), name));
      if (!raw || !raw.doc || !raw.doc.root) return { ok: false, error: '版本文件已损坏。' };
      return { ok: true, doc: raw.doc, meta: { savedAt: raw.savedAt, rev: raw.rev, title: raw.title, reason: raw.reason } };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  });

  ipcMain.handle('backup:create', (_e, payload) =>
    enqueue(async () => {
      try {
        if (!payload || !payload.doc || !payload.doc.id) return { ok: false, error: '无效的导图数据。' };
        const res = await createBackup(payload.doc, payload.reason || 'manual', { force: true });
        return { ok: true, ...res };
      } catch (err) {
        return { ok: false, error: humanError(err) };
      }
    })
  );

  // Recovery -----------------------------------------------------------------
  ipcMain.handle('recovery:scan', async () => {
    try {
      const candidates = await scanRecovery();
      return { ok: true, candidates };
    } catch (err) {
      return { ok: false, error: humanError(err), candidates: [] };
    }
  });

  ipcMain.handle('recovery:discard', async (_e, docId) => {
    try {
      await fsp.rm(journalPathFor(String(docId || '')), { force: true });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  });

  // Settings -----------------------------------------------------------------
  ipcMain.handle('settings:get', async () => ({ ok: true, settings }));

  ipcMain.handle('settings:set', async (_e, patch) => {
    if (patch && typeof patch === 'object') {
      settings = { ...settings, ...patch };
      persistSettings();
    }
    return { ok: true, settings };
  });

  // Window controls ----------------------------------------------------------
  ipcMain.handle('win:minimize', () => {
    if (win) win.minimize();
    return { ok: true };
  });

  ipcMain.handle('win:toggle-maximize', () => {
    if (!win) return { ok: false };
    if (isMini) return { ok: false, mini: true };
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return { ok: true, maximized: win.isMaximized() };
  });

  ipcMain.handle('win:close', () => {
    if (win) win.close();
    return { ok: true };
  });

  ipcMain.handle('win:set-pin', (_e, flag) => {
    const next = !!flag;
    if (isMini) {
      // In mini mode the window is always on top; remember the preference for normal mode.
      settings.alwaysOnTop = next;
      persistSettings();
      return { ok: true, pinned: true, setting: next };
    }
    settings.alwaysOnTop = next;
    persistSettings();
    if (win) win.setAlwaysOnTop(next, 'floating');
    emitWindowState();
    return { ok: true, pinned: next, setting: next };
  });

  ipcMain.handle('win:set-mini', (_e, flag) => {
    if (!win) return { ok: false };
    if (flag) enterMini();
    else exitMini();
    return {
      ok: true,
      mini: isMini,
      pinned: win.isAlwaysOnTop(),
      alwaysOnTopSetting: !!settings.alwaysOnTop,
      minimized: false,
    };
  });

  ipcMain.handle('win:set-title', (_e, title) => {
    if (win) win.setTitle(`${String(title || '未命名导图')} — ThoughtWeave`);
    return { ok: true };
  });

  ipcMain.handle('win:show-item', (_e, filePath) => {
    if (filePath && typeof filePath === 'string') shell.showItemInFolder(filePath);
    return { ok: true };
  });

  // App misc ---------------------------------------------------------------
  ipcMain.handle('app:open-data-dir', async () => {
    await ensureDir(DATA_ROOT);
    await shell.openPath(DATA_ROOT);
    return { ok: true };
  });

  ipcMain.handle('app:open-external', async (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false, error: '仅支持打开 http/https 链接。' };
  });

  ipcMain.handle('app:get-info', () => ({
    ok: true,
    version: app.getVersion(),
    dataDir: DATA_ROOT,
    draftsDir: DIRS.drafts,
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('app:take-launch-file', () => {
    const f = pendingLaunchFile;
    pendingLaunchFile = null;
    return { ok: true, filePath: f || null };
  });

  ipcMain.on('app:close-ready', () => {
    clearTimeout(closeTimer);
    allowClose = true;
    if (!win || win.isDestroyed()) return;
    // Renderer finished flushing. If we're in mini mode the real bounds are already saved in settings.
    win.close();
  });
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
app.on('second-instance', (_e, argv) => {
  const f = fileArgFromArgv(argv);
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (f) win.webContents.send('app:open-path', f);
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await ensureDir(DIRS.drafts);
  await ensureDir(DIRS.recovery);
  await ensureDir(DIRS.backups);
  await loadSettings();
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  clearTimeout(settingsTimer);
  if (!app.isQuitting) {
    // Persist the latest settings synchronously-ish before exiting.
    try {
      fs.mkdirSync(DATA_ROOT, { recursive: true });
      fs.writeFileSync(FILES.settings, JSON.stringify(settings, null, 2));
    } catch {}
  }
  app.quit();
});

app.on('before-quit', () => {
  app.isQuitting = true;
});
