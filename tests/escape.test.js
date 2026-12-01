'use strict';
// atlas.json is untrusted input. Every value interpolated into an innerHTML
// template in atlas.js must pass through esc(); this test reads the source
// and fails on any ${...} inside an innerHTML assignment or the edge-list
// template that does not start with esc(.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.resolve(__dirname, '..', 'atlas.js'), 'utf8');

function templatesFeedingHtml() {
  const out = [];
  // innerHTML = `...`;  and  edgesHtml.push(`...`)
  const re = /(innerHTML\s*=\s*|edgesHtml\.push\(\s*)`/g;
  let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, depth = 0, buf = '';
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '`' && depth === 0) break;
      if (c === '$' && src[i + 1] === '{') depth++;
      else if (c === '}' && depth > 0) depth--;
      buf += c;
    }
    out.push(buf);
  }
  return out;
}

function interpolations(tpl) {
  const res = [];
  let i = 0;
  while ((i = tpl.indexOf('${', i)) >= 0) {
    let depth = 1, j = i + 2;
    while (j < tpl.length && depth) { if (tpl[j] === '{') depth++; else if (tpl[j] === '}') depth--; j++; }
    res.push(tpl.slice(i + 2, j - 1).trim());
    i = j;
  }
  return res;
}

test('every interpolation into innerHTML is escaped', () => {
  const tpls = templatesFeedingHtml();
  assert.ok(tpls.length >= 5, 'found the templates');
  const bad = [];
  for (const tpl of tpls) {
    for (const expr of interpolations(tpl)) {
      // A nested map whose inner template escapes is fine; it is checked below.
      if (expr.startsWith('esc(')) continue;
      if (/^sources\.map\(s => `<code>\$\{esc\(s\)\}<\/code>`\)\.join\('<br>'\)$/.test(expr)) continue;
      bad.push(expr);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('esc() neutralises markup', () => {
  const start = src.indexOf('function esc(');
  const end = src.indexOf('\n  }\n', start) + 4;
  const ctx = {};
  vm.runInNewContext(src.slice(start, end) + '\nthis.esc = esc;', ctx);
  assert.strictEqual(ctx.esc('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
  assert.strictEqual(ctx.esc(undefined), '');
});

test('tier swatch is built with the DOM, not innerHTML', () => {
  assert.ok(!/style="background:\$\{/.test(src));
});

test('loop highlight does not build a selector from ids', () => {
  assert.ok(!/cy\.edges\(`\[source = "\$\{/.test(src));
});
