'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

// Event channels are bridged with an early buffer so messages sent by the main
// process before the renderer finishes booting (e.g. a double-clicked .tww file)
// are never lost.
const EVENT_CHANNELS = ['app:before-close', 'app:open-path', 'win:state'];
const listeners = new Map();
const buffered = new Map();

for (const channel of EVENT_CHANNELS) {
  listeners.set(channel, new Set());
  buffered.set(channel, []);
  ipcRenderer.on(channel, (_event, payload) => {
    const set = listeners.get(channel);
    if (!set || set.size === 0) {
      const q = buffered.get(channel);
      q.push(payload);
      if (q.length > 20) q.shift();
      return;
    }
    for (const cb of Array.from(set)) {
      try {
        cb(payload);
      } catch (err) {
        console.error('[preload listener]', channel, err);
      }
    }
  });
}

function on(channel, callback) {
  if (typeof callback !== 'function' || !listeners.has(channel)) return () => {};
  const set = listeners.get(channel);
  set.add(callback);
  const q = buffered.get(channel);
  if (q && q.length) {
    const pending = q.splice(0, q.length);
    for (const payload of pending) {
      try {
        callback(payload);
      } catch (err) {
        console.error('[preload listener]', channel, err);
      }
    }
  }
  return () => set.delete(callback);
}

contextBridge.exposeInMainWorld('tww', {
  doc: {
    save: (payload) => invoke('doc:save', payload),
    saveAs: (payload) => invoke('doc:save-as', payload),
    openDialog: () => invoke('doc:open-dialog'),
    openPath: (filePath) => invoke('doc:open-path', filePath),
    openRecent: (key) => invoke('doc:open-recent', key),
    removeRecent: (key) => invoke('doc:remove-recent', key),
    exportSave: (payload) => invoke('doc:export-save', payload),
  },
  recent: {
    list: () => invoke('recent:list'),
    previews: () => invoke('recent:previews'),
  },
  backup: {
    list: (docId) => invoke('backup:list', docId),
    read: (payload) => invoke('backup:read', payload),
    create: (payload) => invoke('backup:create', payload),
  },
  recovery: {
    scan: () => invoke('recovery:scan'),
    discard: (docId) => invoke('recovery:discard', docId),
  },
  fs: {
    pickImport: () => invoke('file:pick-import'),
  },
  settings: {
    get: () => invoke('settings:get'),
    set: (patch) => invoke('settings:set', patch),
  },
  win: {
    minimize: () => invoke('win:minimize'),
    toggleMaximize: () => invoke('win:toggle-maximize'),
    close: () => invoke('win:close'),
    setPin: (flag) => invoke('win:set-pin', flag),
    setMini: (flag) => invoke('win:set-mini', flag),
    setTitle: (title) => invoke('win:set-title', title),
    showItem: (filePath) => invoke('win:show-item', filePath),
  },
  app: {
    openDataDir: () => invoke('app:open-data-dir'),
    openExternal: (url) => invoke('app:open-external', url),
    getInfo: () => invoke('app:get-info'),
    takeLaunchFile: () => invoke('app:take-launch-file'),
    closeReady: () => ipcRenderer.send('app:close-ready'),
  },
  onBeforeClose: (cb) => on('app:before-close', cb),
  onOpenPath: (cb) => on('app:open-path', cb),
  onWindowState: (cb) => on('win:state', cb),
});
