// Keeps the Mac app current from this project's GitHub releases.
// Electron's own updater refuses apps without a paid Apple certificate, so this swaps the app bundle itself:
// download, check it against GitHub's checksum, and put it in place when Closet quits.
import { app, net } from 'electron';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { mkdir, open, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { isNewer, releaseNotes } from './lib/version.js';

export const PAGE = 'https://github.com/parkerhuynh/closet/releases/latest';
const FEED = process.env.CLOSET_UPDATES ?? 'https://api.github.com/repos/parkerhuynh/closet/releases?per_page=30';
const run = promisify(execFile);

export function createUpdater({ changed }) {
  const folder = path.join(app.getPath('userData'), 'update'), staged = path.join(folder, 'Closet.app'), failed = path.join(folder, 'failed');
  const bundle = path.resolve(process.execPath, '../../..');
  // state: idle, checking, downloading, ready, current, error, stuck (could not replace the app), off
  let info = { version: app.getVersion(), state: 'idle' }, ready = false, busy, notes = [];
  const set = more => { info = { version: info.version, notes, ...more }; changed(); };

  async function download(asset, version) {
    await rm(folder, { recursive: true, force: true });
    await mkdir(folder, { recursive: true });
    const zip = path.join(folder, 'Closet.zip'), hash = createHash('sha256'), r = await net.fetch(asset.browser_download_url, { signal: AbortSignal.timeout(30 * 60e3) });
    if (!r.ok) throw new Error(`Download failed (${r.status})`);
    const out = await open(zip, 'w');
    try { for await (const chunk of r.body) { hash.update(chunk); await out.write(chunk); } } finally { await out.close(); }
    if (asset.digest !== `sha256:${hash.digest('hex')}`) throw new Error('The download does not match its checksum');
    await run('/usr/bin/ditto', ['-x', '-k', zip, folder]);
    await rm(zip);
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', staged]);
    const inside = JSON.parse(await readFile(path.join(staged, 'Contents/Resources/app/package.json'), 'utf8'));
    if (inside.name !== 'closet' || inside.version !== version) throw new Error('The download is not the expected version');
  }

  async function look() {
    set({ state: 'checking' });
    try {
      const r = await net.fetch(FEED, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return set({ state: 'current' }); // nothing published yet
      if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
      const releases = (await r.json()).filter(x => !x.draft && !x.prerelease).map(x => ({ version: String(x.tag_name).replace(/^v/, ''), assets: x.assets, lines: releaseNotes(x.body) })).sort((a, b) => isNewer(b.version, a.version) ? 1 : -1);
      const next = releases[0]?.version, asset = releases[0]?.assets?.find(a => a.name === 'Closet-arm64.zip');
      // Everything since the installed version, or what that version brought when there is nothing newer.
      const missed = releases.filter(x => isNewer(x.version, info.version));
      notes = (missed.length ? missed : releases.filter(x => x.version === info.version)).filter(x => x.lines.length).map(({ version, lines }) => ({ version, lines }));
      if (!asset || !isNewer(next, info.version)) { await rm(folder, { recursive: true, force: true }); return set({ state: 'current' }); }
      // Run from the disk image or Downloads, macOS gives the app a read-only home that can't be replaced.
      if (/^\/Volumes\/|\/AppTranslocation\//.test(bundle) || await readFile(failed, 'utf8').catch(() => '') === next) return set({ state: 'stuck', next });
      set({ state: 'downloading', next });
      await download(asset, next);
      ready = true;
      set({ state: 'ready', next });
    } catch (err) { console.error('update', err.message); await rm(folder, { recursive: true, force: true }).catch(() => {}); set({ state: 'error' }); }
  }
  const check = () => { if (info.state !== 'off' && !ready) busy ??= look().finally(() => { busy = null; }); };

  // Runs synchronously while quitting, so logging out or shutting down is never held up.
  function install() {
    if (!ready) return;
    ready = false;
    const old = path.join(folder, `old-${process.pid}`, 'Closet.app');
    try {
      mkdirSync(path.dirname(old), { recursive: true });
      execFileSync('/bin/mv', [bundle, old]);
      try { execFileSync('/bin/mv', [staged, bundle]); } catch (err) {
        // Put the working app back, whatever happens.
        if (existsSync(bundle)) renameSync(bundle, `${staged}-partial`);
        execFileSync('/bin/mv', [old, bundle]);
        throw err;
      }
    } catch (err) { console.error('update', err.message); try { writeFileSync(failed, info.next); } catch { /* it will simply try again */ } }
  }

  return {
    info: () => info, check, install,
    start() {
      if (process.platform !== 'darwin' || !app.isPackaged) { info.state = 'off'; return; }
      app.on('will-quit', install);
      check();
      setInterval(check, 6 * 3600e3);
    },
  };
}
