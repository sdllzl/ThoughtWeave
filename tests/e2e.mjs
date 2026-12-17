// End-to-end verification for ThoughtWeave.
// Run with: npm run test:e2e   (requires `npm run build` to have been run first)
import { _electron as electron } from 'playwright-core';
import electronPath from 'electron';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';

const ROOT = process.cwd();
const ART = path.join(ROOT, 'tests', 'e2e', 'artifacts');
fs.mkdirSync(ART, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, { timeout = 6000, interval = 80, label = 'condition' } = {}) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${label}${lastErr ? ': ' + lastErr.message : ''}`);
}

async function launch(userData) {
  const app = await electron.launch({
    executablePath: electronPath,
    args: ['.'],
    cwd: ROOT,
    env: { ...process.env, TWW_USER_DATA: userData },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text());
  });
  return { app, page, errors };
}

const log = (...a) => console.log('  ✓', ...a);

// ===========================================================================
// Scenario A — full desktop journey
// ===========================================================================
async function scenarioMain() {
  console.log('\nScenario A · Home, editing, layout, exports, history, mini mode');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'tww-e2e-a-'));
  const outDir = path.join(ud, 'exports');
  fs.mkdirSync(outDir, { recursive: true });
  const { app, page, errors } = await launch(ud);

  const draftDir = path.join(ud, 'drafts');
  const draftPath = () => {
    const f = fs.readdirSync(draftDir).filter((x) => /^d_.*\.tww$/.test(x))[0];
    return f ? path.join(draftDir, f) : null;
  };
  const readFileJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const readDraft = () => readFileJson(draftPath());
  const mockSave = (fp) =>
    app.evaluate(({ dialog }, p) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, fp);
  const mockOpen = (fp) =>
    app.evaluate(({ dialog }, p) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    }, fp);
  const winInfo = () =>
    app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      return { bounds: w.getBounds(), onTop: w.isAlwaysOnTop(), max: w.isMaximized() };
    });
  const findInTree = (node, text) => {
    if (node.text === text) return node;
    for (const c of node.children || []) {
      const r = findInTree(c, text);
      if (r) return r;
    }
    return null;
  };
  const nodeEl = (text) => page.locator('.node').filter({ has: page.locator('.node-text', { hasText: text }) }).first();
  const clickNode = async (text) => {
    const el = nodeEl(text);
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox();
    await page.mouse.click(box.x + Math.min(26, box.width / 2), box.y + box.height / 2);
    await sleep(180);
  };

  await page.waitForSelector('.tpl-card');
  await page.waitForSelector('.home-winbar');
  // ---- home ---------------------------------------------------------------
  assert.equal(await page.locator('.tpl-card').count(), 16);
  await page.screenshot({ path: path.join(ART, '01-home.png') });
  log('Home renders 16 curated templates');

  await page.locator('.chip[data-cat="创意"]').click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.tpl-card').count(), 1);
  await page.locator('.chip[data-cat="全部"]').click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.tpl-card').count(), 16);
  log('Template category filters work');

  await page.locator('.side-link[data-action="open-shortcuts"]').click();
  await page.waitForSelector('.shortcuts-modal');
  assert.equal(await page.locator('.sc-row').count(), 31);
  await page.screenshot({ path: path.join(ART, '02-shortcuts.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.modal').count(), 0);
  log('Shortcut guide opens with all 31 shortcuts and closes on Esc');

  // ---- open template --------------------------------------------------------
  await page.locator('.tpl-card[data-id="project"]').click();
  await page.waitForSelector('#editor-root:not(.hidden) .node');
  await sleep(700);
  assert.equal(await page.locator('.node').count(), 20);
  assert.equal(await page.locator('.edge-path').count(), 19);
  await waitFor(() => draftPath() && fs.existsSync(draftPath()), { label: 'initial draft saved' });
  let d = readDraft();
  assert.equal(d.root.text, '项目启动');
  assert.ok(d.root.children.length === 5);
  await page.screenshot({ path: path.join(ART, '03-editor.png') });
  log('Template opens in editor with 20 nodes, 19 connectors and an auto-saved draft');

  // ---- title + keyboard create + undo / redo --------------------------------
  await page.locator('#doc-title').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('项目启动会 · 2027');
  await page.keyboard.press('Enter');
  await sleep(450);
  d = readDraft();
  assert.equal(d.title, '项目启动会 · 2027');

  await clickNode('项目启动');
  await page.keyboard.press('Tab');
  await page.waitForSelector('.node-input');
  await page.keyboard.type('自动化验收节点');
  await page.keyboard.press('Enter');
  await waitFor(() => readDraft().root.children.length === 6, { label: 'child auto-saved' });
  d = readDraft();
  assert.equal(d.root.children.at(-1).text, '自动化验收节点');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await waitFor(() => readDraft().root.children.length === 5, { label: 'undo to 5 children' });
  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+y');
  await waitFor(() => readDraft().root.children.length === 6, { label: 'redo to 6 children' });
  assert.equal(readDraft().root.children.at(-1).text, '自动化验收节点');
  log('Title editing, Tab-to-add, typing, undo ×2 and redo ×2 persist correctly');

  // ---- free drag, save-as, autosave to file ---------------------------------
  const savedFile = path.join(outDir, 'project-plan.tww');
  await mockSave(savedFile);
  await page.keyboard.press('Control+s');
  await waitFor(() => fs.existsSync(savedFile), { label: 'Save As writes file' });
  await sleep(450);
  assert.equal(fs.existsSync(draftPath()), false, 'draft should be removed after Save As');
  const readSaved = () => readFileJson(savedFile);
  assert.equal(readSaved().title, '项目启动会 · 2027');

  const nBox = await nodeEl('核心目标').boundingBox();
  await page.mouse.move(nBox.x + nBox.width / 2, nBox.y + nBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(nBox.x + nBox.width / 2 + 96, nBox.y + nBox.height / 2 + 54, { steps: 9 });
  await page.mouse.up();
  await waitFor(() => {
    const n = findInTree(readSaved().root, '核心目标');
    return n.offset && Math.abs(n.offset.x) > 50;
  }, { label: 'drag offset persisted' });
  assert.ok(Math.abs(findInTree(readSaved().root, '核心目标').offset.y) > 20);
  await page.keyboard.press('Control+z');
  await waitFor(() => !findInTree(readSaved().root, '核心目标').offset, { label: 'drag undo persisted' });
  log('Ctrl+S saves to .tww, draft is cleaned up, and free drag + undo persist through autosave');

  // ---- Shift-drag reparent ---------------------------------------------------
  const srcBox = await nodeEl('成功标准').boundingBox();
  const dstBox = await nodeEl('团队分工').boundingBox();
  await page.mouse.move(srcBox.x + srcBox.width / 2, srcBox.y + srcBox.height / 2);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(srcBox.x + 12, srcBox.y + 10, { steps: 3 });
  await page.mouse.move(dstBox.x + dstBox.width / 2, dstBox.y + dstBox.height / 2, { steps: 10 });
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.node.drop-target').count(), 1);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await waitFor(() => readSaved().root.children.find((c) => c.text === '团队分工').children.some((c) => c.text === '成功标准'), { label: 'reparent persisted' });
  log('Shift + drag reparents a topic under another topic');
  await page.keyboard.press('Control+z');
  await sleep(350);

  // ---- inspector styles + markers + collapse + relation ---------------------
  await clickNode('项目启动');
  await page.locator('.shape-opt[data-value="pill"]').click();
  await sleep(250);
  await page.locator('.swatch[data-action="set-fill"]').nth(2).click();
  await sleep(250);
  await page.locator('[data-action="toggle-italic"]').click();
  await sleep(450);
  const styled = readSaved().root.style || {};
  assert.equal(styled.shape, 'pill');
  assert.ok(/^#[0-9a-f]{6}$/i.test(styled.fill));
  assert.equal(styled.italic, true);
  await page.locator('[data-action="reset-style"]').click();
  await sleep(400);
  assert.equal(readSaved().root.style, undefined);
  log('Inspector shape / fill / italic / reset update the document and file');

  await clickNode('团队分工');
  await page.locator('#dock [data-action="open-markers"]').click();
  await page.waitForSelector('.marker-pop');
  await sleep(200);
  await page.screenshot({ path: path.join(ART, '04-markers.png') });
  await page.locator('.marker-pop [data-id="star"]').click();
  await sleep(180);
  await page.locator('.marker-pop [data-id="priority-1"]').click();
  await sleep(180);
  await page.keyboard.press('Escape');
  await sleep(350);
  const marked = findInTree(readSaved().root, '团队分工');
  assert.deepEqual(marked.markers, ['priority-1', 'star']);
  log('Marker popover adds multiple markers');

  await clickNode('项目启动');
  await page.locator('.node').filter({ has: page.locator('.node-text', { hasText: '项目启动' }) }).first().hover();
  await page.locator('.node.depth-0 .collapse-btn').click();
  await sleep(400);
  assert.equal(await page.locator('.node').count(), 1);
  await page.locator('.node.depth-0 .collapse-btn').click();
  await sleep(400);
  assert.ok((await page.locator('.node').count()) >= 20);
  log('Collapse / expand hides and restores descendants');

  await clickNode('团队分工');
  await page.locator('#dock [data-action="add-relation"]').click();
  await page.waitForSelector('#mode-banner:not(.hidden)');
  await clickNode('目标与范围');
  await page.waitForSelector('#rel-label-input');
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rel-label-input');
  await page.keyboard.type('协作交付');
  await waitFor(() => readSaved().relationships.length === 1 && readSaved().relationships[0].label === '协作交付', { label: 'relation label saved' });
  assert.equal(await page.locator('.rel-label').innerText(), '协作交付');
  await page.locator('.swatch[data-action="set-rel-color"]').nth(1).click();
  await sleep(250);
  await page.locator('[data-action="flip-rel"][data-value="-1"]').click();
  await waitFor(() => readSaved().relationships[0].curve === -1 && !!readSaved().relationships[0].color, { label: 'relation color/curve saved' });
  await page.screenshot({ path: path.join(ART, '05-relation.png') });
  log('Relationship creation, inline label editing, color and curve direction work');
  await page.keyboard.press('Escape');
  await sleep(200);

  // ---- search ----------------------------------------------------------------
  await page.keyboard.press('Control+f');
  await page.waitForSelector('#search-bar:not(.hidden)');
  await page.keyboard.type('里程碑');
  await sleep(350);
  assert.match(await page.locator('#search-count').innerText(), /^1 \/ \d+$/);
  assert.ok((await page.locator('.node.search-current').innerText()).includes('里程碑'));
  await page.keyboard.press('Escape');
  await sleep(250);
  assert.equal(await page.locator('#search-bar.hidden').count(), 1);
  log('Ctrl+F search highlights matches and Esc closes the search bar');

  // ---- inspector panel toggle ------------------------------------------------
  const insp = page.locator('#inspector');
  assert.equal(await insp.isVisible(), true);
  const canvasOpenW = await page.locator('#canvas-wrap').evaluate((el) => el.clientWidth);
  await page.locator('.insp-close').click();
  await sleep(450);
  assert.equal(await insp.isVisible(), false);
  assert.equal(await page.locator('#editor-root.insp-closed').count(), 1);
  assert.equal(await page.locator('#btn-inspector').evaluate((b) => b.classList.contains('active')), false);
  const canvasClosedW = await page.locator('#canvas-wrap').evaluate((el) => el.clientWidth);
  assert.ok(canvasClosedW > canvasOpenW + 150, `canvas should widen when the panel collapses (${canvasOpenW} -> ${canvasClosedW})`);
  await waitFor(() => readFileJson(path.join(ud, 'settings.json')).inspector === false, { label: 'collapsed panel preference saved' });
  await page.screenshot({ path: path.join(ART, '05b-inspector-closed.png') });
  await page.locator('#btn-inspector').click();
  await sleep(450);
  assert.equal(await insp.isVisible(), true);
  assert.equal(await page.locator('#editor-root.insp-closed').count(), 0);
  await waitFor(() => readFileJson(path.join(ud, 'settings.json')).inspector === true, { label: 'expanded panel preference saved' });
  log('Inspector collapses via its close button and the topbar toggle, widens the canvas and remembers the preference');

  // ---- layout & theme pickers -----------------------------------------------
  await page.locator('#btn-theme').click();
  await page.waitForSelector('.theme-picker');
  await sleep(250);
  assert.equal(await page.locator('.theme-opt').count(), 18);
  assert.equal(await page.locator('.theme-opt[data-id="klein"]').count(), 1);
  assert.equal(await page.locator('.theme-opt[data-id="graphite"]').count(), 1);
  await page.screenshot({ path: path.join(ART, '06-theme-picker.png') });
  await page.locator('.theme-opt[data-id="acid"]').scrollIntoViewIfNeeded();
  await sleep(120);
  await page.locator('.theme-opt[data-id="acid"]').click();
  await waitFor(() => readSaved().theme === 'acid', { label: 'modern theme applied and saved' });
  await sleep(400);
  await page.screenshot({ path: path.join(ART, '06b-theme-acid.png') });
  await page.locator('#btn-theme').click();
  await page.waitForSelector('.theme-picker');
  await sleep(200);
  await page.locator('.theme-opt[data-id="ink"]').click();
  await waitFor(() => readSaved().theme === 'ink', { label: 'theme change saved' });
  await page.locator('#btn-layout').click();
  await page.waitForSelector('.layout-picker');
  await sleep(250);
  assert.equal(await page.locator('.layout-opt').count(), 10);
  await page.screenshot({ path: path.join(ART, '07-layout-picker.png') });
  await page.locator('.layout-opt[data-id="tree"]').click();
  await waitFor(() => readSaved().layout === 'tree', { label: 'layout change saved' });
  assert.equal(await page.locator('#layout-label').innerText(), '树形图');
  assert.equal(await page.locator('#theme-label').innerText(), '宣纸墨韵');
  await sleep(300);
  await page.screenshot({ path: path.join(ART, '08-tree-ink.png') });
  log('18 themes (including modern light and dark palettes) and 10 layouts are offered by the pickers and applied to the file');

  // ---- versions & history ----------------------------------------------------
  await page.locator('[data-action="insp-tab"][data-tab="canvas"]').click();
  await sleep(200);
  await page.locator('[data-action="save-version"]').click();
  await sleep(500);
  await clickNode('项目启动');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.node-input');
  await page.keyboard.type('稍后应当消失的临时主题');
  await page.keyboard.press('Enter');
  await sleep(550);
  const beforeRestore = readSaved();
  assert.ok(findInTree(beforeRestore.root, '稍后应当消失的临时主题'));

  await page.locator('[data-action="insp-tab"][data-tab="canvas"]').click();
  await sleep(200);
  await page.locator('[data-action="open-history"]').first().click();
  await page.waitForSelector('.history-modal .hist-item');
  const histCount = await page.locator('.hist-item').count();
  assert.ok(histCount >= 3, `expected >=3 versions, got ${histCount}`);
  await sleep(350);
  await page.screenshot({ path: path.join(ART, '09-history.png') });
  await page.locator('.hist-item').first().locator('.hist-restore').click();
  await page.waitForSelector('.confirm-modal');
  await sleep(380);
  await page.screenshot({ path: path.join(ART, '10-confirm.png') });
  await page.locator('[data-action="confirm-ok"]').click();
  await waitFor(() => fs.existsSync(path.join(ud, 'backups', readSaved().id)) && fs.readdirSync(path.join(ud, 'backups', readSaved().id)).length >= 3, { label: 'restore applied' });
  await waitFor(() => !findInTree(readSaved().root, '稍后应当消失的临时主题'), { label: 'restored file without temporary topic' });
  assert.ok(findInTree(readSaved().root, '自动化验收节点'));
  const backupDir = path.join(ud, 'backups', readSaved().id);
  const backups = fs.readdirSync(backupDir);
  assert.ok(backups.length >= 3 && backups.length <= 15);
  log(`Version history lists ${histCount} snapshots; restore creates a safety backup and rolls back the file`);

  // ---- exports ---------------------------------------------------------------
  const exportSpecs = [
    ['png', 'e2e-export.png'],
    ['svg', 'e2e-export.svg'],
    ['xmind', 'e2e-export.xmind'],
    ['mm', 'e2e-export.mm'],
    ['opml', 'e2e-export.opml'],
    ['md', 'e2e-export.md'],
  ];
  for (const [fmt, name] of exportSpecs) {
    const fp = path.join(outDir, name);
    await mockSave(fp);
    await page.locator('#btn-export').click();
    await page.waitForSelector('.export-modal');
    if (fmt === 'png') await page.screenshot({ path: path.join(ART, '11-export-modal.png') });
    await page.locator(`.export-card[data-format="${fmt}"]`).click();
    await waitFor(() => fs.existsSync(fp) && fs.statSync(fp).size > 100, { timeout: 9000, label: `export ${fmt}` });
    await sleep(250);
  }
  const png = fs.readFileSync(path.join(outDir, 'e2e-export.png'));
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.ok(png.length > 30000);
  const svg = fs.readFileSync(path.join(outDir, 'e2e-export.svg'), 'utf8');
  assert.ok(svg.includes('<svg') && svg.includes('自动化验收节点'));
  const entries = unzipSync(fs.readFileSync(path.join(outDir, 'e2e-export.xmind')));
  assert.ok(entries['content.json'] && entries['metadata.json'] && entries['manifest.json']);
  const xmContent = JSON.parse(strFromU8(entries['content.json']));
  assert.equal(xmContent[0].class, 'sheet');
  assert.equal(xmContent[0].relationships.length, 1);
  assert.equal(xmContent[0].relationships[0].title, '协作交付');
  const mm = fs.readFileSync(path.join(outDir, 'e2e-export.mm'), 'utf8');
  assert.ok(mm.includes('<map version="1.0.1">') && mm.includes('自动化验收节点'));
  const opml = fs.readFileSync(path.join(outDir, 'e2e-export.opml'), 'utf8');
  assert.ok(opml.includes('<opml version="2.0">') && opml.includes('自动化验收节点'));
  const md = fs.readFileSync(path.join(outDir, 'e2e-export.md'), 'utf8');
  assert.ok(md.startsWith('# 项目启动') && md.includes('## 自动化验收节点'));
  log('Exports produce valid PNG, SVG, XMind (with relationship), FreeMind, OPML and Markdown files');

  // ---- mini / always-on-top --------------------------------------------------
  const before = await winInfo();
  await page.locator('#btn-mini').click();
  await waitFor(async () => {
    const w = await winInfo();
    return w.onTop && w.bounds.width <= 540 && w.bounds.height <= 450;
  }, { label: 'mini window' });
  await sleep(900);
  assert.equal(await page.locator('#editor-root.mini-mode').count(), 1);
  await page.screenshot({ path: path.join(ART, '12-mini.png') });
  await page.locator('.node.depth-0').click({ position: { x: 30, y: 12 } });
  await page.keyboard.press('Tab');
  await page.waitForSelector('.node-input');
  await page.keyboard.type('小窗随记');
  await page.keyboard.press('Enter');
  await waitFor(() => !!findInTree(readSaved().root, '小窗随记'), { label: 'edit inside mini window' });
  await sleep(550);
  await page.screenshot({ path: path.join(ART, '13-mini-editing.png') });
  await page.locator('#mini-bar [data-action="exit-mini"]').click();
  await waitFor(async () => {
    const w = await winInfo();
    return !w.onTop && w.bounds.width === before.bounds.width && w.bounds.height === before.bounds.height;
  }, { timeout: 8000, label: 'restore normal window' });
  await sleep(700);
  assert.equal(await page.locator('#editor-root.mini-mode').count(), 0);
  await page.locator('#btn-pin').click();
  await waitFor(async () => (await winInfo()).onTop === true, { label: 'pin window' });
  await waitFor(() => readFileJson(path.join(ud, 'settings.json')).alwaysOnTop === true, { label: 'pin setting persisted' });
  await page.locator('#btn-pin').click();
  await waitFor(async () => (await winInfo()).onTop === false, { label: 'unpin window' });
  log('Mini always-on-top window edits live, restores exact bounds, and pin toggle persists');

  // ---- go home, recents, import, remove --------------------------------------
  await page.locator('[data-action="go-home"]').click();
  await page.waitForSelector('.home .recent-card', { timeout: 8000 }).catch(() => {});
  await page.locator('.side-item[data-tab="recent"]').click();
  await page.waitForSelector('.recent-card');
  const recentTitles = await page.locator('.recent-card h3').allInnerTexts();
  assert.ok(recentTitles.includes('项目启动会 · 2027'));
  assert.ok((await page.locator('.recent-card svg').count()) >= 1);
  await page.screenshot({ path: path.join(ART, '14-home-recent.png') });
  log('Home “最近编辑” shows live previews and metadata of saved maps');

  const opmlPath = path.join(outDir, 'import-sample.opml');
  fs.writeFileSync(
    opmlPath,
    `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>导入验证大纲</title></head><body><outline text="导入验证大纲"><outline text="分支一"><outline text="要点 A"/><outline text="要点 B"/></outline><outline text="分支二" _note="来自 OPML 的备注"/></outline></body></opml>\n`,
    'utf8'
  );
  await mockOpen(opmlPath);
  await page.locator('.side-import').click();
  await page.waitForSelector('#editor-root:not(.hidden) .node');
  await waitFor(async () => (await page.locator('#doc-title').inputValue()) === '导入验证大纲', { label: 'OPML imported' });
  assert.equal(await page.locator('.node').count(), 5);
  await sleep(450);
  const importedDraft = readDraft();
  assert.equal(importedDraft.root.children.length, 2);
  assert.equal(importedDraft.root.children[1].note, '来自 OPML 的备注');
  log('Importing an OPML file from the home screen creates a saved draft with notes');

  await page.locator('[data-action="go-home"]').click();
  await page.waitForSelector('.home .recent-card', { timeout: 8000 });
  await page.locator('.side-item[data-tab="recent"]').click();
  await page.waitForSelector('.recent-card');
  const countBefore = await page.locator('.recent-card').count();
  assert.ok(countBefore >= 2);
  await page.locator('.recent-card').first().hover();
  await page.locator('.recent-card .recent-remove').first().click();
  await waitFor(async () => (await page.locator('.recent-card').count()) === countBefore - 1, { label: 'recent removed' });
  assert.ok(fs.existsSync(savedFile));
  log('Removing a recent entry only hides it from the list and keeps the file');

  assert.deepEqual(errors, [], 'No renderer errors expected: ' + errors.join('\n'));
  const closed = app.waitForEvent('close');
  await page.locator('.home-winbar [data-action="win-close"]').click();
  await closed;
  log('Window closes cleanly through the custom titlebar control');
}

// ===========================================================================
// Scenario B — crash recovery & backup fallback
// ===========================================================================
async function scenarioRecovery() {
  console.log('\nScenario B · Crash recovery journal and corrupt-file fallback');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'tww-e2e-b-'));
  fs.mkdirSync(path.join(ud, 'drafts'), { recursive: true });
  fs.mkdirSync(path.join(ud, 'recovery'), { recursive: true });
  const mkDoc = (id, text, rev, updatedAt) => ({
    format: 'thoughtweave', version: 1, id, title: text, titleAuto: false, createdAt: updatedAt - 1000, updatedAt, rev,
    theme: 'ink', layout: 'mindmap', line: 'auto', density: 1,
    root: { id: 'r_' + id, text, children: [{ id: 'c_' + id, text: '已保存的子主题', children: [] }] }, relationships: [],
  });
  const now = Date.now();
  // Candidate 1: dirty draft journal newer than the draft file
  const d1old = mkDoc('d_rec1', '已保存的旧草稿', 4, now - 60000);
  const d1new = mkDoc('d_rec1', '崩溃前未保存的修改', 7, now);
  d1new.root.children.push({ id: 'c2_rec1', text: '崩溃前新增的主题', children: [] });
  fs.writeFileSync(path.join(ud, 'drafts', 'd_rec1.tww'), JSON.stringify(d1old));
  fs.writeFileSync(path.join(ud, 'recovery', 'd_rec1.json'), JSON.stringify({ docId: 'd_rec1', rev: 7, dirty: true, draft: true, filePath: null, ts: now, doc: d1new }));
  // Candidate 2: dirty journal for a real file
  const filePath = path.join(ud, 'my-map.tww');
  const d2old = mkDoc('d_rec2', '磁盘上的版本', 2, now - 30000);
  const d2new = mkDoc('d_rec2', '文件未落盘的修改', 3, now);
  fs.writeFileSync(filePath, JSON.stringify(d2old));
  fs.writeFileSync(path.join(ud, 'recovery', 'd_rec2.json'), JSON.stringify({ docId: 'd_rec2', rev: 3, dirty: true, draft: false, filePath, ts: now, doc: d2new }));

  const { app, page, errors } = await launch(ud);
  await page.waitForSelector('.recovery-modal');
  assert.equal(await page.locator('.recovery-item').count(), 2);
  await page.screenshot({ path: path.join(ART, '15-recovery.png') });
  log('Startup detects two interrupted documents and shows the recovery dialog');

  // Discard the draft candidate (draft file must stay untouched)
  await page.locator('.recovery-item', { hasText: '崩溃前未保存的修改' }).locator('[data-action="recovery-discard"]').click();
  await waitFor(async () => (await page.locator('.recovery-item').count()) === 1, { label: 'candidate discarded' });
  assert.equal(fs.existsSync(path.join(ud, 'recovery', 'd_rec1.json')), false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(ud, 'drafts', 'd_rec1.tww'), 'utf8')).root.text, '已保存的旧草稿');
  log('Ignoring a candidate deletes only its journal, leaving the saved draft intact');

  // Restore the file candidate
  await page.locator('.recovery-item [data-action="recovery-restore"]').click();
  await waitFor(() => JSON.parse(fs.readFileSync(filePath, 'utf8')).root.text === '文件未落盘的修改', { label: 'recovered file written' });
  await page.waitForSelector('#editor-root:not(.hidden) .node');
  assert.equal(await page.locator('.recovery-modal').count(), 0);
  const j = JSON.parse(fs.readFileSync(path.join(ud, 'recovery', 'd_rec2.json'), 'utf8'));
  assert.equal(j.dirty, false);
  log('Restoring writes recovered content back to the file and marks the journal clean');
  assert.deepEqual(errors, [], errors.join('\n'));
  app.removeAllListeners('close');
  await app.close();

  // ---- backup (.bak) fallback on a corrupt primary ---------------------------
  const bad = path.join(ud, 'corrupt.tww');
  fs.writeFileSync(bad, '{ this is not valid json', 'utf8');
  const good = mkDoc('d_bak', '主文件损坏前的备份', 5, now);
  fs.writeFileSync(bad + '.bak', JSON.stringify(good), 'utf8');
  const second = await launch(ud);
  const page2 = second.page;
  await page2.waitForSelector('.home');
  await second.app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, bad);
  await page2.keyboard.press('Control+o');
  await page2.waitForSelector('#editor-root:not(.hidden) .node');
  await waitFor(async () => (await page2.locator('#doc-title').inputValue()) === '主文件损坏前的备份', { label: 'backup opened' });
  const toasts = await page2.locator('.toast-msg').allInnerTexts();
  assert.ok(toasts.some((t) => t.includes('备份中恢复')));
  await page2.screenshot({ path: path.join(ART, '16-restored-from-bak.png') });
  log('A corrupt primary .tww transparently falls back to its .bak with a notice');
  assert.deepEqual(second.errors, [], second.errors.join('\n'));
  second.app.removeAllListeners('close');
  await second.app.close();
}

// ===========================================================================
// Scenario C — close handshake flushes uncommitted inline edits
// ===========================================================================
async function scenarioCloseHandshake() {
  console.log('\nScenario C · Closing the window while a node is still being edited');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'tww-e2e-c-'));
  const { app, page, errors } = await launch(ud);
  await page.waitForSelector('.tpl-card');
  await page.locator('.side-actions .btn-new').click();
  await page.waitForSelector('#editor-root:not(.hidden) .node');
  await sleep(650);
  await page.keyboard.press('F2');
  await page.waitForSelector('.node-input');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('关闭前的即兴修改');
  await sleep(60); // do not press Enter: the textarea is still being edited
  const closed = app.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
  const draftDir = path.join(ud, 'drafts');
  const docs = fs.readdirSync(draftDir).filter((x) => /^d_.*\.tww$/.test(x)).map((f) => JSON.parse(fs.readFileSync(path.join(draftDir, f), 'utf8')));
  assert.ok(docs.some((d) => d.root.text === '关闭前的即兴修改'), 'uncommitted inline edit should be flushed before closing');
  assert.deepEqual(errors, [], errors.join('\n'));
  log('Window close handshake commits the inline edit and flushes it to the draft before exiting');
}

// ===========================================================================
// Scenario D — home appearance themes (independent from mind-map themes)
// ===========================================================================
async function scenarioAppearance() {
  console.log('\nScenario D · Home appearance themes and independence from mind-map themes');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'tww-e2e-d-'));
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const { app, page, errors } = await launch(ud);
  await page.waitForSelector('.tpl-card');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.appearance), 'paper');
  assert.equal(await page.locator('[data-action="open-appearance"]').count(), 1);

  await page.locator('[data-action="open-appearance"]').click();
  await page.waitForSelector('.appearance-pop');
  await sleep(320);
  assert.equal(await page.locator('.ap-opt').count(), 6);
  await page.screenshot({ path: path.join(ART, '17-appearance-picker.png') });

  // live switch, popover stays open for quick comparison, preference persisted
  await page.locator('.ap-opt[data-id="frost"]').click();
  await waitFor(async () => (await page.evaluate(() => document.documentElement.dataset.appearance)) === 'frost', { label: 'frost applied' });
  assert.equal(await page.locator('.appearance-pop').count(), 1);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.home')).getPropertyValue('--home-bg').trim().toLowerCase()), '#edf1f7');
  await waitFor(() => readJson(path.join(ud, 'settings.json')).appearance === 'frost', { label: 'frost persisted' });
  await sleep(350);
  await page.screenshot({ path: path.join(ART, '18-home-frost.png') });

  await page.locator('.ap-opt[data-id="midnight"]').click();
  await waitFor(async () => (await page.evaluate(() => document.documentElement.dataset.appearance)) === 'midnight', { label: 'midnight applied' });
  await waitFor(() => readJson(path.join(ud, 'settings.json')).appearance === 'midnight', { label: 'midnight persisted' });
  await sleep(400);
  await page.screenshot({ path: path.join(ART, '19-home-midnight-popover.png') });
  await page.keyboard.press('Escape');
  await sleep(280);
  assert.equal(await page.locator('.appearance-pop').count(), 0);

  // overlays (shortcuts) opened on the home screen follow the home appearance
  await page.locator('.side-link[data-action="open-shortcuts"]').click();
  await page.waitForSelector('.shortcuts-modal');
  await sleep(450);
  assert.equal(await page.locator('#modal-root.mode-dark').count(), 1);
  await page.screenshot({ path: path.join(ART, '20-shortcuts-on-midnight.png') });
  await page.keyboard.press('Escape');
  await sleep(280);

  // opening a document keeps the editor on its own mind-map theme (project → fjord, light)
  await page.locator('.tpl-card[data-id="project"]').click();
  await page.waitForSelector('#editor-root:not(.hidden) .node');
  await sleep(900);
  const editor = await page.evaluate(() => ({
    modeDark: document.getElementById('editor-root').classList.contains('mode-dark'),
    edBg: getComputedStyle(document.getElementById('editor-root')).getPropertyValue('--ed-bg').trim().toLowerCase(),
    themeLabel: document.getElementById('theme-label').textContent,
    appearance: document.documentElement.dataset.appearance,
  }));
  assert.equal(editor.appearance, 'midnight', 'home appearance setting stays untouched in the editor');
  assert.equal(editor.modeDark, false, 'editor chrome must follow the document theme (fjord), not the home appearance');
  assert.equal(editor.edBg, '#edf2f8');
  assert.equal(editor.themeLabel, '北欧峡湾');
  await page.screenshot({ path: path.join(ART, '21-editor-keeps-doc-theme.png') });

  // returning home restores the midnight appearance
  await page.locator('[data-action="go-home"]').click();
  await page.waitForSelector('.home');
  await sleep(1000);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.appearance), 'midnight');
  assert.deepEqual(errors, [], errors.join('\n'));
  app.removeAllListeners('close');
  await app.close();

  // relaunch: the appearance persists
  const second = await launch(ud);
  await second.page.waitForSelector('.tpl-card');
  await sleep(600);
  assert.equal(await second.page.evaluate(() => document.documentElement.dataset.appearance), 'midnight');
  await second.page.screenshot({ path: path.join(ART, '22-home-midnight-relaunch.png') });
  assert.deepEqual(second.errors, [], second.errors.join('\n'));
  log('Six home appearances switch live, restyle home overlays, persist across restarts, and never override the editor document theme');
  second.app.removeAllListeners('close');
  await second.app.close();
}

async function main() {
  await scenarioMain();
  await scenarioRecovery();
  await scenarioCloseHandshake();
  await scenarioAppearance();
  console.log('\nALL E2E CHECKS PASSED');
}

main().catch((e) => {
  console.error('\nE2E FAILED:', e && e.stack ? e.stack : e);
  process.exit(1);
});
