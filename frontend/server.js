// Production server: serves the built app (./dist) and forwards /api to the backend,
// so the browser sees one origin and the refresh-token cookie just works.
// In development use `npm run dev` instead.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 5173;
const API_URL = new URL(process.env.API_URL || 'http://localhost:3000');
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function proxy(req, res) {
  const forwardedFor = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
  const transport = API_URL.protocol === 'https:' ? https : http;
  const upstream = transport.request(
    new URL(req.url.replace(/^\/+/, '/'), API_URL.origin),
    { method: req.method, headers: { ...req.headers, host: API_URL.host, 'x-forwarded-for': forwardedFor } },
    (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: 'API is not reachable', error: { code: 'API_UNREACHABLE' } }));
  });
  req.pipe(upstream);
}

async function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  let file = path.join(DIST, pathname);
  if (!file.startsWith(DIST + path.sep)) file = path.join(DIST, 'index.html');
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) {
    // Missing assets are real 404s; every other path is a page of the single-page app.
    if (path.extname(pathname)) {
      res.writeHead(404).end('Not found');
      return;
    }
    file = path.join(DIST, 'index.html');
  }
  res.writeHead(200, {
    'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  });
  createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/') || req.url === '/health' || req.url === '/ready') return proxy(req, res);
    serveStatic(req, res).catch(() => res.destroy());
  })
  .listen(PORT, () => {
    console.log(`Anemia Check web app:  http://localhost:${PORT}`);
    console.log(`Forwarding /api to:    ${API_URL.origin}`);
  });
