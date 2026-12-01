#!/usr/bin/env node
// Minimal static file server for the Atlas. No deps.
// Read-only: it serves files under this folder and never writes.
// Listens on 127.0.0.1 by default; set HOST=0.0.0.0 to expose it on the network.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '8765', 10);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = fs.realpathSync(__dirname);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico':  'image/x-icon',
  '.woff': 'font/woff',
  '.woff2':'font/woff2'
};

function inside(root, p) {
  const rel = path.relative(root, p);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function send(res, code, text) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(text);
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = decodeURIComponent(req.url.split('?')[0]);
  } catch (_) {
    send(res, 400, 'Bad request');
    return;
  }
  if (url.includes('\0')) { send(res, 400, 'Bad request'); return; }
  if (url === '/') url = '/index.html';

  // No dotfiles or dot-directories (.git, .env, ...).
  if (url.split(/[\\/]/).some(seg => seg.startsWith('.'))) {
    send(res, 403, 'Forbidden');
    return;
  }

  const filePath = path.join(ROOT, url);
  // Prevent directory traversal outside ROOT (including sibling folders
  // whose names start with ROOT's name).
  if (!inside(ROOT, filePath)) {
    send(res, 403, 'Forbidden');
    return;
  }

  // Resolve symlinks and check again, so a link cannot point outside ROOT.
  fs.realpath(filePath, (rerr, real) => {
    if (rerr) { send(res, 404, 'Not found'); return; }
    if (!inside(ROOT, real)) { send(res, 403, 'Forbidden'); return; }
    fs.stat(real, (err, stat) => {
      if (err || !stat.isFile()) {
        send(res, 404, 'Not found');
        return;
      }
      const ext = path.extname(real).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      const stream = fs.createReadStream(real);
      stream.on('error', () => { if (!res.headersSent) send(res, 500, 'Read error'); else res.destroy(); });
      stream.pipe(res);
    });
  });
});

server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`System Atlas serving at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${port}`);
});
