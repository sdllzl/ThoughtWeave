'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

async function exists(file) {
  try {
    await fsp.access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * Durable, crash-friendly write:
 * write to a sibling temp file → fsync → (optionally keep previous as .bak) → rename over target.
 */
async function atomicWrite(file, data, { backup = false } = {}) {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  let handle;
  try {
    handle = await fsp.open(tmp, 'w');
    await handle.writeFile(data);
    try {
      await handle.sync();
    } catch {
      /* fsync is best-effort on some filesystems */
    }
    await handle.close();
    handle = null;
    if (backup && (await exists(file))) {
      try {
        const bakTmp = `${file}.bak.tmp`;
        await fsp.copyFile(file, bakTmp);
        await fsp.rename(bakTmp, `${file}.bak`);
      } catch {
        /* the .bak copy is an extra safety net; never block the primary save because of it */
      }
    }
    try {
      await fsp.rename(tmp, file);
    } catch (err) {
      if (err && ['EEXIST', 'EPERM', 'EACCES'].includes(err.code)) {
        // Windows can refuse to replace an existing file while another process has a handle on it.
        await fsp.rm(file, { force: true });
        await fsp.rename(tmp, file);
      } else {
        throw err;
      }
    }
  } catch (err) {
    if (handle) {
      try {
        await handle.close();
      } catch {}
    }
    try {
      await fsp.rm(tmp, { force: true });
    } catch {}
    throw err;
  }
}

async function readJson(file) {
  const text = await fsp.readFile(file, 'utf8');
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

function isNativeDoc(raw) {
  return !!raw && typeof raw === 'object' && raw.format === 'thoughtweave' && raw.root && typeof raw.root === 'object';
}

function safeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'doc';
}

function countNodes(node) {
  if (!node || typeof node !== 'object') return 0;
  let n = 1;
  if (Array.isArray(node.children)) for (const c of node.children) n += countNodes(c);
  return n;
}

function humanError(err) {
  const code = err && err.code;
  const map = {
    EACCES: '没有访问权限，请检查文件是否被占用，或换一个位置保存。',
    EPERM: '操作被系统拒绝，文件可能正被其他程序占用。',
    ENOSPC: '磁盘空间不足，无法写入。请清理磁盘后重试。',
    ENOENT: '文件或目录不存在，可能已被移动或删除。',
    EROFS: '目标位置是只读的，无法写入。',
    EBUSY: '文件正被其他程序占用，请稍后重试。',
  };
  if (code && map[code]) return map[code];
  return (err && err.message) || '未知错误';
}

async function readNativeDoc(filePath) {
  const tryRead = async (file) => {
    const raw = await readJson(file);
    if (!isNativeDoc(raw)) {
      const e = new Error('文件不是有效的 ThoughtWeave 导图。');
      e.code = 'ENOTNATIVE';
      throw e;
    }
    return raw;
  };
  let primaryErr = null;
  if (await exists(filePath)) {
    try {
      return { doc: await tryRead(filePath), fromBackup: false, repaired: false };
    } catch (err) {
      primaryErr = err;
    }
  }
  const bak = `${filePath}.bak`;
  if (await exists(bak)) {
    try {
      const doc = await tryRead(bak);
      return { doc, fromBackup: true, repaired: true, primaryError: primaryErr ? humanError(primaryErr) : null };
    } catch (err) {
      if (!primaryErr) primaryErr = err;
    }
  }
  if (!primaryErr) {
    const e = new Error('文件不存在。');
    e.code = 'ENOENT';
    throw e;
  }
  throw primaryErr;
}

module.exports = {
  ensureDir,
  exists,
  atomicWrite,
  readJson,
  isNativeDoc,
  safeId,
  countNodes,
  humanError,
  readNativeDoc,
};
