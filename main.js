import { app, BrowserWindow, ipcMain, net, protocol, session, shell } from 'electron';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, copyFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import qrcode from 'qrcode-generator';
import { createWorker } from 'tesseract.js';
import { createPhoneServer } from './phone.js';
import { recognize, findCutOut } from './look.js';
import { createUpdater, PAGE } from './update.js';
import { findCity, forecast, parseCalendar } from './lib/day.js';

const root = path.dirname(fileURLToPath(import.meta.url));
if (process.env.CLOSET_DATA) app.setPath('userData', process.env.CLOSET_DATA);
const data = path.join(app.getPath('userData'), 'closet');
const photos = path.join(data, 'photos'), file = path.join(data, 'closet.json'), backup = path.join(data, 'closet.backup.json');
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

// Everything a screen can ask for. The phone gets the same list, minus what only makes sense on the Mac.
// Errors come back as { error }, because Electron buries thrown messages in its own text.
const api = {};
const handle = (name, fn, { macOnly } = {}) => {
  const run = async (...args) => { try { return { value: await fn(...args) }; } catch (err) { console.error(name, err.message); return { error: err.friendly ?? null, detail: String(err.message ?? err) }; } };
  if (!macOnly) api[name] = run;
  ipcMain.handle(name, (e, ...args) => { if (!e.senderFrame?.url.startsWith('closet://app/')) throw new Error('Blocked'); return run(...args); });
};
const phone = createPhoneServer({ root, photos, api });
const friendly = text => Object.assign(new Error(text), { friendly: text });

// This process owns the closet. The window and the phone send it single changes, so neither can overwrite the other's work.
let db;
async function open() {
  let missing = 0;
  for (const f of [file, backup]) {
    try { db = JSON.parse(await readFile(f, 'utf8')); break; } catch (err) { if (err.code === 'ENOENT') missing++; else console.error('Unreadable', f, err); }
  }
  if (!db && missing < 2) throw friendly(`Your closet file can't be read. It is still at ${file}, so nothing has been changed.`);
  db ??= { version: 1, items: [], feedback: [] };
  db.settings = { units: 'F', city: null, calendars: [], eventOccasions: {}, phone: null, ...db.settings };
}
const opening = app.whenReady().then(open);
opening.catch(() => {});

let saving = Promise.resolve();
const persist = () => (saving = saving.catch(() => {}).then(async () => {
  const tmp = file + '.tmp';
  await writeFile(tmp, JSON.stringify(db, null, 1));
  // Only a readable file may replace the backup.
  try { JSON.parse(await readFile(file, 'utf8')); await copyFile(file, backup); } catch { /* first save, or the main file is damaged */ }
  await rename(tmp, file);
}));
/** Applies one change, saves it, then tells every other screen. */
const change = (name, fn) => handle(name, async (...args) => {
  await opening;
  const before = structuredClone(db);
  const result = await fn(...args);
  try { await persist(); } catch (err) { db = before; throw err; }
  win?.webContents.send('changed'); phone.changed();
  return result;
});
const PHOTO = /^[0-9a-f-]{36}\.(webp|png|jpg)$/;
const removePhotos = names => Promise.all(names.filter(n => PHOTO.test(n ?? '')).map(n => unlink(path.join(photos, n)).catch(() => {})));

// Calendar links are secrets, so screens only ever get their names.
handle('load', async () => { await opening; return { ...db, settings: { ...db.settings, phone: undefined, calendars: db.settings.calendars.map(({ id, name }) => ({ id, name })) } }; });
change('putItem', async item => {
  if (!item?.id || !item.type || !item.name) throw new Error('Incomplete piece');
  const at = db.items.findIndex(i => i.id === item.id), old = db.items[at];
  if (old) { db.items[at] = item; await removePhotos([old.photo, old.tagPhoto].filter(p => p && p !== item.photo && p !== item.tagPhoto)); } else db.items.push(item);
});
change('removeItem', async id => { const old = db.items.find(i => i.id === id); db.items = db.items.filter(i => i !== old); if (old) await removePhotos([old.photo, old.tagPhoto]); });
change('addFeedback', f => { db.feedback.push(f); });
change('removeFeedback', id => { db.feedback = db.feedback.filter(f => f.id !== id); });
change('setFeedback', list => { if (!Array.isArray(list)) throw new Error('Bad list'); db.feedback = list; });
change('setCity', city => { db.settings.city = { name: String(city.name), lat: +city.lat, lon: +city.lon }; });
change('setUnits', u => { db.settings.units = u === 'C' ? 'C' : 'F'; });
change('setEventOccasion', (title, occasion) => { db.settings.eventOccasions[title] = occasion; });
change('removeCalendar', id => { db.settings.calendars = db.settings.calendars.filter(c => c.id !== id); });

handle('savePhoto', async bytes => {
  const b = Buffer.from(bytes), type = b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : b[0] === 0x89 ? 'png' : b[0] === 0xff ? 'jpg' : null;
  if (!type) throw new Error('Not a photo'); // Safari can't write WebP and sends PNG or JPEG
  const name = `${randomUUID()}.${type}`;
  await writeFile(path.join(photos, name), b);
  return name;
});
handle('showData', () => shell.openPath(data), { macOnly: true });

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

handle('recognize', bytes => recognize(Buffer.from(bytes)));
handle('findCutOut', bytes => findCutOut(Buffer.from(bytes)));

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
async function readCalendar(link, from, to) {
  let text;
  try {
    const r = await net.fetch(link, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw friendly(`The calendar answered with an error (${r.status}). Check that you copied the whole secret address.`);
    text = await r.text();
  } catch (err) { throw err.friendly ? err : friendly("The calendar couldn't be reached. Check your connection."); }
  if (!/BEGIN:VCALENDAR/.test(text)) throw friendly("That link opens a web page, not a calendar feed. Use the address that ends in .ics.");
  return parseCalendar(text, new Date(from), new Date(to));
}
handle('events', async (from, to) => {
  await opening;
  const events = [], errors = [];
  await Promise.all(db.settings.calendars.map(c => readCalendar(c.url, from, to).then(e => events.push(...e), e => errors.push(`${c.name}: ${e.friendly ?? "couldn't be read"}`))));
  return { events: events.sort((a, b) => a.start.localeCompare(b.start)), errors };
});
change('addCalendar', async url => {
  const link = String(url).trim().replace(/^webcal:/i, 'https:');
  if (!/^https:\/\//i.test(link)) throw friendly('A calendar link starts with https:// or webcal://.');
  const from = new Date(), events = await readCalendar(link, from, +from + 7 * 864e5), host = new URL(link).hostname;
  db.settings.calendars.push({ id: randomUUID(), url: link, name: /google/.test(host) ? 'Google Calendar' : /icloud/.test(host) ? 'iCloud Calendar' : /outlook|office/.test(host) ? 'Outlook' : host });
  return events.length;
});

// ---------- Phone ----------

const phoneInfo = async () => {
  const { phone: p } = db.settings;
  if (!p) return null;
  const local = process.platform === 'darwin' ? (await promisify(execFile)('/usr/sbin/scutil', ['--get', 'LocalHostName']).catch(() => ({ stdout: '' }))).stdout.trim() : '';
  const ips = Object.entries(os.networkInterfaces()).filter(([n]) => !/^(utun|bridge|awdl|llw|lo)/.test(n)).flatMap(([, a]) => a).filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address);
  const link = host => `http://${host}:${p.port}/${p.token}/ui/index.html`;
  // The .local name keeps working when the router hands the Mac a new address.
  const main = local ? link(`${local}.local`) : ips[0] && link(ips[0]);
  if (!main) return {};
  const qr = qrcode(0, 'M');
  qr.addData(main); qr.make();
  return { link: main, code: qr.createDataURL(6, 0), fallback: local && ips[0] ? link(ips[0]) : null };
};
handle('phoneInfo', async () => { await opening; return phoneInfo(); }, { macOnly: true });
handle('phoneOn', async () => {
  await opening;
  // A new code each time, so turning this off and on locks out every phone paired before.
  const token = randomBytes(24).toString('base64url'), port = await phone.start(token, db.settings.phone?.port ?? 8427);
  db.settings.phone = { token, port }; await persist();
  return phoneInfo();
}, { macOnly: true });
handle('phoneOff', async () => { await opening; phone.stop(); db.settings.phone = null; await persist(); }, { macOnly: true });
opening.then(() => { const p = db.settings.phone; if (p) return phone.start(p.token, p.port, true); }).catch(err => console.error('phone', err.message));

// ---------- Updates ----------

const updater = createUpdater({ changed: () => win?.webContents.send('changed') });
handle('updateInfo', () => updater.info(), { macOnly: true });
handle('checkUpdate', () => updater.check(), { macOnly: true });
handle('openDownload', () => shell.openExternal(PAGE), { macOnly: true });
handle('restartToUpdate', async () => { await saving.catch(() => {}); app.relaunch(); app.quit(); }, { macOnly: true });
app.whenReady().then(() => updater.start());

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
