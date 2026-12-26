// Lets a paired phone open the closet over the home network. Off until you turn it on in Settings.
// The secret in the address is the key: without it, every request gets a 404.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const MAX_BODY = 80 * 1024 * 1024;
const hash = s => createHash('sha256').update(s).digest();

export function createPhoneServer({ root, photos, api }) {
  let server, key;
  const listeners = new Set();
  const folders = { ui: path.join(root, 'ui'), lib: path.join(root, 'lib'), photos };

  async function answer(req, res) {
    const [, token = '', folder, ...rest] = decodeURIComponent(new URL(req.url, 'http://closet').pathname).split('/');
    res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY');
    const lost = () => res.writeHead(404).end('Not found');
    if (!key || !timingSafeEqual(hash(token), key)) return lost();
    if (folder === 'changes') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }).write('retry: 2000\n\n');
      listeners.add(res); res.on('close', () => listeners.delete(res)); return;
    }
    if (folder === 'api') {
      const run = Object.hasOwn(api, rest[0]) && api[rest[0]];
      if (!run || req.method !== 'POST') return lost();
      const parts = []; let size = 0;
      for await (const part of req) { size += part.length; if (size > MAX_BODY) return res.writeHead(413, { connection: 'close' }).end(); parts.push(part); }
      const args = JSON.parse(Buffer.concat(parts).toString(), (_k, v) => typeof v?.$bytes === 'string' ? Buffer.from(v.$bytes, 'base64') : v);
      if (!Array.isArray(args)) return res.writeHead(400).end();
      const out = await run(...args);
      if (out.value instanceof Uint8Array) out.value = { $bytes: Buffer.from(out.value).toString('base64') };
      return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(out));
    }
    const base = Object.hasOwn(folders, folder ?? '') && folders[folder], target = base && path.join(base, ...rest);
    if (!base || !target.startsWith(base + path.sep) || !(await stat(target).catch(() => null))?.isFile()) return lost();
    res.writeHead(200, { 'content-type': TYPES[path.extname(target)] ?? 'application/octet-stream', 'cache-control': folder === 'photos' ? 'private, max-age=31536000, immutable' : 'no-cache' });
    pipeline(createReadStream(target), res, () => {});
  }

  const stop = () => { key = null; listeners.forEach(r => r.end()); server?.close(); server?.closeAllConnections(); server = null; };
  return {
    stop,
    changed: () => listeners.forEach(r => r.write('data: changed\n\n')),
    /** Listens on the wanted port. A paired phone remembers the port, so `fixed` refuses to move to another. */
    async start(token, port, fixed) {
      stop();
      const s = http.createServer((req, res) => answer(req, res).catch(err => { console.error('phone', err.message); if (!res.headersSent) res.writeHead(400); res.end(); }));
      const listen = p => new Promise((ok, no) => { s.once('error', no); s.listen(p, '0.0.0.0', () => { s.off('error', no); ok(s.address().port); }); });
      const used = await listen(port).catch(err => { if (fixed || err.code !== 'EADDRINUSE') throw err; return listen(0); });
      server = s; key = hash(token);
      return used;
    },
  };
}
