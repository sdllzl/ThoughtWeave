import test from 'node:test';
import assert from 'node:assert/strict';

const { APPEARANCES, APPEARANCE_MAP, DEFAULT_APPEARANCE, getAppearance } = await import('../../src/renderer/src/appearances.js');
const { luminance } = await import('../../src/renderer/src/util.js');

const HEX = /^#[0-9a-fA-F]{6}$/;
const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

test('home appearance catalog is complete and every theme defines the same tokens', () => {
  assert.equal(APPEARANCES.length, 6);
  assert.equal(DEFAULT_APPEARANCE, 'paper');
  const base = APPEARANCE_MAP.paper;
  assert.ok(base);
  const baseKeys = Object.keys(base.vars).sort();
  const ids = new Set();
  for (const a of APPEARANCES) {
    assert.ok(!ids.has(a.id), `duplicate appearance id ${a.id}`);
    ids.add(a.id);
    for (const k of ['id', 'name', 'en', 'mood']) assert.ok(typeof a[k] === 'string' && a[k].length > 0, `${a.id}.${k}`);
    assert.ok(['light', 'dark'].includes(a.mode), `${a.id}: mode`);
    assert.deepEqual(Object.keys(a.vars).sort(), baseKeys, `${a.id}: token keys must match the default appearance`);
    for (const [k, v] of Object.entries(a.vars)) assert.ok(typeof v === 'string' && v.trim().length > 0, `${a.id}: ${k}`);
    for (const k of ['bg', 'side', 'surface', 'ink', 'accent']) assert.match(a.swatch[k], HEX, `${a.id}.swatch.${k}`);
    assert.equal(a.overlay.mode, a.mode, `${a.id}: overlay mode`);
    for (const k of ['bg', 'text', 'muted', 'border', 'accent']) assert.match(a.overlay[k], HEX, `${a.id}.overlay.${k}`);
  }
  assert.deepEqual(APPEARANCES.filter((a) => a.mode === 'light').map((a) => a.id), ['paper', 'frost', 'sage', 'lilac']);
  assert.deepEqual(APPEARANCES.filter((a) => a.mode === 'dark').map((a) => a.id), ['midnight', 'pine']);
  assert.equal(getAppearance('not-a-theme').id, 'paper');
});

test('home appearance surfaces keep text readable', () => {
  for (const a of APPEARANCES) {
    const v = a.vars;
    const bg = v['--home-bg'];
    assert.ok(contrast(v['--home-ink'], bg) >= 12, `${a.id}: primary ink contrast`);
    assert.ok(contrast(v['--h-text-2'], bg) >= 3.8, `${a.id}: secondary text contrast`);
    assert.ok(contrast(v['--h-muted'], bg) >= 3.4, `${a.id}: muted text contrast`);
    assert.ok(contrast(v['--home-ink'], v['--h-surface']) >= 10, `${a.id}: card text contrast`);
    assert.ok(contrast(v['--h-btn-fg'], v['--h-btn-bg']) >= 8, `${a.id}: primary button contrast`);
    assert.ok(contrast(a.overlay.text, a.overlay.bg) >= 10, `${a.id}: overlay text contrast`);
    assert.ok(contrast(a.overlay.muted, a.overlay.bg) >= 3, `${a.id}: overlay muted contrast`);
  }
});
