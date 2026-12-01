'use strict';
// atlas.js runs in the browser; these tests read its source.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.resolve(__dirname, '..', 'atlas.js'), 'utf8');

test('the membrane ids are written once', () => {
  assert.strictEqual((src.match(/'view-chat'/g) || []).length, 1, 'one id list');
  assert.ok(!src.includes('MEMBRANE_IDS_INIT'));
});

test('a node with a missing or unknown tier is skipped with a warning', () => {
  const start = src.indexOf('function knownTierNodes(');
  assert.ok(start >= 0, 'knownTierNodes is defined');
  const end = src.indexOf('\n  }\n', start) + 4;
  const warnings = [];
  const ctx = { console: { warn: m => warnings.push(m) } };
  vm.runInNewContext(src.slice(start, end) + '\nthis.knownTierNodes = knownTierNodes;', ctx);
  const tierById = new Map([[1, { id: 1 }]]);
  const kept = ctx.knownTierNodes([
    { id: 'a', tier: 1 },
    { id: 'b' },
    { id: 'c', tier: 42 }
  ], tierById);
  assert.deepStrictEqual(kept.map(n => n.id), ['a']);
  assert.deepStrictEqual(warnings, [
    'atlas: node b skipped (unknown tier undefined)',
    'atlas: node c skipped (unknown tier 42)'
  ]);
  // Everything after the filter draws from the filtered list.
  assert.match(src, /const nodes = knownTierNodes\(atlas\.nodes, tierById\);/);
  assert.doesNotMatch(src, /atlas\.nodes\.forEach/);
});
