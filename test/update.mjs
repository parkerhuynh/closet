// Updates an older copy of the app to the build under test, with clothes saved in it. Mac only.
// Usage: node test/update.mjs dist [older Closet.app]. Without one, it relabels the new build as an old version.
import { _electron } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const dist = path.resolve(process.argv[2]), older = process.argv[3], dir = mkdtempSync(path.join(os.tmpdir(), 'closet-update-')), data = path.join(dir, 'data'), app = path.join(dir, 'Closet.app');
const about = a => JSON.parse(readFileSync(path.join(a, 'Contents/Resources/app/package.json'))), version = () => about(app).version;
const zip = readFileSync(path.join(dist, 'Closet-arm64.zip')), good = `sha256:${createHash('sha256').update(zip).digest('hex')}`;
const next = about(path.join(dist, 'mac-arm64/Closet.app')).version;
execFileSync('ditto', [older ?? path.join(dist, 'mac-arm64/Closet.app'), app]);
if (!older) {
  writeFileSync(path.join(app, 'Contents/Resources/app/package.json'), JSON.stringify({ ...about(app), version: '0.0.1' }));
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app]);
}
const before = version(), picture = readFileSync(new URL('fixtures/navy-blazer.jpg', import.meta.url));
const item = { id: '1', name: 'Kept shirt', type: 'T-shirt', colors: ['White'], tags: ['Favorite'], photo: 'kept.jpg', added: '2026-01-01' }, feedback = [{ id: 'f1', kind: 'love', items: ['1'], at: '2026-01-02' }];
mkdirSync(path.join(data, 'closet/photos'), { recursive: true });
writeFileSync(path.join(data, 'closet/photos/kept.jpg'), picture);
writeFileSync(path.join(data, 'closet/closet.json'), JSON.stringify({ version: 1, items: [item], feedback }));

let digest = `sha256:${'0'.repeat(64)}`;
const release = (v, body) => ({ tag_name: `v${v}`, body, assets: [{ name: 'Closet-arm64.zip', digest, browser_download_url: `http://127.0.0.1:${feed.address().port}/zip` }] });
const feed = http.createServer((q, r) => q.url === '/zip' ? r.end(zip) : r.end(JSON.stringify([release(before, '- Old news'), release(next, '- A <b>new</b> shelf\n\nInstall it by hand.')])));
await new Promise(r => feed.listen(0, '127.0.0.1', r));
const launch = async () => {
  const run = await _electron.launch({ executablePath: path.join(app, 'Contents/MacOS/Closet'), env: { ...process.env, CLOSET_DATA: data, CLOSET_UPDATES: `http://127.0.0.1:${feed.address().port}/` } });
  const page = await run.firstWindow(); page.setDefaultTimeout(60000);
  await page.waitForSelector('text=Kept shirt'); await page.waitForFunction(() => document.querySelector('.cell img')?.naturalWidth === 900); await page.click('text=Settings');
  return [run, page];
};

let [run, page] = await launch();
await page.waitForSelector("text=The last check for a new version didn't work.");
assert.ok(!existsSync(path.join(data, 'update'))); console.log('ok refuses a download that was tampered with');
digest = good;
await page.click('text=Try again'); await page.waitForSelector('text=Restart and update'); assert.equal(version(), before);
await page.waitForSelector(`text=What's new in ${next}`); await page.waitForSelector('li:text-is("A <b>new</b> shelf")');
assert.ok(!await page.$('text=Old news')); console.log('ok shows the patch notes');
await run.close();
assert.equal(version(), next); execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
assert.ok(!execFileSync('xattr', ['-r', app]).toString().includes('quarantine')); console.log(`ok updates ${before} to ${next} when it quits`);
[run, page] = await launch();
await page.waitForSelector('text=Closet is up to date.'); await page.waitForSelector(`text=You have version ${next}.`); await page.waitForSelector(`text=What's new in ${next}`);
await run.close();
const kept = JSON.parse(readFileSync(path.join(data, 'closet/closet.json')));
assert.deepEqual(kept.items, [item]); assert.deepEqual(kept.feedback, feedback); assert.ok(readFileSync(path.join(data, 'closet/photos/kept.jpg')).equals(picture));
assert.ok(!existsSync(path.join(data, 'update'))); console.log('ok clothes, photo and reactions are the same after the update');
feed.close();
