#!/usr/bin/env node
// Check an atlas.json before the page draws it. No packages.
//
//   node tools/validate.js [path/to/atlas.json]     (default: data/atlas.json)
//
// Prints one line per problem and exits 1 on any error, 0 otherwise.
// Warnings (things that draw, but not as you may expect) do not fail.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.resolve(__dirname, '..');
const EDGE_TYPES = [
  'reads', 'writes', 'surfaces', 'compresses-to', 'grounds-in',
  'feeds', 'refreshes', 'enables', 'self-improvement'
];

function loadIcons() {
  const src = fs.readFileSync(path.join(REPO, 'icons.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(src, sandbox, { filename: 'icons.js' });
  return new Set(Object.keys(sandbox.window.AtlasIcons.ICON_PATHS));
}

// The ids and tier numbers atlas.js places by name. Read from atlas.js
// itself so the check follows the code when someone edits it.
function hardCoded() {
  const src = fs.readFileSync(path.join(REPO, 'atlas.js'), 'utf8');
  const ids = new Set();
  const block = (start, end) => {
    const i = src.indexOf(start);
    if (i < 0) return '';
    const j = src.indexOf(end, i);
    return src.slice(i, j < 0 ? undefined : j);
  };
  const quoted = text => (text.match(/'([A-Za-z0-9_.:-]+)'/g) || []).map(q => q.slice(1, -1));
  [
    block('const HERO_NODES', ';'),
    block('const HUB_NODES', ';'),
    block('const MEMBRANE_IDS = [', ';'),
    block('const SMALL_NODES', ';'),
    block('const TIER_CLUSTERS = {', '};')
  ].forEach(b => quoted(b).forEach(id => ids.add(id)));
  // cy.getElementById only: document.getElementById names page elements.
  (src.match(/cy\.getElementById\('[^']+'\)/g) || [])
    .map(m => m.slice('cy.getElementById(\''.length, -2)).forEach(id => ids.add(id));
  const tiers = new Set();
  (block('const TIER_GROUPS', '];').match(/tiers:\s*\[([^\]]*)\]/g) || [])
    .forEach(m => m.replace(/[^0-9,]/g, '').split(',').filter(Boolean).forEach(n => tiers.add(Number(n))));
  return { ids, tiers };
}

function validate(atlas, { icons, required }) {
  const errors = [];
  const warnings = [];
  const err = m => errors.push(m);
  const warn = m => warnings.push(m);

  for (const key of ['tiers', 'nodes', 'edges', 'loops']) {
    if (!Array.isArray(atlas[key])) err(`"${key}" must be a list`);
  }
  if (errors.length) return { errors, warnings };

  const tierIds = new Set();
  atlas.tiers.forEach((t, i) => {
    if (t == null || typeof t !== 'object') { err(`tiers[${i}] is not an object`); return; }
    if (t.id === undefined) err(`tiers[${i}] has no id`);
    else if (tierIds.has(t.id)) err(`tier id ${JSON.stringify(t.id)} appears twice`);
    else tierIds.add(t.id);
    if (typeof t.name !== 'string') err(`tier ${JSON.stringify(t.id)} has no name`);
    if (typeof t.color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(t.color)) {
      err(`tier ${JSON.stringify(t.id)} colour ${JSON.stringify(t.color)} is not #RRGGBB`);
    }
  });

  const nodeIds = new Set();
  atlas.nodes.forEach((n, i) => {
    if (n == null || typeof n !== 'object') { err(`nodes[${i}] is not an object`); return; }
    const where = typeof n.id === 'string' ? `node "${n.id}"` : `nodes[${i}]`;
    if (typeof n.id !== 'string' || !n.id) err(`${where} has no id`);
    else if (nodeIds.has(n.id)) err(`node id "${n.id}" appears twice`);
    else nodeIds.add(n.id);
    if (typeof n.label !== 'string') err(`${where} has no label`);
    // atlas.js skips a node without a known tier, so it would not be drawn.
    if (n.tier === undefined || n.tier === null) err(`${where} has no tier`);
    else if (!tierIds.has(n.tier)) err(`${where}: tier ${JSON.stringify(n.tier)} is not in "tiers"`);
    if (n.icon !== undefined && !icons.has(n.icon)) err(`${where}: icon "${n.icon}" is not in icons.js`);
  });

  const pairs = new Set();
  atlas.edges.forEach((e, i) => {
    if (e == null || typeof e !== 'object') { err(`edges[${i}] is not an object`); return; }
    const where = `edges[${i}] (${e.source} -> ${e.target})`;
    if (!nodeIds.has(e.source)) err(`${where}: source "${e.source}" is not a node`);
    if (!nodeIds.has(e.target)) err(`${where}: target "${e.target}" is not a node`);
    if (!EDGE_TYPES.includes(e.type)) err(`${where}: type "${e.type}" is not one of ${EDGE_TYPES.join(', ')}`);
    pairs.add(`${e.source}\u0000${e.target}`);
  });

  const loopIds = new Set();
  atlas.loops.forEach((l, i) => {
    if (l == null || typeof l !== 'object') { err(`loops[${i}] is not an object`); return; }
    const where = `loop "${l.id}"`;
    if (loopIds.has(l.id)) err(`loop id "${l.id}" appears twice`);
    loopIds.add(l.id);
    if (!Array.isArray(l.path) || l.path.length < 2) { err(`${where}: "path" must list at least two node ids`); return; }
    l.path.forEach(id => { if (!nodeIds.has(id)) err(`${where}: path step "${id}" is not a node`); });
    for (let k = 0; k < l.path.length - 1; k++) {
      if (!pairs.has(`${l.path[k]}\u0000${l.path[k + 1]}`)) {
        err(`${where}: no edge ${l.path[k]} -> ${l.path[k + 1]}, so that step will not light up`);
      }
    }
  });

  required.ids.forEach(id => {
    if (!nodeIds.has(id)) err(`node "${id}" is missing; atlas.js places it by id (rename it there too, or add the node)`);
  });
  tierIds.forEach(t => {
    if (required.tiers.size && !required.tiers.has(t)) warn(`tier ${JSON.stringify(t)} is not in TIER_GROUPS in atlas.js, so the legend will not show it`);
  });

  return { errors, warnings };
}

function main(argv) {
  const file = path.resolve(argv[2] || path.join(REPO, 'data', 'atlas.json'));
  let atlas;
  try {
    atlas = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.log(`error: cannot read ${file}: ${e.message}`);
    return 1;
  }
  const required = hardCoded();
  if (!required.ids.size) {
    console.log('error: could not read the hard-coded node ids from atlas.js');
    return 1;
  }
  const { errors, warnings } = validate(atlas, { icons: loadIcons(), required });
  warnings.forEach(w => console.log(`warning: ${w}`));
  errors.forEach(e => console.log(`error: ${e}`));
  if (errors.length) {
    console.log(`${errors.length} error(s) in ${path.basename(file)}`);
    return 1;
  }
  console.log(`ok: ${atlas.nodes.length} nodes, ${atlas.edges.length} edges, ${atlas.tiers.length} tiers, ${atlas.loops.length} loops` +
    (warnings.length ? `, ${warnings.length} warning(s)` : ''));
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { validate, hardCoded, loadIcons, EDGE_TYPES };
