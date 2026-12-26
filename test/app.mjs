// Drives the built app like a person would. Usage: node test/app.mjs <path to the app's executable>
// Needs playwright-core (installed by the release workflow, not a dependency of the app).
import { _electron } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(os.tmpdir(), 'closet-test-')), fixture = f => new URL(`fixtures/${f}`, import.meta.url).pathname;
const app = await _electron.launch({ executablePath: process.argv[2], args: process.argv.slice(3), env: { ...process.env, CLOSET_DATA: data } });
const page = await app.firstWindow();
page.setDefaultTimeout(40000);
page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
const step = async (name, fn) => { await fn(); console.log('ok', name); };
const add = async (n, file) => { await page.click('#side-nav >> text=Add'); await page.setInputFiles(`.ways section:nth-child(${n}) input`, file); await page.waitForSelector('form .main'); };
const field = n => page.inputValue(`form .two input >> nth=${n}`);

await step('photo', async () => {
  await add(1, fixture('navy-blazer.jpg'));
  assert.equal(await page.inputValue('form select >> nth=0'), 'Blazer');
  assert.deepEqual((await page.$$eval('.picks button[aria-pressed=true]', b => b.map(x => x.textContent)))[0], 'Navy');
  assert.ok(await page.$('text=Keep background'));
  await page.click('form .main'); await page.waitForSelector('.cell img');
});
await step('sideways tag', async () => {
  await add(2, fixture('tag-side.jpg'));
  assert.deepEqual([await field(1), await field(2)], ['Uniqlo', 'L']);
  assert.ok((await page.$$eval('.picks button[aria-pressed=true]', b => b.map(x => x.textContent))).includes('Wool'));
  await page.click('text=Discard');
});
if (process.platform === 'darwin') await step('iPhone photo', async () => {
  const heic = path.join(data, 'black-jeans.heic');
  execFileSync('sips', ['-s', 'format', 'heic', fixture('navy-blazer.jpg'), '--out', heic]);
  await add(1, heic); assert.ok(await page.$('.stage img')); await page.click('text=Discard');
});
if (process.env.LIVE) {
  await step('live weather', async () => {
    await page.click('text=Settings'); await page.fill('[aria-label=City]', 'Chicago'); await page.click('text=Find city'); await page.click('button:has-text("Chicago, Illinois")');
    await page.click('nav >> text=Outfits'); await page.waitForSelector('text=/Feels like -?\\d+/');
  });
  await step('live calendar', async () => {
    await page.click('text=Settings'); await page.fill('[aria-label="Calendar link"]', 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics');
    await page.click('button:has-text("Connect calendar")'); await page.waitForSelector('text=Disconnect');
  });
  await step('live shop link', async () => {
    await page.click('#side-nav >> text=Add'); await page.fill('input[type=url]', 'https://www.allbirds.com/products/mens-wool-runners'); await page.click('text=Get details');
    await page.waitForSelector('form .main, #status.error'); console.log('  ', await page.$('form .main') ? [await field(0), await field(1), !!await page.$('.stage img')] : await page.textContent('#status'));
  });
}
assert.equal(JSON.parse(readFileSync(path.join(data, 'closet/closet.json'))).items.length, 1);
await app.close();
