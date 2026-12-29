import test from 'node:test';
import assert from 'node:assert/strict';
import { guess, isLabel, parseLabel, parseProduct, parseScent } from '../lib/read.js';
import { suggest, pack, gaps, learn, learned, traits, outfitKey, warmthNeeded } from '../lib/outfits.js';
import { parseCalendar, parseForecast } from '../lib/day.js';
import { occasionFor } from '../lib/events.js';
import { readAsk, readSearch, fits } from '../lib/ask.js';
import { isNewer, releaseNotes } from '../lib/version.js';
import { TYPES, COLORS, OCCASIONS } from '../lib/taxonomy.js';

test('reads clothing details from product titles', () => {
  const cases = {
    "Levi's 511 Slim Fit Men's Jeans - Dark Indigo": { type: 'Jeans', fit: 'Slim', brand: "Levi's", colors: ['Blue'] },
    'Fear of God Essentials Fleece Hoodie Light Heather Gray': { type: 'Hoodie', brand: 'Fear of God', colors: ['Gray'] },
    'Oxford Dress Shirt in White': { type: 'Dress shirt', colors: ['White'] },
    'Floral Midi Dress': { type: 'Dress', pattern: 'Floral' },
    'Off-White striped linen shirt': { type: 'Casual shirt', colors: ['Cream'], pattern: 'Striped', materials: ['Linen'] },
    'Nike Dri-FIT Running Shorts Black': { type: 'Athletic shorts', brand: 'Nike', colors: ['Black'] },
    'Air Jordan 1 Retro High': { type: 'Sneakers', brand: 'Jordan' },
    'Polo Ralph Lauren cable-knit sweater navy': { type: 'Sweater', brand: 'Ralph Lauren', colors: ['Navy'] },
    'Cole Haan Leather Belt Brown': { type: 'Belt', colors: ['Brown'] },
    'IMG_2041.HEIC': {},
  };
  for (const [title, want] of Object.entries(cases)) {
    const got = guess(title);
    for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${title} → ${k}`);
    if (!Object.keys(want).length) assert.deepEqual(got, {});
  }
});

test('reads tags', () => {
  const care = parseLabel('UNIQLO\nM\n100% COTTON\nMADE IN VIETNAM\nMACHINE WASH COLD\nDO NOT BLEACH\nTUMBLE DRY LOW');
  assert.deepEqual(care, { size: 'M', materials: ['Cotton'], care: 'Machine wash cold, Do not bleach, Tumble dry low', brand: 'Uniqlo' });
  const jeans = parseLabel("LEVI'S\n511 SLIM FIT JEANS\nW32 L34\n99% COTTON 1% ELASTANE\n$69.50");
  assert.equal(jeans.size, '32x34'); assert.equal(jeans.type, 'Jeans'); assert.equal(jeans.price, 69.5); assert.deepEqual(jeans.materials, ['Cotton']);
  assert.equal(parseLabel('SIZE: 10.5').size, '10.5');
  assert.deepEqual(parseLabel('SHELL: 80% WOOL\n20% POLYAMIDE').materials, ['Wool', 'Nylon']);
  assert.equal(parseLabel('MACHINE WASH WARM WITH LIKE COLORS\nWARM IRON IF NEEDED').size, undefined);
});

test('reads shop pages, broken ones included', () => {
  const r = parseProduct({
    url: 'https://shop.test/products/navy-chino', title: 'Navy Chino | Shop', meta: { 'og:image': '/a.jpg' },
    jsonld: ['{oops', JSON.stringify({ '@graph': [{ '@type': 'Product', name: 'Slim Chino', color: 'Navy', brand: { name: 'Acme' }, image: ['//cdn.test/x.jpg'], offers: { price: '49.00' } }] })],
  });
  assert.equal(r.photo, 'https://cdn.test/x.jpg');
  assert.deepEqual(r.item, { type: 'Chinos', colors: ['Navy'], fit: 'Slim', brand: 'Acme', name: 'Slim Chino', price: 49, link: 'https://shop.test/products/navy-chino' });
  assert.equal(parseProduct({ url: 'https://x.test/a%zz', title: 'Red Beanie - X', meta: { 'og:image': 'b.png' } }).item.type, 'Beanie');
});

test('reads colognes', () => {
  assert.deepEqual(guess('Dior Sauvage Eau de Toilette 100ml'), { type: 'Cologne', brand: 'Dior', size: '100 ml' });
  assert.deepEqual(guess('Tom Ford Oud Wood EDP 3.4 fl oz'), { type: 'Cologne', brand: 'Tom Ford', scents: ['Woody'], size: '3.4 oz' });
  assert.deepEqual(parseScent('Opens with bergamot and lemon over orange blossom and cedar').scents, ['Citrus', 'Floral', 'Woody']);
  assert.equal(guess('Leather jacket').type, 'Leather jacket');
  const { item, about } = parseProduct({ url: 'https://x.test/p', title: 'Terre', jsonld: [JSON.stringify({ '@type': 'Product', name: 'Terre Eau de Parfum', description: 'Vetiver and pepper, 50 ml' })] });
  assert.equal(item.type, 'Cologne'); assert.deepEqual(parseScent(about), { scents: ['Woody', 'Spicy'], size: '50 ml' });
});

test('tells a tag from words printed on clothes', () => {
  for (const t of ['100% COTTON', 'DO NOT BLEACH', 'NIKE\nL', 'SIZE M\n$25.00']) assert.ok(isLabel(parseLabel(t, [])), t);
  for (const t of ['', 'NIKE\nJust do it', 'L', 'NEW YORK 1987']) assert.ok(!isLabel(parseLabel(t, [])), t);
});

test('only moves to a later version', () => {
  assert.deepEqual(releaseNotes('- One\r\n- Two\n\nInstall it like this.'), ['One', 'Two']); assert.deepEqual(releaseNotes(null), []);
  assert.ok(isNewer('1.0.10', '1.0.9') && isNewer('2.0.0', '1.9.9'));
  for (const v of ['1.0.9', '1.0.8', '0.9.99', 'latest', '1.1', '1.0.10-beta', 'undefined']) assert.ok(!isNewer(v, '1.0.9'), v);
});

let n = 0;
const make = (type, color, more = {}) => { assert.ok(TYPES[type], type); assert.ok(COLORS[color], color); return { id: `${type}-${color}-${n++}`, name: `${color} ${type}`, type, colors: [color], fit: 'Regular', pattern: 'Solid', ...more }; };
const closet = [
  make('T-shirt', 'White'), make('T-shirt', 'Black'), make('T-shirt', 'Red'), make('Dress shirt', 'White'), make('Dress shirt', 'Light blue'), make('Casual shirt', 'Green', { pattern: 'Checked' }),
  make('Sweater', 'Gray'), make('Hoodie', 'Black'), make('Blazer', 'Navy'), make('Suit jacket', 'Navy'), make('Overcoat', 'Beige'), make('Puffer', 'Black'), make('Rain jacket', 'Olive'),
  make('Jeans', 'Blue'), make('Jeans', 'Black'), make('Chinos', 'Beige'), make('Suit pants', 'Navy'), make('Shorts', 'Beige'), make('Athletic shorts', 'Black'), make('Athletic top', 'Blue'),
  make('Sneakers', 'White'), make('Dress shoes', 'Brown'), make('Boots', 'Brown'), make('Running shoes', 'Black'), make('Sandals', 'Brown'),
  make('Belt', 'Brown'), make('Belt', 'Black'), make('Tie', 'Burgundy'), make('Beanie', 'Gray'),
];
const types = o => o.items.map(i => i.type);

test('dresses for the occasion', () => {
  const [formal] = suggest(closet, [], { occasion: 'Formal', tempF: 68 }).outfits;
  for (const t of ['Dress shirt', 'Suit jacket', 'Suit pants', 'Dress shoes', 'Belt', 'Tie']) assert.ok(types(formal).includes(t), `${t} in ${types(formal)}`);
  assert.equal(formal.items.find(i => i.type === 'Belt').colors[0], 'Brown');
  const [gym] = suggest(closet, [], { occasion: 'Athletic', tempF: 70 }).outfits;
  assert.deepEqual(types(gym).sort(), ['Athletic shorts', 'Athletic top', 'Running shoes']);
});

test('dresses for the weather', () => {
  for (const o of suggest(closet, [], { occasion: 'Casual', tempF: 25 }).outfits.slice(0, 4)) {
    assert.ok(types(o).some(t => TYPES[t].slot === 'outer'), types(o).join());
    assert.ok(!types(o).includes('Shorts') && !types(o).includes('Sandals'));
  }
  for (const o of suggest(closet, [], { occasion: 'Casual', tempF: 88 }).outfits.slice(0, 4)) assert.ok(!types(o).some(t => ['outer', 'layer'].includes(TYPES[t].slot)), types(o).join());
  assert.ok(types(suggest(closet, [], { occasion: 'Casual', tempF: 52, rain: true }).outfits[0]).some(t => TYPES[t].wet));
  assert.ok(warmthNeeded(20) > warmthNeeded(60));
});

test('picks a cologne for the weather and occasion', () => {
  const bottle = (id, scents, uses = ['Casual', 'Work', 'Night out']) => ({ id, name: id, type: 'Cologne', scents, uses });
  const all = [...closet, bottle('light', ['Citrus', 'Aquatic']), bottle('rich', ['Spicy', 'Sweet']), bottle('black tie', ['Leather'], ['Formal'])];
  const scent = (ctx, fb = []) => { const [o] = suggest(all, fb, ctx).outfits, found = o.items.filter(i => i.type === 'Cologne'); assert.ok(found.length < 2); return found[0]?.id; };
  assert.equal(scent({ occasion: 'Casual', tempF: 85 }), 'light'); assert.equal(scent({ occasion: 'Casual', tempF: 30 }), 'rich');
  assert.equal(scent({ occasion: 'Night out' }), 'rich'); assert.equal(scent({ occasion: 'Work' }), 'light');
  assert.equal(scent({ occasion: 'Formal', tempF: 85 }), 'black tie'); assert.equal(scent({ occasion: 'Athletic', tempF: 60 }), undefined);
  assert.equal(scent({ occasion: 'Casual', tempF: 85, mustInclude: all.at(-2) }), 'rich');
  assert.ok(suggest(all, [], { occasion: 'Casual', tempF: 85 }).outfits[0].reasons.includes('Citrus scent for warm weather'));
  // The clothes themselves must not change because a cologne was added.
  const looks = list => suggest(list, [], { occasion: 'Casual', tempF: 60 }).outfits.map(o => outfitKey(o.items));
  assert.deepEqual(looks(all), looks(closet));
});

test('every outfit is complete, unique and honors the chosen piece', () => {
  for (const occasion of Object.keys(OCCASIONS)) for (const tempF of [20, 55, 90, undefined]) {
    const { outfits, missing } = suggest(closet, [], { occasion, tempF });
    if (missing.length) { assert.equal(outfits.length, 0); continue; }
    assert.equal(new Set(outfits.map(o => outfitKey(o.items))).size, outfits.length);
    for (const o of outfits) for (const s of ['bottom', 'shoes']) assert.equal(o.items.filter(i => TYPES[i.type].slot === s).length, 1);
  }
  for (const must of closet) {
    const occasion = TYPES[must.type].uses[0];
    const { outfits, missing } = suggest(closet, [], { occasion, tempF: 60, mustInclude: must });
    if (!missing.length) { assert.ok(outfits.length, must.name); for (const o of outfits) assert.ok(o.items.includes(must), `${must.name} for ${occasion}`); }
  }
  assert.deepEqual(suggest([closet[0]], [], { occasion: 'Casual' }).missing, ['bottom', 'shoes']);
});

test('learns from reactions without repeating what was passed on', () => {
  const ctx = { occasion: 'Casual', tempF: 66 };
  const share = (fb, type) => { const os = suggest(closet, fb, ctx).outfits; return os.filter(o => types(o).includes(type)).length / os.length; };
  const passed = suggest(closet, [], ctx).outfits[0];
  const react = (kind, o) => ({ kind, items: o.items.map(i => i.id), traits: traits(o.items, 'Casual'), date: '2020-01-01' });
  assert.ok(!suggest(closet, [react('skip', passed)], ctx).outfits.some(o => outfitKey(o.items) === outfitKey(passed.items)));
  const by = t => closet.find(i => i.type === t);
  const hoodies = [], jeans = closet.filter(i => i.type === 'Jeans');
  for (const j of jeans) for (let k = 0; k < 5; k++) hoodies.push(react('love', { items: [by('Hoodie'), j, by('Sneakers')] }), react('skip', { items: [by('Casual shirt'), by('Chinos'), by('Boots')] }));
  assert.ok(share(hoodies, 'Hoodie') > share([], 'Hoodie'));
  assert.ok(!suggest(closet, hoodies, ctx).outfits.slice(0, 4).some(o => types(o).includes('Casual shirt')));
  const { likes, dislikes } = learned(hoodies, closet);
  assert.ok(likes.some(l => /Hoodie/.test(l.text)) && dislikes.some(l => /Casual shirt/.test(l.text)));
  assert.equal(learn([]).size, 0);
});

test('avoids what was just worn', () => {
  const ctx = { occasion: 'Casual', tempF: 66, today: new Date('2026-05-02T09:00:00') };
  const [a] = suggest(closet, [], ctx).outfits;
  const worn = [{ kind: 'wear', date: '2026-05-01T09:00:00', items: a.items.map(i => i.id), traits: [] }];
  assert.notEqual(outfitKey(suggest(closet, worn, ctx).outfits[0].items), outfitKey(a.items));
});

test('stays quick with a big closet', () => {
  const big = Array.from({ length: 15 }, () => closet.map(i => ({ ...i, id: `b${n++}` }))).flat();
  const t = performance.now();
  assert.equal(suggest(big, [{ kind: 'love', items: [], traits: ['type:Jeans', 'color:Black'], date: '2020-01-01' }], { occasion: 'Casual', tempF: 50 }).outfits.length, 8);
  const ms = performance.now() - t; assert.ok(ms < 4000, `${ms} ms`); console.log(`${big.length} pieces: ${Math.round(ms)} ms`);
});

test('expands calendars', () => {
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0',
    'BEGIN:VEVENT', 'UID:1', 'DTSTART:20200106T140000Z', 'DTEND:20200106T150000Z', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Gym', 'EXDATE:20260504T140000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:2', 'DTSTART;VALUE=DATE:20260512', 'DTEND;VALUE=DATE:20260513', "SUMMARY:Sam's wedding", 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:1', 'RECURRENCE-ID:20260518T140000Z', 'DTSTART:20260518T140000Z', 'DTEND:20260518T150000Z', 'STATUS:CANCELLED', 'SUMMARY:Gym', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const got = parseCalendar(ics, new Date(2026, 4, 3), new Date(2026, 4, 20));
  assert.deepEqual(got.map(e => [e.title, e.allDay]), [['Gym', false], ["Sam's wedding", true]]);
  assert.equal(parseCalendar(ics, new Date(2026, 4, 13), new Date(2026, 4, 14)).length, 0);
  assert.equal(occasionFor(got[0]), 'Athletic'); assert.equal(occasionFor(got[1]), 'Formal');
  assert.equal(occasionFor({ title: 'Gym' }, { gym: 'Lounge' }), 'Lounge'); assert.equal(occasionFor({ title: 'Xyzzy' }), null);
  assert.equal(occasionFor({ title: 'Work from home' }), 'Lounge');
});

test('groups the forecast by day', () => {
  const d = parseForecast({ hourly: { time: ['2026-12-25T23:00', '2026-12-26T00:00'], apparent_temperature: [22.3, 22.6], temperature_2m: [30, 31], precipitation_probability: [0, null], weather_code: [0, 3] } });
  assert.deepEqual(d['2026-12-26'], [{ hour: 0, feels: 22.6, temp: 31, rain: 0, code: 3 }]);
});

test('reads plans, trips and questions', () => {
  const now = new Date(2026, 11, 29, 9), ask = t => readAsk(t, {}, now); // a Tuesday
  const { plan } = ask('dinner tonight');
  assert.deepEqual([plan.date, plan.occasion, new Date(plan.start).getHours()], ['2026-12-29', 'Night out', 18]);
  assert.deepEqual([ask('wedding on Saturday').plan.date, ask('wedding on Saturday').plan.occasion], ['2027-01-02', 'Formal']);
  assert.equal(new Date(ask('interview tomorrow at 10am').plan.start).getHours(), 10);
  assert.equal(ask('xyzzy').plan.occasion, null);
  assert.deepEqual(ask('pack for 5 days in Paris').trip, { days: 5, city: 'Paris', start: null, occasion: 'Casual' });
  assert.deepEqual(ask('5 day trip to New York for work from Jan 4').trip, { days: 5, city: 'New York', start: '2027-01-04', occasion: 'Work' });
  assert.deepEqual(ask('a weekend in Rio de Janeiro').trip, { days: 3, city: 'Rio de Janeiro', start: null, occasion: 'Casual' });
  assert.equal(ask('4 nights in Tokyo').trip.days, 5); assert.equal(ask('pack 90 days').trip.days, 14); assert.equal(ask('What to pack for Paris in March').trip.city, 'Paris');
  assert.ok(ask('what am I missing?').gaps); assert.ok(ask('what should I buy').gaps);
  assert.equal(ask('do I own white sneakers?').search, 'do I own white sneakers?');
  assert.deepEqual(readSearch('Do I own any white sneakers?'), { asked: true, words: ['white', 'sneaker'] });
  assert.ok(fits('black puffer outerwear', readSearch('do I have a black jacket?'))); assert.ok(!fits('black puffer outerwear', readSearch('black jacket')));
  assert.deepEqual(readSearch('white sneakers'), { asked: false, words: ['white', 'sneakers'] });
});

test('packs light', () => {
  const days = Array.from({ length: 5 }, () => ({ occasion: 'Casual', tempF: 60 })), { days: plans, bag } = pack(closet, [], days);
  assert.equal(new Set(plans.map(o => outfitKey(o.items))).size, 5);
  const count = slot => closet.filter(i => bag.has(i.id) && TYPES[i.type].slot === slot).length;
  assert.ok(count('shoes') <= 2 && count('bottom') <= 3, `${count('shoes')} shoes, ${count('bottom')} bottoms`);
  const separate = new Set(suggest(closet, [], { occasion: 'Casual', tempF: 60 }, 5).outfits.flatMap(o => o.items.map(i => i.id)));
  assert.ok(bag.size <= separate.size, `${bag.size} packed, ${separate.size} without packing light`);
  assert.deepEqual(pack([], [], days).missing[0].slots, ['top', 'bottom', 'shoes']);
});

test('finds gaps', () => {
  const few = closet.filter(i => ['White T-shirt', 'Blue Jeans', 'White Sneakers', 'Navy Blazer'].includes(i.name)), g = gaps(few, []);
  assert.deepEqual(g.occasions.find(o => o.occasion === 'Formal').slots, ['top', 'bottom', 'shoes']); assert.ok(!g.occasions.some(o => o.occasion === 'Casual'));
  assert.ok(g.warm && g.rain && g.adds.length); assert.ok(!g.adds.some(a => few.some(i => i.name === a.name)));
  const all = gaps(closet, []); assert.ok(!all.warm && !all.rain); assert.deepEqual(all.occasions, []);
  const big = Array.from({ length: 10 }, () => closet.map(i => ({ ...i, id: `g${n++}` }))).flat(), t = performance.now();
  gaps(big, []); const ms = performance.now() - t; assert.ok(ms < 3000, `${ms} ms`); console.log(`gaps in ${big.length} pieces: ${Math.round(ms)} ms`);
});
