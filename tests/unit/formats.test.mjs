import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { unzipSync, strFromU8, strToU8, zipSync } from 'fflate';

globalThis.DOMParser = DOMParser;

const { TEMPLATES } = await import('../../src/renderer/src/templates.js');
const formats = await import('../../src/renderer/src/formats.js');
const docMod = await import('../../src/renderer/src/doc.js');

function flatten(node, depth = 0, out = []) {
  out.push({ depth, text: node.text });
  for (const c of node.children || []) flatten(c, depth + 1, out);
  return out;
}

test('every template builds a valid normalized document', () => {
  for (const t of TEMPLATES) {
    const doc = t.build();
    const norm = docMod.normalizeDoc(doc);
    assert.equal(norm.root.text.length > 0, true, t.id);
    assert.equal(docMod.countNodes(norm.root) > 0, true, t.id);
    assert.ok(['mindmap', 'logic-right', 'logic-left', 'org-down', 'org-up', 'tree', 'timeline', 'fishbone', 'brace', 'radial'].includes(norm.layout));
  }
});

test('XMind export produces a valid archive and round-trips content, notes and markers', () => {
  for (const t of TEMPLATES) {
    if (t.id === 'blank') continue;
    const doc = docMod.normalizeDoc(t.build());
    const bytes = formats.exportXMind(doc);
    const entries = unzipSync(bytes);
    assert.ok(entries['content.json'], `${t.id}: content.json`);
    assert.ok(entries['metadata.json'], `${t.id}: metadata.json`);
    assert.ok(entries['manifest.json'], `${t.id}: manifest.json`);
    const content = JSON.parse(strFromU8(entries['content.json']));
    assert.equal(Array.isArray(content), true);
    assert.equal(content[0].class, 'sheet');
    assert.equal(content[0].rootTopic.children.attached.length, doc.root.children.length);

    const imported = formats.importXMind(bytes).doc;
    const a = flatten(doc.root).map((x) => x.text);
    const b = flatten(imported.root).map((x) => x.text);
    assert.deepEqual(b, a, `${t.id}: structure and text preserved`);
    // notes preserved
    const notesOf = (root) => {
      const out = [];
      docMod.walk(root, (n) => { if (n.note) out.push(n.note); });
      return out;
    };
    assert.deepEqual(notesOf(imported.root), notesOf(doc.root), `${t.id}: notes preserved`);
    // markers mapped to known XMind IDs and back
    const markersOf = (root) => {
      const out = [];
      docMod.walk(root, (n) => { for (const m of n.markers || []) out.push(m); });
      return out.sort();
    };
    assert.deepEqual(markersOf(imported.root), markersOf(doc.root), `${t.id}: markers preserved`);
    // structural layout mapping
    if (['mindmap', 'logic-right', 'logic-left', 'org-down', 'org-up', 'tree', 'timeline', 'fishbone'].includes(doc.layout)) {
      assert.equal(imported.layout, doc.layout, `${t.id}: layout mapping`);
    }
    if (doc.layout === 'radial') assert.ok(['mindmap', 'radial'].includes(imported.layout));
  }
});

test('XMind export preserves relationships with labels and maps them back', () => {
  const doc = docMod.normalizeDoc(TEMPLATES.find((t) => t.id === 'project').build());
  const a = doc.root.children[0].id;
  const b = doc.root.children[2].id;
  doc.relationships.push({ id: 'rel_demo', from: a, to: b, label: '相互支撑', color: '#236B66', curve: 1 });
  const bytes = formats.exportXMind(doc);
  const entries = unzipSync(bytes);
  const content = JSON.parse(strFromU8(entries['content.json']));
  assert.equal(content[0].relationships[0].end1Id, a);
  assert.equal(content[0].relationships[0].title, '相互支撑');
  const meta = JSON.parse(strFromU8(entries['metadata.json']));
  assert.equal(meta.layoutEngineVersion, '5');
  const imported = formats.importXMind(bytes).doc;
  assert.equal(imported.relationships.length, 1);
  assert.equal(imported.relationships[0].from, a);
  assert.equal(imported.relationships[0].to, b);
  assert.equal(imported.relationships[0].label, '相互支撑');
});

test('legacy XMind 8 XML archive is imported', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" version="2.0">
    <sheet id="s1"><title>Legacy Sheet</title>
      <topic id="t0" structure-class="org.xmind.ui.logic.right">
        <title>Central</title>
        <children>
          <topics type="attached">
            <topic id="t1"><title>Branch A</title>
              <notes><plain>hello note</plain></notes>
              <marker-refs><marker-ref marker-id="priority-1"/><marker-ref marker-id="task-half"/></marker-refs>
              <children><topics type="attached"><topic id="t11"><title>Leaf A1</title></topic></topics></children>
            </topic>
            <topic id="t2" branch="folded"><title>Branch B</title></topic>
          </topics>
        </children>
      </topic>
    </sheet>
  </xmap-content>`;
  const bytes = zipSync({ 'content.xml': strToU8(xml) });
  const imported = formats.importXMind(bytes).doc;
  assert.equal(imported.layout, 'logic-right');
  assert.equal(imported.title, 'Legacy Sheet');
  assert.deepEqual(flatten(imported.root).map((x) => x.text), ['Central', 'Branch A', 'Leaf A1', 'Branch B']);
  assert.equal(imported.root.children[0].note, 'hello note');
  assert.deepEqual(imported.root.children[0].markers, ['priority-1', 'progress-50']);
  assert.equal(imported.root.children[1].collapsed, true);
});

test('FreeMind .mm export/import round-trip', () => {
  const doc = docMod.normalizeDoc(TEMPLATES.find((t) => t.id === 'meeting').build());
  doc.root.children[0].collapsed = true;
  const xml = formats.exportFreeMind(doc);
  assert.ok(xml.includes('<map version="1.0.1">'));
  const imported = formats.importFreeMind(xml);
  assert.deepEqual(flatten(imported.root).map((x) => x.text), flatten(doc.root).map((x) => x.text));
  const notesOf = (root) => { const out = []; docMod.walk(root, (n) => { if (n.note) out.push(n.note); }); return out; };
  assert.deepEqual(notesOf(imported.root), notesOf(doc.root));
  assert.equal(imported.root.children[0].collapsed, true);
});

test('OPML export/import round-trip with notes', () => {
  const doc = docMod.normalizeDoc(TEMPLATES.find((t) => t.id === 'knowledge').build());
  const xml = formats.exportOPML(doc);
  assert.ok(xml.includes('<opml version="2.0">'));
  const imported = formats.importOPML(xml);
  assert.deepEqual(flatten(imported.root).map((x) => x.text), flatten(doc.root).map((x) => x.text));
  const notesOf = (root) => { const out = []; docMod.walk(root, (n) => { if (n.note) out.push(n.note); }); return out; };
  assert.deepEqual(notesOf(imported.root), notesOf(doc.root));
});

test('Markdown export/import round-trip preserves hierarchy and notes', () => {
  const doc = docMod.normalizeDoc(TEMPLATES.find((t) => t.id === 'project').build());
  doc.root.children[0].note = '第一行备注\n第二行备注';
  const md = formats.exportMarkdown(doc);
  assert.ok(md.startsWith('# 项目启动'));
  assert.ok(md.includes('## 目标与范围'));
  assert.ok(md.includes('- 核心目标'));
  assert.ok(md.includes('> 第一行备注'));
  const imported = formats.importMarkdown(md, '项目启动');
  assert.deepEqual(flatten(imported.root).map((x) => x.text), flatten(doc.root).map((x) => x.text));
  assert.equal(imported.root.children[0].note, '第一行备注\n第二行备注');
});

test('Markdown importer handles bullet-only outlines, ordered lists, inline markup and raw text', () => {
  const bulletOnly = formats.importMarkdown('- **Root** idea\n  - child one\n    1. grandchild\n  - child two\n- sibling');
  assert.deepEqual(flatten(bulletOnly.root).map((x) => `${x.depth}:${x.text}`), [
    '0:Root idea', '1:child one', '2:grandchild', '1:child two', '1:sibling',
  ]);
  const raw = formats.importMarkdown('第一行\n第二行\n第三行', '导入');
  assert.equal(raw.root.text, '第一行');
  assert.equal(raw.root.children.length, 2);
  const mdWithFence = formats.importMarkdown('# T\n\n```\n- not a node\n```\n\n## A\n- [link](https://x.y) `code`\n> quoted note');
  assert.deepEqual(flatten(mdWithFence.root).map((x) => x.text), ['T', 'A', 'link code']);
  assert.equal(mdWithFence.root.children[0].children[0].note, 'quoted note');
});

test('parseImportFile dispatches by extension and creates fresh ids', () => {
  const doc = docMod.normalizeDoc(TEMPLATES.find((t) => t.id === 'weekly').build());
  const tww = formats.parseImportFile({ name: 'weekly.tww', ext: 'tww', base64: Buffer.from(JSON.stringify(doc), 'utf8').toString('base64') });
  assert.equal(tww.format, 'thoughtweave');
  assert.notEqual(tww.doc.id, doc.id);
  assert.deepEqual(flatten(tww.doc.root).map((x) => x.text), flatten(doc.root).map((x) => x.text));

  const xm = formats.exportXMind(doc);
  const xres = formats.parseImportFile({ name: 'weekly.xmind', ext: 'xmind', base64: Buffer.from(xm).toString('base64') });
  assert.equal(xres.format, 'xmind');
  assert.deepEqual(flatten(xres.doc.root).map((x) => x.text), flatten(doc.root).map((x) => x.text));

  assert.throws(() => formats.parseImportFile({ name: 'bad.json', ext: 'json', base64: Buffer.from('{oops').toString('base64') }), /无法解析|有效/);
});

test('normalizeDoc sanitizes malformed input and rejects non-documents', () => {
  assert.throws(() => docMod.normalizeDoc(null));
  assert.throws(() => docMod.normalizeDoc({ foo: 1 }));
  const norm = docMod.normalizeDoc({
    root: { text: '', children: [{ text: 'a', style: { fill: 'red', fontSize: 999, bold: 'yes' }, markers: ['bad-marker', 'star', 'star'] }] },
    theme: 'nope', layout: 'nope', relationships: [{ from: 'x', to: 'y' }],
  });
  assert.equal(norm.root.text, '中心主题');
  assert.equal(norm.theme, 'ink');
  assert.equal(norm.layout, 'mindmap');
  assert.equal(norm.root.children[0].style.fill, undefined);
  assert.equal(norm.root.children[0].style.fontSize, 44);
  assert.equal(norm.root.children[0].style.bold, undefined);
  assert.deepEqual(norm.root.children[0].markers, ['star']);
  assert.equal(norm.relationships.length, 0);
});

test('cloneSubtree regenerates ids and keeps content', () => {
  const node = { id: 'a', text: 'A', children: [{ id: 'b', text: 'B', children: [] }] };
  const copy = docMod.cloneSubtree(node);
  assert.notEqual(copy.id, 'a');
  assert.notEqual(copy.children[0].id, 'b');
  assert.equal(copy.text, 'A');
  assert.equal(copy.children[0].text, 'B');
});
