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
await step('details from a photo', async () => {
  for (const [file, type, pattern, use] of [['photo-1.jpg', 'Running shoes', 'Solid', 'Athletic'], ['photo-2.jpg', 'Sweater', 'Solid', 'Casual'], ['photo-3.jpg', 'Shorts', 'Striped', 'Outdoors']]) {
    await add(1, fixture(file));
    assert.deepEqual([await page.inputValue('form select >> nth=0'), await page.inputValue('form select >> nth=2')], [type, pattern], file);
    assert.ok(await page.$(`.picks button[aria-pressed=true]:has-text("${use}")`)); assert.ok(await page.$('text=Filled in from the photo'));
    if (file === 'photo-1.jpg') {
      // White shoes on red cloth: the cloth goes, the shoes stay.
      const [clear, red] = await page.$eval('.stage img', async img => {
        await img.decode();
        const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight }), x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data; let clear = 0, red = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 10) clear++; else if (d[i] > d[i + 1] * 1.8) red++;
        return [clear, red].map(n => n / (d.length / 4));
      });
      assert.ok(clear > 0.2 && clear < 0.6 && red < 0.03, `clear ${clear}, red ${red}`);
    }
    await page.click('text=Discard');
  }
});
if (process.platform === 'darwin') await step('iPhone photo', async () => {
  const heic = path.join(data, 'black-jeans.heic');
  execFileSync('sips', ['-s', 'format', 'heic', fixture('navy-blazer.jpg'), '--out', heic]);
  await add(1, heic); assert.ok(await page.$('.stage img')); await page.click('text=Discard');
});
await step('phone', async () => {
  await page.click('text=Settings'); await page.click('text=Connect a phone'); await page.waitForSelector('.qr');
  const { value } = await page.evaluate(() => window.desktop.phoneInfo()), link = new URL(value.link);
  const base = `http://127.0.0.1:${link.port}/${link.pathname.split('/')[1]}`;
  const ask = (name, ...args) => fetch(`${base}/api/${name}`, { method: 'POST', body: JSON.stringify(args) });
  assert.equal((await fetch(`${base}/ui/index.html`)).status, 200);
  const { value: db } = await (await ask('load')).json();
  assert.equal(db.items.length, 1); assert.equal(db.settings.phone, undefined);
  // Wrong code, files outside the app, and Mac-only requests all look like nothing is there.
  assert.equal((await fetch(`${base}x/ui/index.html`)).status, 404);
  for (const p of ['photos/..%2fcloset.json', 'lib/..%2f..%2fpackage.json', 'ui/%2e%2e%2fmain.js']) assert.equal((await fetch(`${base}/${p}`)).status, 404, p);
  for (const n of ['phoneInfo', 'showData', 'constructor']) assert.equal((await ask(n)).status, 404, n);
  await ask('putItem', { ...db.items[0], name: 'Renamed on the phone' });
  await page.click('nav >> text=Closet'); await page.waitForSelector('text=Renamed on the phone');
  // The phone's own screens: scan a piece, then its tag, then save.
  const [scr] = await Promise.all([app.waitForEvent('window'), app.evaluate(({ BrowserWindow }, url) => { new BrowserWindow({ width: 390, height: 844 }).loadURL(url); }, `${base}/ui/index.html`)]);
  scr.setDefaultTimeout(40000); scr.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  const camera = 'nav input[capture=environment]';
  await scr.setInputFiles(camera, fixture('photo-2.jpg')); await scr.waitForSelector('.tools >> text=Keep background');
  assert.equal(await scr.inputValue('form select >> nth=0'), 'Sweater');
  await scr.waitForSelector('nav >> text="Scan"'); await scr.setInputFiles(camera, fixture('tag-side.jpg')); await scr.waitForSelector('text=Read the tag');
  assert.deepEqual([await scr.inputValue('form select >> nth=0'), await scr.inputValue('form .two input >> nth=1'), await scr.inputValue('form .two input >> nth=2')], ['Sweater', 'Uniqlo', 'L']);
  await scr.click('form .main'); await scr.waitForSelector('.cell:has-text("Sweater")'); await page.waitForSelector('.cell:has-text("Sweater")');
  await ask('removeItem', (await (await ask('load')).json()).value.items.find(i => i.type === 'Sweater').id);
  await scr.close();
  await page.click('text=Settings'); await page.click('text=Turn off'); await page.waitForSelector('text=Connect a phone');
  await assert.rejects(fetch(`${base}/ui/index.html`));
});
await step('cologne', async () => {
  await page.click('nav >> text=Cologne'); await page.click('text=Add cologne'); await page.setInputFiles('.ways section:nth-child(1) input', fixture('navy-blazer.jpg')); await page.waitForSelector('form .main');
  assert.equal(await page.inputValue('form select >> nth=0'), 'Cologne'); assert.equal(await page.$('legend:has-text("Color")'), null);
  await page.fill('form .two input >> nth=0', 'Test scent'); await page.click('.picks >> text=Citrus'); await page.click('form .main');
  await page.waitForSelector('.cell >> text=Test scent'); assert.ok(await page.$('.side >> text=Citrus'));
  await page.click('nav >> text=Closet'); await page.waitForSelector('text=Renamed on the phone'); assert.equal(await page.$('.cell >> text=Test scent'), null);
});
await step('plans and questions', async () => {
  const ask = async text => { await page.click('nav >> text=Outfits'); await page.fill('.ask input', text); await page.press('.ask input', 'Enter'); };
  await ask('do I own a navy blazer?'); await page.waitForSelector('text=Yes, you own 1 piece like that');
  await page.fill('#search', 'do I have a red gown'); await page.waitForSelector('text=No, nothing like that'); await page.fill('#search', '');
  await ask('what am I missing?'); await page.waitForSelector('.gaps >> text=needs a warm coat');
  await ask('wedding tomorrow'); await page.waitForSelector('text=Dressed for wedding tomorrow'); assert.equal(await page.textContent('.side .on'), 'Formal');
  await ask('pack for 2 days'); await page.waitForSelector('text=Add a place'); assert.equal(await page.$$eval('.trip .cell', c => c.length), 2);
});
if (process.env.LIVE) {
  await step('live weather', async () => {
    await page.click('text=Settings'); await page.fill('[aria-label=City]', 'Chicago'); await page.click('text=Find city'); await page.click('button:has-text("Chicago, Illinois")');
    await page.click('nav >> text=Outfits'); await page.waitForSelector('text=/Feels like -?\\d+/');
  });
  await step('live trip', async () => {
    await page.fill('.ask input', 'pack for 3 days in Paris'); await page.press('.ask input', 'Enter'); await page.waitForSelector('text=3 days in Paris, '); await page.waitForSelector('.trip >> text=/-?\\d+°F/');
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
assert.equal(JSON.parse(readFileSync(path.join(data, 'closet/closet.json'))).items.length, 2);
await app.close();
