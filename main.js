import { app, BrowserWindow, ipcMain, net, protocol, session, shell } from 'electron';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, copyFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { createWorker } from 'tesseract.js';
import { findCity, forecast, parseCalendar } from './lib/day.js';

const root = path.dirname(fileURLToPath(import.meta.url));
if (process.env.CLOSET_DATA) app.setPath('userData', process.env.CLOSET_DATA);
const data = path.join(app.getPath('userData'), 'closet');
const photos = path.join(data, 'photos'), file = path.join(data, 'closet.json'), backup = path.join(data, 'closet.backup.json');
const PHOTO = /^[0-9a-f-]{36}\.webp$/;
const fetchFn = (url, opts) => net.fetch(url, opts);

protocol.registerSchemesAsPrivileged([{ scheme: 'closet', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win;
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

function openWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 820, minHeight: 600, backgroundColor: '#ffffff', title: 'Closet',
    webPreferences: { preload: path.join(root, 'preload.cjs'), sandbox: true, contextIsolation: true },
  });
  const external = url => { if (/^https?:/.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('closet://app/')) { e.preventDefault(); external(url); } });
  win.on('closed', () => { win = null; });
  win.loadURL('closet://app/ui/index.html');
}

app.whenReady().then(async () => {
  await mkdir(photos, { recursive: true });
  protocol.handle('closet', req => {
    const { pathname } = new URL(req.url);
    const [, folder, ...rest] = decodeURIComponent(pathname).split('/');
    const base = { ui: path.join(root, 'ui'), lib: path.join(root, 'lib'), photos }[folder];
    const target = base && path.join(base, ...rest);
    if (!base || !target.startsWith(base + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(target).href).catch(() => new Response('Not found', { status: 404 }));
  });
  openWindow();
  app.on('activate', () => { if (!win) openWindow(); });
});

// Errors cross to the window as { error }, because Electron buries thrown messages in its own text.
const handle = (name, fn) => ipcMain.handle(name, async (e, ...args) => {
  if (!e.senderFrame?.url.startsWith('closet://app/')) throw new Error('Blocked');
  try { return { value: await fn(...args) }; } catch (err) { console.error(name, err); return { error: err.friendly ?? null, detail: String(err.message ?? err) }; }
});
const friendly = text => Object.assign(new Error(text), { friendly: text });

handle('load', async () => {
  let missing = 0;
  for (const f of [file, backup]) {
    try { return JSON.parse(await readFile(f, 'utf8')); } catch (err) { if (err.code === 'ENOENT') missing++; else console.error('Unreadable', f, err); }
  }
  if (missing < 2) throw friendly(`Your closet file can't be read. It is still at ${file}, so nothing has been changed.`);
  return null;
});

let saving = Promise.resolve();
handle('save', state => (saving = saving.catch(() => {}).then(async () => {
  const tmp = file + '.tmp';
  await writeFile(tmp, JSON.stringify(state, null, 1));
  // Only a readable file may replace the backup.
  try { JSON.parse(await readFile(file, 'utf8')); await copyFile(file, backup); } catch { /* first save, or the main file is damaged */ }
  await rename(tmp, file);
})));

handle('savePhoto', async bytes => {
  const name = `${randomUUID()}.webp`;
  await writeFile(path.join(photos, name), Buffer.from(bytes));
  return name;
});
handle('deletePhoto', async name => { if (PHOTO.test(name)) await unlink(path.join(photos, name)).catch(err => { if (err.code !== 'ENOENT') throw err; }); });
handle('showData', () => shell.openPath(data));

// iPhone photos are HEIC, which the window can't draw. macOS ships a converter.
handle('convertPhoto', async bytes => {
  if (process.platform !== 'darwin') throw friendly('This photo is in a format only the Mac app can open. Export it as a JPEG and try again.');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'closet-'));
  try {
    await writeFile(path.join(dir, 'in'), Buffer.from(bytes));
    await promisify(execFile)('/usr/bin/sips', ['-s', 'format', 'jpeg', path.join(dir, 'in'), '--out', path.join(dir, 'out.jpg')]);
    return await readFile(path.join(dir, 'out.jpg'));
  } catch { throw friendly("That file couldn't be opened as a photo."); } finally { await rm(dir, { recursive: true, force: true }); }
});

let reader;
handle('readText', async bytes => {
  reader ??= createWorker('eng', 1, { langPath: path.join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int'), cacheMethod: 'none', gzip: true })
    // Mode 3 looks for separate blocks; the default expects one paragraph and drops large brand and size text.
    .then(async w => { await w.setParameters({ tessedit_pageseg_mode: '3' }); return w; })
    .catch(err => { reader = null; throw err; });
  const { data: result } = await (await reader).recognize(Buffer.from(bytes));
  return { text: result.text, confidence: result.confidence };
});

handle('findCity', name => findCity(fetchFn, String(name)));
handle('forecast', place => forecast(fetchFn, place));
handle('calendar', async (url, from, to) => {
  const link = String(url).trim().replace(/^webcal:/i, 'https:');
  if (!/^https:\/\//i.test(link)) throw friendly('A calendar link starts with https:// or webcal://.');
  let text;
  try {
    const r = await net.fetch(link, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw friendly(`The calendar answered with an error (${r.status}). Check that you copied the whole secret address.`);
    text = await r.text();
  } catch (err) { throw err.friendly ? err : friendly("The calendar couldn't be reached. Check your connection."); }
  if (!/BEGIN:VCALENDAR/.test(text)) throw friendly("That link opens a web page, not a calendar feed. Use the address that ends in .ics.");
  return parseCalendar(text, new Date(from), new Date(to));
});

// Shop pages load in a hidden, locked-down window with no access to the closet, because many build their page with scripts.
const READ_PAGE = `(() => {
  const meta = {};
  for (const m of document.querySelectorAll('meta[property],meta[name]')) meta[m.getAttribute('property') || m.name] ??= m.content;
  const big = [...document.images].filter(i => i.naturalWidth > 250 && i.naturalHeight > 250).sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0];
  return { title: document.title, heading: document.querySelector('h1')?.innerText ?? '', meta, url: location.href, image: big?.currentSrc || big?.src || '',
    jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent) };
})()`;
let pageLock = Promise.resolve();
handle('readPage', link => (pageLock = pageLock.catch(() => {}).then(async () => {
  let url;
  try { url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`); } catch { throw friendly("That doesn't look like a web link."); }
  const ses = session.fromPartition('shop');
  ses.setUserAgent(ses.getUserAgent().replace(/ (closet|Electron)\/\S+/gi, ''));
  ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  ses.removeAllListeners('will-download');
  ses.on('will-download', e => e.preventDefault());
  const page = new BrowserWindow({ show: false, width: 1280, height: 1600, webPreferences: { session: ses, sandbox: true, contextIsolation: true } });
  page.webContents.setAudioMuted(true);
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.webContents.on('will-navigate', (e, to) => { if (!/^https?:/.test(to)) e.preventDefault(); });
  try {
    let failed;
    page.loadURL(url.href).catch(err => { failed = err; });
    let found, best = -1;
    for (let waited = 0; waited < 20000; waited += 500) {
      await new Promise(r => setTimeout(r, 500));
      if (failed && failed.code !== 'ERR_ABORTED') throw friendly("That page couldn't be opened. Check the link and your connection.");
      const p = await Promise.race([page.webContents.executeJavaScript(READ_PAGE).catch(() => null), new Promise(r => setTimeout(r, 3000, null))]);
      if (!p || !/^https?:/.test(p.url)) continue;
      const quality = (p.jsonld.some(t => /"Product(Group)?"/.test(t)) ? 4 : 0) + (p.meta['og:image'] ? 2 : 0) + (p.image ? 1 : 0);
      if (quality > best) { found = p; best = quality; }
      if (best >= 4 || (waited > 6000 && best >= 2) || (waited > 10000 && best >= 1) || (waited > 12000 && best === 0 && !page.webContents.isLoading())) break;
    }
    if (!found || best < 1) throw friendly('That shop blocked the app from reading the page. Save the product photo from your browser and add it as a photo instead.');
    return found;
  } finally { page.destroy(); }
})));
handle('fetchPhoto', async (url, referrer) => {
  if (!/^https?:/.test(url)) throw friendly('No photo was found on that page.');
  const r = await session.fromPartition('shop').fetch(url, { headers: { Referer: referrer, Accept: 'image/avif,image/webp,image/*' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) throw friendly("The product photo couldn't be downloaded. Save it from your browser and add it as a photo instead.");
  return new Uint8Array(await r.arrayBuffer());
});
