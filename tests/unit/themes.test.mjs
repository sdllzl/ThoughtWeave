import test from 'node:test';
import assert from 'node:assert/strict';

const { THEMES, THEME_MAP, getTheme, DEFAULT_THEME } = await import('../../src/renderer/src/themes.js');
const { luminance } = await import('../../src/renderer/src/util.js');

const HEX = /^#[0-9a-fA-F]{6}$/;
const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

test('theme catalog has unique ids and complete, well-formed fields', () => {
  assert.equal(THEMES.length, 18);
  const ids = new Set();
  for (const t of THEMES) {
    assert.ok(!ids.has(t.id), `duplicate theme id ${t.id}`);
    ids.add(t.id);
    for (const k of ['id', 'name', 'en', 'mood']) assert.ok(typeof t[k] === 'string' && t[k].length > 0, `${t.id}: ${k}`);
    assert.ok(['light', 'dark'].includes(t.mode), `${t.id}: mode`);
    assert.ok(['serif', 'sans'].includes(t.rootFont), `${t.id}: rootFont`);
    assert.ok(['tint', 'solid'].includes(t.branch), `${t.id}: branch`);
    assert.ok(['pill', 'rounded', 'underline'].includes(t.shape), `${t.id}: shape`);
    assert.ok(['paper', 'grid', 'dots', 'glow', 'none'].includes(t.decoration), `${t.id}: decoration`);
    for (const k of ['bg', 'surface', 'text', 'muted', 'border', 'rootFill', 'rootText', 'accent']) {
      assert.match(t[k], HEX, `${t.id}.${k}`);
    }
    assert.equal(t.palette.length, 6, `${t.id}: palette size`);
    t.palette.forEach((c, i) => assert.match(c, HEX, `${t.id}.palette[${i}]`));
  }
  assert.equal(THEME_MAP.ink, THEMES[0]);
  assert.equal(getTheme('does-not-exist').id, DEFAULT_THEME);
});

test('every theme keeps text and root labels readable', () => {
  for (const t of THEMES) {
    const rootContrast = contrast(t.rootText, t.rootFill);
    assert.ok(rootContrast >= 4.5, `${t.id}: root label contrast ${rootContrast.toFixed(2)}`);
    const bodyContrast = contrast(t.text, t.bg);
    assert.ok(bodyContrast >= 10, `${t.id}: body text contrast ${bodyContrast.toFixed(2)}`);
    const mutedContrast = contrast(t.muted, t.bg);
    assert.ok(mutedContrast >= 3, `${t.id}: muted text contrast ${mutedContrast.toFixed(2)}`);
  }
});

test('modern themes are available in both light and dark modes', () => {
  for (const id of ['klein', 'pop', 'chrome', 'cream', 'acid', 'graphite']) assert.ok(THEME_MAP[id], id);
  for (const id of ['klein', 'pop', 'chrome', 'cream']) assert.equal(THEME_MAP[id].mode, 'light');
  for (const id of ['acid', 'graphite']) assert.equal(THEME_MAP[id].mode, 'dark');
});
