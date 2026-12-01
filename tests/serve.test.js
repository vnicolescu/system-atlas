'use strict';
// Runs a copy of serve.js in a temporary folder, so the test can put a
// sibling folder, a dotfile and a symlink next to it without touching the repo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const REPO = path.resolve(__dirname, '..');

function get(port, rawPath) {
  return new Promise((resolve, reject) => {
    // http.request sends the path as given: no client-side normalising.
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('serve.js stays inside its folder, survives bad URLs, binds loopback', { timeout: 10000 }, async t => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-serve-')));
  const site = path.join(base, 'site');
  fs.mkdirSync(path.join(site, 'data'), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'serve.js'), path.join(site, 'serve.js'));
  fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><title>t</title>');
  fs.writeFileSync(path.join(site, 'data', 'atlas.json'), '{}');
  fs.writeFileSync(path.join(site, '.env'), 'TOKEN=x');
  fs.mkdirSync(path.join(base, 'site-secret'));
  fs.writeFileSync(path.join(base, 'site-secret', 's.txt'), 'SECRET');
  fs.writeFileSync(path.join(base, 'outside.txt'), 'OUTSIDE');
  fs.symlinkSync(path.join(base, 'outside.txt'), path.join(site, 'link.txt'));

  const child = spawn(process.execPath, [path.join(site, 'serve.js')], {
    env: { ...process.env, PORT: '0', HOST: '' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(() => child.kill());
  const port = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', d => {
      out += d;
      // Default bind is loopback, and the log says so.
      const m = out.match(/http:\/\/127\.0\.0\.1:(\d+)\s*$/m);
      if (m) resolve(Number(m[1]));
    });
    child.on('exit', code => reject(new Error('server exited ' + code)));
  });

  const ok = await get(port, '/');
  assert.strictEqual(ok.status, 200);
  assert.match(ok.type, /^text\/html/);
  const json = await get(port, '/data/atlas.json');
  assert.strictEqual(json.status, 200);
  assert.match(json.type, /^application\/json/);

  // Sibling folder whose name starts with the root's name.
  const sib = await get(port, '/..%2Fsite-secret/s.txt');
  assert.notStrictEqual(sib.status, 200);
  assert.ok(!sib.body.includes('SECRET'));
  const dots = await get(port, '/../outside.txt');
  assert.ok(!dots.body.includes('OUTSIDE'));
  // Symlink pointing outside the root.
  const link = await get(port, '/link.txt');
  assert.strictEqual(link.status, 403);
  // Dotfiles.
  assert.strictEqual((await get(port, '/.env')).status, 403);
  // Malformed percent-encoding used to throw and kill the process.
  assert.strictEqual((await get(port, '/%E0%A4%A')).status, 400);
  assert.strictEqual((await get(port, '/')).status, 200, 'server still up');
  // Unknown file: no reflection of the path.
  const nf = await get(port, '/<b>x</b>');
  assert.strictEqual(nf.status, 404);
  assert.ok(!nf.body.includes('<b>'));
});
