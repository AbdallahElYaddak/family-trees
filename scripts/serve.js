// Shows the site on this computer only: node scripts/serve.js [port]
// (Python's http.server can send .js as plain text on Windows, and browsers then refuse it.)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site', import.meta.url)), port = Number(process.argv[2]) || 8795;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

export async function page(q, r) {
  try {
    const path = decodeURIComponent(new URL(q.url, 'http://localhost').pathname), file = normalize(join(site, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(site + sep)) throw new Error('outside the site');
    const body = await readFile(file);
    r.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(body);
  } catch { r.writeHead(404); r.end('Not found'); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) http.createServer(page).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
