// Local copy of the Cloudflare Worker (assets only): public/ + the model as the app "modele-essai",
// with the headers of the `/*` block of public/_headers, a 404 page and the /x -> /x/ redirect.
import { createServer } from 'node:http';
import { cpSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { instantiate } from '../scripts/new-app.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const site = join(root, '.tmp', 'site');
const port = Number(process.env.PORT || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

// Headers of the `/*` block (indented lines under a `/*` line).
function starHeaders(text) {
  const headers = {};
  let inBlock = false;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!/^\s/.test(line)) inBlock = line.trim() === '/*';
    else if (inBlock) headers[line.slice(0, line.indexOf(':')).trim()] = line.slice(line.indexOf(':') + 1).trim();
  }
  return headers;
}

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
cpSync(join(root, 'public'), site, { recursive: true });
instantiate({ slug: 'modele-essai', name: "Modèle d'essai", description: 'Appli "d\'essai" <test> & co' }, join(site, 'modele-essai'));

const headers = starHeaders(readFileSync(join(site, '_headers'), 'utf8'));
const page404 = readFileSync(join(site, '404.html'));

function stat(path) {
  try {
    return statSync(path);
  } catch {
    return null;
  }
}

function send(res, method, status, type, body, extra = {}) {
  res.writeHead(status, { ...headers, 'Cache-Control': 'public, max-age=0, must-revalidate', 'Content-Type': type, 'Content-Length': body.length, ...extra });
  res.end(method === 'HEAD' ? undefined : body);
}

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 'GET', 405, TYPES['.txt'], Buffer.from('method not allowed'));
  const url = new URL(req.url, 'http://localhost');
  let path;
  try {
    path = resolve(site, '.' + decodeURIComponent(url.pathname));
  } catch {
    path = null;
  }
  // Never leave the site folder, whatever the ".." tricks.
  const inside = path !== null && (path === site || path.startsWith(site + sep)) && !path.includes('\0');
  let file = inside ? path : null;
  let info = file && stat(file);
  if (info?.isDirectory()) {
    if (!url.pathname.endsWith('/')) return send(res, req.method, 307, TYPES['.txt'], Buffer.alloc(0), { Location: url.pathname + '/' + url.search });
    file = join(file, 'index.html');
    info = stat(file);
  }
  if (!info?.isFile() || file === join(site, '_headers')) return send(res, req.method, 404, TYPES['.html'], page404);
  send(res, req.method, 200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`labo test server on http://127.0.0.1:${port}`));
