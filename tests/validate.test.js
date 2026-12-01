'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = path.resolve(__dirname, '..');
const CLI = path.join(REPO, 'tools', 'validate.js');
const shipped = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'atlas.json'), 'utf8'));

function run(file) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [CLI, file], { encoding: 'utf8' }) };
  } catch (e) {
    return { code: e.status, out: e.stdout };
  }
}

function writeTmp(obj) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const f = path.join(dir, 'atlas.json');
  fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
  return f;
}

test('shipped data passes', () => {
  const r = run(path.join(REPO, 'data', 'atlas.json'));
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /^ok: 24 nodes, 43 edges, 9 tiers, 3 loops$/m);
  assert.doesNotMatch(r.out, /warning/);
});

test('every step of every shipped loop has an edge in the direction of travel', () => {
  const pairs = new Set(shipped.edges.map(e => `${e.source} -> ${e.target}`));
  const missing = [];
  shipped.loops.forEach(l => {
    for (let k = 0; k < l.path.length - 1; k++) {
      const step = `${l.path[k]} -> ${l.path[k + 1]}`;
      if (!pairs.has(step)) missing.push(`${l.id}: ${step}`);
    }
  });
  assert.deepStrictEqual(missing, []);
});

test('a loop step with no edge is an error', () => {
  const bad = JSON.parse(JSON.stringify(shipped));
  bad.loops[0].path.splice(1, 0, 'view-shell');  // area-studio -> view-shell has no edge
  const r = run(writeTmp(bad));
  assert.strictEqual(r.code, 1, r.out);
  assert.match(r.out, /^error: loop "work-loop": no edge area-studio -> view-shell, so that step will not light up$/m);
});

test('a node with no tier is an error', () => {
  const bad = JSON.parse(JSON.stringify(shipped));
  delete bad.nodes.find(n => n.id === 'area-garden').tier;
  const r = run(writeTmp(bad));
  assert.strictEqual(r.code, 1, r.out);
  assert.match(r.out, /^error: node "area-garden" has no tier$/m);
});

test('edges carry no "loop" field; a loop is its path', () => {
  assert.deepStrictEqual(shipped.edges.filter(e => 'loop' in e), []);
  const src = fs.readFileSync(path.join(REPO, 'atlas.js'), 'utf8')
    + fs.readFileSync(CLI, 'utf8');
  assert.doesNotMatch(src, /\be\.loop\b/);
});

test('a broken copy names each problem and exits 1', () => {
  const bad = JSON.parse(JSON.stringify(shipped));
  bad.edges.push({ source: 'area-studio', target: 'no-such-node', type: 'reads' });
  bad.edges.push({ source: 'area-studio', target: 'notes-index', type: 'eats' });
  bad.nodes.find(n => n.id === 'area-garden').tier = 42;
  bad.nodes.find(n => n.id === 'area-teaching').icon = 'unicorn';
  bad.nodes.find(n => n.id === 'view-wiki').id = 'view-docs';  // hard-coded in atlas.js
  const r = run(writeTmp(bad));
  assert.strictEqual(r.code, 1, r.out);
  assert.match(r.out, /target "no-such-node" is not a node/);
  assert.match(r.out, /type "eats" is not one of/);
  assert.match(r.out, /node "area-garden": tier 42 is not in "tiers"/);
  assert.match(r.out, /icon "unicorn" is not in icons.js/);
  assert.match(r.out, /node "view-wiki" is missing; atlas.js places it by id/);
});

test('invalid JSON is a plain error, not a stack trace', () => {
  const r = run(writeTmp('{ "nodes": [ '));
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /^error: cannot read /);
});

test('the hard-coded ids are read from atlas.js', () => {
  const { hardCoded } = require(CLI);
  const h = hardCoded();
  for (const id of ['assistant-wren', 'view-chat', 'outside-services', 'assistant-builds', 'area-garden']) {
    assert.ok(h.ids.has(id), id);
  }
  assert.ok(!h.ids.has('legend-list'), 'DOM ids must not be read as node ids');
});
