import { h, call, toast, onPhone, onChange, newId } from './dom.js';
import { openPhoto, shrink, cutOut, lookAt, readColors, forSaving, readTag } from './photo.js';
import { TYPES, CATEGORIES, COLORS, PATTERNS, FITS, MATERIALS, SCENTS, OCCASIONS, typeOf } from '../lib/taxonomy.js';
import { guess, isLabel, parseLabel, parseProduct, parseScent } from '../lib/read.js';
import { suggest, pack, gaps, traits, learned, outfitKey, RULES } from '../lib/outfits.js';
import { occasionFor } from '../lib/events.js';
import { readAsk, readSearch, fits, dayKey } from '../lib/ask.js';

const $ = id => document.getElementById(id);
let db, update;
const byId = id => db.items.find(i => i.id === id);
const ownBrands = () => [...new Set(db.items.map(i => i.brand).filter(Boolean))];
const save = (name, ...args) => call(name, ...args).catch(e => { toast(`Not saved. ${e.message}`); refresh(); });
const load = async () => { db = await call('load'); if (!onPhone) update = await call('updateInfo'); };
const refresh = async () => { await load(); if (location.hash !== '#/edit' && !document.activeElement?.matches('main input')) render(); };
const wears = item => db.feedback.filter(f => f.kind === 'wear' && f.items.includes(item.id)).length;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const photo = (item, alt = item.name) => item.photo ? h('img', { src: `../photos/${item.photo}`, alt, loading: 'lazy' }) : h('span', { className: 'nophoto' }, item.name);
const go = hash => { location.hash = hash; };
const money = n => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

// ---------- Closet ----------

const isCologne = i => i.type === 'Cologne';
const FACETS = {
  Category: i => [CATEGORIES[typeOf(i).slot]], Type: i => [i.type], Color: i => i.colors, Size: i => [i.size], Use: i => i.uses, Brand: i => [i.brand],
  Material: i => i.materials, Pattern: i => [i.pattern], Fit: i => [i.fit], Tag: i => i.tags,
};
const SORTS = {
  'Newest': (a, b) => b.added.localeCompare(a.added), 'Most worn': (a, b) => wears(b) - wears(a), 'Least worn': (a, b) => wears(a) - wears(b),
  'Brand': (a, b) => (a.brand ?? '~').localeCompare(b.brand ?? '~'), 'Price (high to low)': (a, b) => (b.price ?? -1) - (a.price ?? -1),
};
const { Size, Use, Brand, Tag } = FACETS;
const shelf = (hash, title, word, facets, has) => ({ hash, title, word, facets, has, sort: 'Newest', filters: {}, open: new Set([Object.keys(facets)[0]]), favorites: false });
const clothes = shelf('#/closet', 'Closet', 'piece', FACETS, i => !isCologne(i));
const colognes = shelf('#/cologne', 'Cologne', 'cologne', { Scent: i => i.scents, Use, Brand, Size, Tag }, isCologne);
const shelfOf = item => isCologne(item) ? colognes : clothes;
let view = clothes;
const facet = (name, item) => (view.facets[name](item) ?? []).filter(Boolean);
const matches = (item, except) => {
  if (view.favorites && !item.favorite) return false;
  const search = readSearch($('search').value);
  if (search.words.length) {
    const text = [item.name, item.notes, ...Object.keys(view.facets).flatMap(f => facet(f, item))].join(' ').toLowerCase();
    if (!fits(text, search)) return false;
  }
  return Object.entries(view.filters).every(([name, set]) => name === except || !set.size || facet(name, item).some(v => set.has(v)));
};
const only = (name, value) => { view.filters = { [name]: new Set([value]) }; view.open.add(name); view.favorites = false; $('search').value = ''; if (location.hash === view.hash) render(); else go(view.hash); };
const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL'];
const bySize = (a, b) => (SIZES.indexOf(a) - SIZES.indexOf(b)) || a.localeCompare(b, undefined, { numeric: true });

function intro(title, text, right) { return h('div', { className: 'intro' }, h('h1', {}, title), h('p', {}, text), h('div', {}, right)); }

function closetPage(which) {
  if (view !== which) $('search').value = '';
  view = which;
  const all = db.items.filter(view.has), items = all.filter(i => matches(i)).sort(SORTS[view.sort]);
  const picked = Object.entries(view.filters).flatMap(([, s]) => [...s]);
  const top = name => {
    const n = {}; all.forEach(i => facet(name, i).forEach(v => { n[v] = (n[v] ?? 0) + 1; }));
    return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 3).flatMap((v, i, list) => [i ? (i === list.length - 1 ? ' and ' : ', ') : '', h('button', { className: 'link', onclick: () => only(name, v) }, v)]);
  };
  const filtered = picked.length || view.favorites || $('search').value.trim();
  const clear = () => { view.filters = {}; view.favorites = false; $('search').value = ''; render(); };
  const question = readSearch($('search').value), asked = question.asked && question.words.length > 0;
  const summary = !all.length ? `Nothing here yet. Add ${view === colognes ? 'photos of your bottles' : 'photos of your clothes, their tags,'} or links to where you bought them.`
    : filtered ? [asked ? items.length ? `Yes, you own ${plural(items.length, view.word)} like that. ` : 'No, nothing like that in here. ' : `${plural(items.length, view.word)} of ${all.length}. `, h('button', { className: 'link', onclick: clear }, 'Show everything')]
      : [view === clothes ? ['Mostly ', top('Type'), ' in ', top('Color')] : top('Scent').length ? ['Mostly ', top('Scent')] : 'Add scents to sort these and match them to the weather', top('Brand').length ? ['. Brands include ', top('Brand')] : '', '.'];
  const group = name => {
    const n = new Map(); all.filter(i => matches(i, name)).forEach(i => facet(name, i).forEach(v => n.set(v, (n.get(v) ?? 0) + 1)));
    const set = view.filters[name] ??= new Set();
    set.forEach(v => { if (!n.has(v)) n.set(v, 0); });
    if (!n.size) return null;
    const order = name === 'Category' ? Object.values(CATEGORIES) : null;
    const values = [...n.keys()].sort(name === 'Size' ? bySize : order ? (a, b) => order.indexOf(a) - order.indexOf(b) : (a, b) => n.get(b) - n.get(a) || a.localeCompare(b));
    const open = view.open.has(name);
    return h('li', {}, h('button', { 'aria-expanded': String(open), onclick: () => { open ? view.open.delete(name) : view.open.add(name); render(); } }, name, !open && set.size ? h('span', { className: 'count' }, String(set.size)) : null),
      open && h('ul', {}, values.map(v => h('li', {}, h('button', { className: set.has(v) ? 'on' : '', 'aria-pressed': String(set.has(v)), onclick: () => { set.has(v) ? set.delete(v) : set.add(v); render(); } },
        name === 'Color' && swatch(v), v, h('span', { className: 'count' }, String(n.get(v))))))));
  };
  return h('div', { className: 'page' },
    intro(picked.length === 1 ? picked[0] : view.title, summary, plural(items.length, 'item')),
    h('aside', { className: 'side', 'aria-label': 'Sort and filter' },
      h('ul', {}, Object.keys(SORTS).map(s => h('li', {}, h('button', { className: s === view.sort ? 'on' : '', 'aria-pressed': String(s === view.sort), onclick: () => { view.sort = s; render(); } }, s)))),
      h('ul', {}, Object.keys(view.facets).map(group), all.some(i => i.favorite) && h('li', {}, h('button', { className: view.favorites ? 'on' : '', 'aria-pressed': String(view.favorites), onclick: () => { view.favorites = !view.favorites; render(); } }, 'Favorites')))),
    h('div', { className: 'grid' }, items.length ? items.map(i => h('button', { className: 'cell', onclick: () => go(`#/item/${i.id}`) },
      h('span', { className: 'head' }, h('span', {}, i.size || '–'), h('span', {}, [i.brand && !i.name.toLowerCase().includes(i.brand.toLowerCase()) ? i.brand : '', i.name].filter(Boolean).join(' ')), h('span', {}, wears(i) ? `${wears(i)}×` : i.favorite ? '♥' : '')), photo(i, '')))
      : h('div', { className: 'empty' }, all.length ? `No ${view.word}s match.` : [h('p', {}, view === colognes ? 'No cologne yet.' : 'Your closet is empty.'), h('button', { className: 'btn main', onclick: () => go(addLink()) }, view === colognes ? 'Add cologne' : 'Add clothes')])));
}
const addLink = () => ['#/cologne', '#/add/cologne'].includes(location.hash) ? '#/add/cologne' : '#/add';
const swatch = c => { const s = h('span', { className: 'chip' }); s.style.background = COLORS[c]?.hex; return s; };

function itemPage(id) {
  const i = byId(id);
  if (!i) return h('div', { className: 'page' }, intro('Not found', 'This piece is no longer in your closet.'));
  view = shelfOf(i);
  const tag = (name, values) => values?.filter(Boolean).length ? [h('dt', {}, name), h('dd', {}, values.filter(Boolean).map(v => h('button', { className: 'link', onclick: () => only(name, v) }, v)))] : null;
  const n = wears(i);
  const remove = h('button', { onclick: () => { remove.replaceWith(h('span', { className: 'row' }, 'Delete for good?', h('button', { className: 'link', onclick: async () => {
    try { await call('removeItem', i.id); } catch (e) { return toast(e.message); } db.items = db.items.filter(x => x.id !== i.id); go(view.hash); toast(`Deleted ${i.name}`);
  } }, 'Yes, delete'), h('button', { onclick: () => render() }, 'Keep it'))); } }, 'Delete');
  return h('div', { className: 'page' }, h('article', { className: 'item' },
    h('div', { className: 'stage' }, photo(i)),
    h('div', { className: 'facts' },
      i.brand && h('button', { onclick: () => only('Brand', i.brand) }, i.brand), h('h1', {}, i.name),
      h('div', { className: 'row' }, h('button', { className: 'btn main', onclick: () => { day.must = i.id; const uses = i.uses?.length ? i.uses : typeOf(i).uses; if (uses.length && !uses.includes(day.occasion)) { day.occasion = uses[0]; day.event = null; } go('#/today'); } }, 'Build an outfit around this'),
        h('button', { className: 'btn', 'aria-pressed': String(!!i.favorite), onclick: () => { i.favorite = !i.favorite; save('putItem', i); render(); } }, i.favorite ? '♥ Favorite' : 'Favorite')),
      h('dl', {}, tag(...(isCologne(i) ? ['Scent', i.scents] : ['Type', [i.type]])), tag('Color', i.colors), tag('Size', [i.size]), tag('Use', i.uses), tag('Material', i.materials), tag('Pattern', [i.pattern]), tag('Fit', [i.fit]), tag('Tag', i.tags),
        i.care && [h('dt', {}, 'Care'), h('dd', {}, i.care)], i.notes && [h('dt', {}, 'Notes'), h('dd', {}, i.notes)],
        i.price && [h('dt', {}, 'Price'), h('dd', {}, n ? `${money(i.price)}, or ${money(+(i.price / n).toFixed(2))} per wear` : money(i.price))],
        h('dt', {}, 'Worn'), h('dd', {}, n ? plural(n, 'time') : 'Not yet'), i.link && [h('dt', {}, 'Link'), h('dd', {}, h('a', { href: i.link, target: '_blank' }, new URL(i.link).hostname.replace('www.', '')))]),
      i.tagPhoto && h('img', { src: `../photos/${i.tagPhoto}`, alt: 'Photo of the tag', width: 180 }),
      h('div', { className: 'row' }, h('button', { onclick: () => { queue = [{ id: i.id, fields: structuredClone(i), photo: i.photo && { src: `../photos/${i.photo}` }, tag: i.tagPhoto && { src: `../photos/${i.tagPhoto}` } }]; go('#/edit'); } }, 'Edit'), remove))));
}

// ---------- Adding and editing ----------

let queue = [], total = 0;
const blank = type => ({ name: '', brand: '', type: type ?? '', colors: [], size: '', uses: [], materials: [], scents: [], pattern: 'Solid', fit: 'Regular', tags: [], notes: '' });
const merge = (fields, found) => {
  for (const [k, v] of Object.entries(found)) if (!fields[k]?.length || (k === 'pattern' && fields[k] === 'Solid') || (k === 'fit' && fields[k] === 'Regular')) fields[k] = v;
  if (fields.type && !fields.uses.length) fields.uses = [...(TYPES[fields.type]?.uses ?? [])];
};
const show = async c => { const blob = await new Promise(r => c.toBlob(r, 'image/png')); return URL.createObjectURL(blob); };

async function setPhoto(draft, bytes, setColors = true) {
  const full = shrink(await openPhoto(bytes)), cut = await cutOut(full).catch(e => { console.error(e); return null; });
  draft.photo = { full, cut, use: cut ?? full, src: await show(cut ?? full) };
  if (setColors) draft.fields.colors = readColors(cut ?? full, !!cut);
  // A file name, tag, link or person has already said what it is, so only fill a gap. Without a guess you pick the type yourself.
  if (!draft.fields.type) try { merge(draft.fields, await lookAt(full)); draft.guessed = true; } catch (e) { console.error(e); }
}
async function setTag(draft, bytes, onlyLabels) {
  const img = shrink(await openPhoto(bytes), 1600), found = parseLabel(await readTag(img), ownBrands());
  if (onlyLabels && !isLabel(found)) return null;
  draft.tag = { use: img, src: await show(img) };
  merge(draft.fields, found);
  return Object.keys(found);
}
async function fromPhotos(files, asTag, type) {
  const failed = [];
  for (const [n, f] of files.entries()) {
    status(files.length > 1 ? `Reading photo ${n + 1} of ${files.length}…` : 'Reading the photo…');
    const draft = { fields: blank(type) };
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (asTag) { if (!(await setTag(draft, bytes)).length) draft.note = "No details could be read from that tag. A closer, sharper photo helps, or fill them in here."; }
      else {
        merge(draft.fields, guess(f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), ownBrands()));
        await setPhoto(draft, bytes);
      }
      queue.push(draft);
    } catch (e) { failed.push(f.name); console.error(e); }
  }
  status('');
  if (failed.length) toast(`Couldn't open ${failed.join(', ')}`);
  if (queue.length) { total = queue.length; go('#/edit'); }
}
async function fromLink(link, type) {
  status('Opening the page…');
  try {
    const page = await call('readPage', link.trim()), product = parseProduct(page, ownBrands());
    const draft = { fields: blank(type) };
    merge(draft.fields, product.item);
    if (isCologne(draft.fields)) merge(draft.fields, parseScent(product.about));
    status('Getting the photo…');
    try { await setPhoto(draft, await call('fetchPhoto', product.photo, page.url), !draft.fields.colors.length); } catch (e) { draft.note = e.message; }
    queue = [draft]; total = 1; go('#/edit');
  } catch (e) { status(e.message, true); }
}
const status = (text, bad) => { const el = $('status'); if (el) { el.textContent = text; el.className = bad ? 'error' : 'busy'; } document.querySelectorAll('.ways .btn').forEach(b => { b.disabled = !!text && !bad; }); };
const filePick = (label, multiple, use, extra) => { const input = h('input', { type: 'file', accept: onPhone ? 'image/*' : 'image/*,.heic,.heif', multiple, ...extra, onchange: () => { const files = [...input.files]; input.value = ''; if (files.length) use(files); } }); return h('label', { className: 'btn' }, label, input); };

// One button for clothes and tags: the camera opens, and the words in the photo tell which it is.
// It is made once, because an iPhone loses the photo if the button is replaced while the camera is open.
const scanBtn = onPhone && filePick('Scan', false, scan, { capture: 'environment' });
async function scan([file]) {
  const input = scanBtn.querySelector('input'), open = () => location.hash === '#/edit' ? queue[0] : undefined;
  scanBtn.firstChild.textContent = 'Reading…'; scanBtn.classList.add('wait'); input.disabled = true;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()), draft = { fields: blank() }, found = await setTag(draft, bytes, true), now = open();
    // A scan on the check screen fills in what that piece still lacks. Anything else is another piece.
    if (now && found && !now.tag) { now.tag = draft.tag; merge(now.fields, draft.fields); toast('Read the tag'); render(); return; }
    if (now && !found && !now.photo) { await setPhoto(now, bytes, !now.fields.colors.length); render(); return; }
    if (!found) await setPhoto(draft, bytes);
    if (open()) { queue.push(draft); total++; toast('Added to the pieces to check'); } else { queue = [draft]; total = 1; go('#/edit'); }
  } catch (e) { console.error(e); toast(e.message); } finally { scanBtn.firstChild.textContent = 'Scan'; scanBtn.classList.remove('wait'); input.disabled = false; }
}

function addPage(kind) {
  const type = kind === 'cologne' ? 'Cologne' : undefined;
  const link = h('input', { className: 'line', type: 'url', placeholder: 'https://', 'aria-label': 'Product link', required: true });
  const ways = h('div', { className: 'ways' },
    type ? h('section', {}, h('h2', {}, 'Photos of bottles'), h('p', {}, 'Stand each bottle against a plain wall so the background can be removed.'), filePick(onPhone ? 'Take or choose photos' : 'Choose photos', true, f => fromPhotos(f, false, type)))
    : [h('section', {}, h('h2', {}, 'Photos of clothes'), h('p', {}, onPhone ? 'Take one now or choose a batch from your library. The type, color, use and pattern are filled in for you to check. Lay each piece flat or hang it against a plain wall so the background can be removed.' : 'Choose one or a whole batch, or drag them here. The type, color, use and pattern are filled in for you to check. Lay each piece flat or hang it against a plain wall so the background can be removed.'), filePick(onPhone ? 'Take or choose photos' : 'Choose photos', true, f => fromPhotos(f))),
    h('section', {}, h('h2', {}, 'Photo of a tag'), h('p', {}, 'Size, fabric, brand and care are read from the label. You can add a photo of the piece on the next screen.'), filePick(onPhone ? 'Take a photo of the tag' : 'Choose a tag photo', false, f => fromPhotos(f, true)))],
    h('section', {}, h('h2', {}, 'Link'), h('p', {}, `Paste the product page from the shop. The photo, name, brand and ${type ? 'scent' : 'color'} come with it.`),
      h('form', { onsubmit: e => { e.preventDefault(); fromLink(link.value, type); }, noValidate: true }, link, h('button', { className: 'btn' }, 'Get details'))));
  ways.addEventListener('dragover', e => { e.preventDefault(); ways.classList.add('over'); });
  ways.addEventListener('dragleave', () => ways.classList.remove('over'));
  ways.addEventListener('drop', e => { e.preventDefault(); ways.classList.remove('over'); const files = [...e.dataTransfer.files]; if (files.length) fromPhotos(files, false, type); });
  return h('div', { className: 'page' }, intro(type ? 'Add cologne' : 'Add clothes', [onPhone ? 'Photos go straight to your Mac over Wi-Fi. ' : 'Everything stays on this computer. ', h('button', { className: 'link', onclick: () => go(type ? '#/add' : '#/add/cologne') }, type ? 'Add clothes instead' : 'Add cologne instead')], h('span', { id: 'status', className: 'busy', role: 'status' })), ways);
}

function editPage() {
  const draft = queue[0];
  if (!draft) { go('#/add'); return h('div'); }
  const f = draft.fields, scented = isCologne(f), named = () => (scented ? [f.brand, f.type] : [f.colors[0], f.type]).filter(Boolean).join(' ');
  view = shelfOf(f);
  const again = () => { const y = scrollY; render(); scrollTo(0, y); };
  const text = (key, label, extra = {}) => h('label', { className: 'field' }, h('span', {}, label), h('input', { value: f[key] ?? '', oninput: e => { f[key] = e.target.value; }, ...extra }));
  const select = (key, label, options, change) => h('label', { className: 'field' }, h('span', {}, label), h('select', { onchange: e => { f[key] = e.target.value; change?.(); } }, options));
  const picks = (key, label, options, mark) => h('fieldset', { className: 'field' }, h('legend', {}, label), h('div', { className: 'picks' }, options.map(o => h('button', { type: 'button', 'aria-pressed': String((f[key] ?? []).includes(o)), onclick: e => {
    const set = new Set(f[key] ?? []); set.has(o) ? set.delete(o) : set.add(o); f[key] = [...set]; e.currentTarget.setAttribute('aria-pressed', String(set.has(o))); } }, mark?.(o), o))));
  const next = () => { queue.shift(); if (queue.length) { again(); scrollTo(0, 0); } else { go(shelfOf(f).hash); } };
  const submit = async e => {
    e.preventDefault();
    if (!f.type) { toast('Choose a type so outfits can use this piece'); e.target.querySelector('select').focus(); return; }
    const button = e.target.querySelector('.main'); button.disabled = true;
    try {
      const old = draft.id && byId(draft.id), item = { ...f, id: draft.id ?? newId(), added: old?.added ?? new Date().toISOString() };
      for (const [key, pic] of [['photo', draft.photo], ['tagPhoto', draft.tag]]) if (pic?.use) item[key] = await call('savePhoto', await forSaving(pic.use, pic.use === pic.cut));
      if (scented) Object.assign(item, { colors: [], materials: [], pattern: undefined, fit: undefined }); else item.scents = [];
      item.name = (f.name || named()).trim();
      item.brand = f.brand?.trim(); item.size = f.size?.trim();
      item.price = parseFloat(f.price) > 0 ? parseFloat(f.price) : undefined;
      item.tags = [...new Set((typeof f.tags === 'string' ? f.tags.split(',') : f.tags ?? []).map(t => t.trim()).filter(Boolean))];
      await call('putItem', item);
      db = await call('load'); shownFor = null;
      toast(old ? 'Saved' : `Added ${item.name}`);
      next();
    } catch (err) { toast(`Not saved. ${err.message}`); button.disabled = false; }
  };
  const work = async (el, label, job) => { el.firstChild.textContent = label; try { await job(); } catch (e) { toast(e.message); } again(); };
  const tagBtn = filePick(draft.tag ? 'Read another tag' : 'Read a tag photo', false, ([file]) => work(tagBtn, 'Reading…', async () => { const found = await setTag(draft, new Uint8Array(await file.arrayBuffer())); toast(found.length ? `Read from the tag: ${found.map(k => k === 'materials' ? 'material' : k).join(', ')}` : 'No details could be read. Try a closer, sharper photo.'); }));
  const picBtn = filePick(draft.photo ? 'Replace photo' : scented ? 'Add a photo' : 'Add a photo of the piece', false, ([file]) => work(picBtn, 'Reading…', async () => setPhoto(draft, new Uint8Array(await file.arrayBuffer()), !f.colors.length)));
  const p = draft.photo;
  const slots = Object.entries(CATEGORIES).map(([slot, label]) => h('optgroup', { label }, Object.keys(TYPES).filter(t => TYPES[t].slot === slot).map(t => h('option', { value: t, selected: t === f.type }, t))));
  const plain = (options, key) => options.map(o => h('option', { value: o, selected: o === f[key] }, o));
  const n = total - queue.length + 1;
  return h('div', { className: 'page' }, h('article', { className: 'item' },
    h('div', { className: 'stage' }, p ? h('img', { src: p.src, alt: 'Photo of the piece' }) : draft.tag ? h('img', { src: draft.tag.src, alt: 'Photo of the tag' }) : h('span', { className: 'quiet' }, 'No photo yet'),
      h('div', { className: 'row tools' }, p?.cut && h('button', { type: 'button', onclick: async () => { p.use = p.use === p.cut ? p.full : p.cut; p.src = await show(p.use); again(); } }, p.use === p.cut ? 'Keep background' : 'Remove background'), picBtn, !scented && tagBtn)),
    h('div', { className: 'facts' }, h('form', { onsubmit: submit },
      h('div', { className: 'row' }, h('h2', {}, draft.id ? 'Edit' : `New ${view.word}${total > 1 ? `, ${n} of ${total}` : ''}`)), draft.note && h('p', { className: 'error' }, draft.note), draft.guessed && h('p', { className: 'quiet' }, 'Filled in from the photo. Check the type, use and pattern before you save.'),
      select('type', 'Type', [h('option', { value: '', selected: !f.type }, 'Choose…'), slots], () => { f.uses = [...TYPES[f.type]?.uses ?? []]; again(); }),
      scented ? picks('scents', 'Scent', Object.keys(SCENTS)) : picks('colors', 'Color', Object.keys(COLORS), swatch),
      h('div', { className: 'two' }, text('name', 'Name', { placeholder: named() }), text('brand', 'Brand', { list: 'brands' })), h('datalist', { id: 'brands' }, ownBrands().map(b => h('option', { value: b }))),
      h('div', { className: 'two' }, text('size', 'Size', scented ? { placeholder: '100 ml' } : {}), text('price', 'Price', { inputmode: 'decimal' })),
      picks('uses', 'Use', Object.keys(OCCASIONS)),
      !scented && h('div', { className: 'two' }, select('fit', 'Fit', plain(FITS, 'fit')), select('pattern', 'Pattern', plain(PATTERNS, 'pattern'))),
      !scented && picks('materials', 'Material', MATERIALS),
      h('label', { className: 'field' }, h('span', {}, 'Your own tags, separated by commas'), h('input', { value: Array.isArray(f.tags) ? f.tags.join(', ') : f.tags, placeholder: 'vintage, gift, summer', oninput: e => { f.tags = e.target.value; } })),
      text('notes', 'Notes'),
      h('div', { className: 'row' }, h('button', { className: 'btn main' }, draft.id ? 'Save changes' : 'Add to closet'), h('button', { type: 'button', onclick: next }, draft.id ? 'Cancel' : total > 1 ? 'Skip this one' : 'Discard'))))));
}

// ---------- Today ----------

const day = { date: dayKey(), occasion: null, event: null, must: null, plan: null, skip: new Set(), known: dayKey() };
const world = { weather: null, weatherError: '', events: [], calendarErrors: [], at: 0, loading: false };
const dateOf = key => new Date(`${key}T12:00:00`);
const temp = f => db.settings.units === 'C' ? `${Math.round((f - 32) * 5 / 9)}°C` : `${Math.round(f)}°F`;

const feelsLike = w => temp(w.low) === temp(w.high) ? temp(w.high) : `${temp(w.low)} to ${temp(w.high)}`;

async function refreshWorld(force) {
  if (world.loading || (!force && Date.now() - world.at < 30 * 60e3)) return;
  world.loading = true;
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from); to.setDate(to.getDate() + 7);
  const { city } = db.settings;
  await Promise.all([
    city ? call('forecast', city).then(w => { world.weather = w; world.weatherError = ''; }, () => { world.weatherError = "The forecast couldn't be loaded, so outfits aren't matched to the weather."; }) : (world.weather = null, world.weatherError = ''),
    call('events', from.toISOString(), to.toISOString()).then(r => { world.events = r.events; world.calendarErrors = r.errors; }, e => { world.calendarErrors = [e.message]; }),
  ]);
  world.at = Date.now(); world.loading = false;
  if (location.hash === '#/today') render();
}
const eventsOn = key => { const a = new Date(`${key}T00:00:00`), b = new Date(a); b.setDate(b.getDate() + 1); return world.events.filter(e => new Date(e.start) < b && (new Date(e.end) > a || new Date(e.start) >= a)); };
const eventId = e => e.start + e.title;

function weatherFor(key, event, forecast = world.weather) {
  const hours = forecast?.[key];
  if (!hours?.length) return null;
  const now = key === dayKey() ? new Date().getHours() : 0;
  let from = Math.max(8, Math.min(now, 20)), to = 21;
  if (event && !event.allDay) { from = dayKey(new Date(event.start)) === key ? new Date(event.start).getHours() : 0; to = dayKey(new Date(event.end)) === key ? new Date(event.end).getHours() : 23; }
  let span = hours.filter(x => x.hour >= from && x.hour <= to);
  if (!span.length) span = hours;
  const feels = span.map(x => x.feels), low = Math.min(...feels), high = Math.max(...feels), rain = Math.max(...span.map(x => x.rain));
  return { tempF: 0.6 * feels.reduce((a, b) => a + b) / feels.length + 0.4 * low, low, high, rain, sunny: span.filter(x => x.code <= 1 && x.hour > 7 && x.hour < 18).length > span.length / 2 };
}

function react(kind, items, occasion, date = new Date().toISOString()) {
  const f = { id: newId(), kind, date, occasion, items: items.map(i => i.id), traits: traits(items, occasion) };
  db.feedback.push(f); save('addFeedback', f); return f;
}
const undo = f => { db.feedback = db.feedback.filter(x => x.id !== f.id); save('removeFeedback', f.id); render(); };

function outfitCell(o, occasion, label, right, acts = true) {
  const order = ['outer', 'layer', 'top', 'full', 'bottom', 'shoes'], core = o.items.filter(i => typeOf(i).slot !== 'accessory').sort((a, b) => order.indexOf(typeOf(a).slot) - order.indexOf(typeOf(b).slot));
  const extras = o.items.filter(i => typeOf(i).slot === 'accessory'), same = f => f.items.slice().sort().join() === o.items.map(i => i.id).sort().join();
  const loved = db.feedback.find(f => f.kind === 'love' && same(f)), worn = db.feedback.find(f => f.kind === 'wear' && same(f) && f.date.startsWith(day.date));
  const pic = (i, cls) => h('button', { className: cls, title: i.name, onclick: () => go(`#/item/${i.id}`) }, photo(i));
  return h('article', { className: 'cell' },
    h('div', { className: 'head' }, h('span', {}, label), h('span', {}, o.items.map(i => i.name).join(', ')), h('span', {}, right)),
    h('div', { className: 'look' }, core.map((i, n) => pic(i, n === core.length - 1 && core.length % 2 ? 'wide' : ''))),
    extras.length > 0 && h('div', { className: 'extras' }, extras.map(i => pic(i))),
    o.reasons && h('ul', { className: 'why' }, o.reasons.map(r => h('li', {}, r))),
    acts && h('div', { className: 'acts' },
      h('button', { className: worn ? 'on' : '', 'aria-pressed': String(!!worn), onclick: () => { if (worn) return undo(worn); const f = react('wear', o.items, occasion, `${day.date}T${new Date().toTimeString().slice(0, 8)}`); toast(day.date === dayKey() ? 'Logged as worn today' : 'Planned and logged for that day', () => undo(f)); render(); } }, worn ? 'Wearing' : 'Wear'),
      h('button', { className: loved ? 'on' : '', 'aria-pressed': String(!!loved), onclick: () => { if (loved) return undo(loved); react('love', o.items, occasion); toast('Saved. More like this from now on.'); render(); } }, loved ? '♥ Loved' : 'Love'),
      h('button', { onclick: () => { if (loved) undo(loved); const f = react('skip', o.items, occasion); shownFor = null; toast("Got it. You won't see that one again.", () => { shownFor = null; undo(f); }); render(); } }, 'Not for me')));
}

// Reacting to one outfit must not reshuffle the others, so a set stays put until the question changes.
let shown = null, shownFor = null;
function todayPage() {
  if (day.known !== dayKey()) Object.assign(day, { known: dayKey(), date: dayKey(), event: null, occasion: null });
  refreshWorld();
  const events = eventsOn(day.date), saved = db.settings.eventOccasions;
  // Until you choose, dress for the most demanding thing still ahead today.
  if (!day.occasion) {
    const ahead = events.filter(e => new Date(e.end) > new Date()).map(e => [e, occasionFor(e, saved)]).filter(([, o]) => o && o !== 'Athletic').sort((a, b) => OCCASIONS[b[1]].target - OCCASIONS[a[1]].target)[0];
    if (ahead) { day.occasion = ahead[1]; day.event = eventId(ahead[0]); }
  }
  const occasion = day.occasion ?? 'Casual', event = [...events, day.plan].find(e => e && eventId(e) === day.event), w = weatherFor(day.date, event), must = byId(day.must);
  const set = change => { Object.assign(day, change); day.skip = new Set(); render(); };
  const key = JSON.stringify([day.date, occasion, day.event, day.must, w, [...day.skip], db.items.length, world.at, db.feedback.filter(f => f.kind === 'skip').length]);
  if (key !== shownFor) { shown = suggest(db.items, db.feedback, { occasion, tempF: w?.tempF, tempLabel: w && temp(w.tempF), rain: w?.rain >= 50, sunny: w?.sunny, mustInclude: must, skip: day.skip, today: dateOf(day.date) }); shownFor = key; }
  const { outfits, missing } = shown;
  const line = [
    w ? `Feels like ${feelsLike(w)}${w.rain >= 50 ? `, ${w.rain}% chance of rain` : ''}. ` : world.weatherError ? `${world.weatherError} ` : !db.settings.city ? [h('button', { className: 'link', onclick: () => go('#/settings') }, 'Set your city'), ' to match the weather. '] : world.loading ? 'Loading the forecast… ' : 'No forecast for this day. ',
    event ? ['Dressed for ', h('b', {}, event.title), '. '] : null, must ? ['Built around ', h('b', {}, must.name), '. ', h('button', { className: 'link', onclick: () => set({ must: null }) }, 'Use everything')] : null];
  const dates = Array.from({ length: 7 }, (_, n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); });
  const time = e => e.allDay ? 'All day' : new Date(e.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return h('div', { className: 'page' }, intro(dateOf(day.date).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), [line, askForm()], plural(outfits.length, 'outfit')),
    h('aside', { className: 'side', 'aria-label': 'Occasion and day' },
      h('ul', {}, Object.keys(OCCASIONS).map(o => h('li', {}, h('button', { className: o === occasion ? 'on' : '', 'aria-pressed': String(o === occasion), onclick: () => {
        // Correcting the occasion of a selected event teaches the app about that event.
        if (event) { saved[event.title.trim().toLowerCase()] = o; save('setEventOccasion', event.title.trim().toLowerCase(), o); toast(`"${event.title}" will count as ${o.toLowerCase()} from now on`); }
        set({ occasion: o }); } }, o)))),
      h('ul', {}, events.map(e => h('li', {}, h('button', { className: event === e ? 'on' : '', 'aria-pressed': String(event === e), onclick: () => event === e ? set({ event: null }) : set({ event: eventId(e), occasion: occasionFor(e, saved) ?? 'Casual' }) }, e.title), h('div', { className: 'quiet' }, time(e)))),
        !db.settings.calendars.length ? h('li', {}, h('button', { className: 'quiet', onclick: () => go('#/settings') }, 'Connect a calendar')) : world.calendarErrors.length ? h('li', { className: 'error' }, world.calendarErrors.join(' ')) : !events.length && !world.loading ? h('li', { className: 'quiet' }, 'No events') : null),
      h('ul', {}, dates.map((d, n) => h('li', {}, h('button', { className: d === day.date ? 'on' : '', 'aria-pressed': String(d === day.date), onclick: () => set({ date: d, event: null, occasion: null }) }, n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dateOf(d).toLocaleDateString([], { weekday: 'long' })))))),
    h('div', { className: 'grid outfits' }, outfits.length ? outfits.map((o, n) => outfitCell(o, occasion, String(n + 1), '')) : h('div', { className: 'empty' },
      missing.length ? [h('p', {}, `To build ${occasion.toLowerCase()} outfits${w ? ' for this weather' : ''}, your closet still needs ${missing.map(m => SLOT_NAMES[m]).join(' and ')} marked for ${occasion.toLowerCase()} use.`), h('button', { className: 'btn main', onclick: () => go('#/add') }, 'Add clothes')]
        : [h('p', {}, must ? `Nothing new works with ${must.name} here.` : "That's every combination that works."), day.skip.size ? h('button', { className: 'btn', onclick: () => set({}) }, 'Start again') : null]),
      outfits.length > 0 && h('div', { className: 'empty' }, h('p', {}, 'Love, wear or pass on outfits and the picks shift toward your taste.'), h('button', { className: 'btn', onclick: () => { outfits.forEach(o => day.skip.add(outfitKey(o.items))); render(); scrollTo(0, 0); } }, 'Show different outfits'))));
}

function askForm(value = '') {
  const box = h('input', { className: 'line', value, placeholder: 'Dinner tonight, or pack 5 days in Paris', 'aria-label': "What's the plan?" });
  const ask = e => {
    e.preventDefault(); if (!box.value.trim()) return;
    const { trip: away, search, gaps: lacking, plan } = readAsk(box.value, db.settings.eventOccasions);
    if (away) return go(`#/pack/${encodeURIComponent(box.value.trim())}`);
    if (lacking) return go('#/style');
    if (search) { view = clothes; $('search').value = search; return go('#/closet'); }
    const last = Date.now() + 15 * 864e5;
    if (+dateOf(plan.date) > last) return toast('Outfits can be planned up to two weeks ahead.');
    if (!plan.occasion) toast("Not sure how dressy that is, so these are casual. Pick an occasion and I'll remember it.");
    Object.assign(day, { known: dayKey(), date: plan.date, plan, event: eventId(plan), occasion: plan.occasion ?? 'Casual', skip: new Set() });
    if (location.hash === '#/today') render(); else go('#/today');
  };
  return h('form', { className: 'ask', onsubmit: ask }, box, h('button', { className: 'btn' }, 'Go'));
}

// ---------- Packing ----------

const WARMTH = { Hot: 85, Warm: 72, Cool: 55, Cold: 35 };
let trip = null;
/** The address holds the sentence, so a trip survives a reload and can be reopened from the phone. */
async function openTrip(text) {
  const { trip: found } = readAsk(text, {}), start = found?.start ?? dayKey(new Date(Date.now() + 864e5));
  const mine = trip = { text, ...(found ?? { days: 3, city: null, occasion: 'Casual' }), start, occasions: null, warmth: null, forecast: null, place: null, note: '' };
  mine.occasions = Array(mine.days).fill(mine.occasion);
  if (!mine.city) { mine.note = 'Add a place, such as "in Paris", to use its forecast.'; return; }
  mine.note = 'Loading the forecast…';
  try {
    const [place] = await call('findCity', mine.city);
    if (!place) mine.note = `No place called ${mine.city} was found.`;
    else { mine.place = place.name; mine.forecast = await call('forecast', place); mine.note = ''; }
  } catch { mine.note = "The forecast couldn't be loaded."; }
  if (trip === mine && location.hash.startsWith('#/pack')) render();
}
function packPage(id) {
  let text = ''; try { text = decodeURIComponent(id ?? ''); } catch { /* a mangled address starts an empty trip */ }
  if (trip?.text !== text) openTrip(text);
  const days = trip.occasions.map((occasion, n) => {
    const d = dateOf(trip.start); d.setDate(d.getDate() + n);
    const date = dayKey(d), w = trip.warmth ? null : weatherFor(date, { allDay: true }, trip.forecast);
    const tempF = trip.warmth ? WARMTH[trip.warmth] : w?.tempF;
    return { date, occasion, w, tempF, tempLabel: tempF == null ? null : trip.warmth ? `${trip.warmth.toLowerCase()} weather` : temp(tempF), rain: w?.rain >= 50, sunny: w?.sunny, today: d };
  });
  const { days: plans, bag, missing } = pack(db.items, db.feedback, days);
  const unknown = !trip.warmth && days.filter(d => !d.w).length;
  const packed = [...bag].map(([key, times]) => ({ item: byId(key), times })), order = Object.keys(CATEGORIES);
  packed.sort((a, b) => order.indexOf(typeOf(a.item).slot) - order.indexOf(typeOf(b.item).slot));
  const label = d => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const line = [`${label(days[0].today)} to ${label(days.at(-1).today)}. `, trip.note ? `${trip.note} ` : '', unknown && !/Loading/.test(trip.note) ? trip.note ? 'Choose how warm it will be. ' : `No forecast for ${unknown === days.length ? 'these days' : plural(unknown, 'day')} yet, so choose how warm it will be. ` : ''];
  const pick = (name, on, onclick) => h('li', {}, h('button', { className: on ? 'on' : '', 'aria-pressed': String(on), onclick }, name));
  return h('div', { className: 'page' }, intro(`${plural(trip.days, 'day')}${trip.place || trip.city ? ` in ${trip.place ?? trip.city}` : ''}`, [line, askForm(text)], plural(bag.size, 'piece')),
    h('aside', { className: 'side', 'aria-label': 'Weather' }, h('ul', {}, pick('Use the forecast', !trip.warmth, () => { trip.warmth = null; render(); }), Object.keys(WARMTH).map(k => pick(k, trip.warmth === k, () => { trip.warmth = k; render(); })))),
    h('div', { className: 'trip' },
      packed.length > 0 && h('section', { className: 'bag' }, h('h2', {}, 'Pack'), h('ul', {}, packed.map(({ item, times }) => h('li', {}, h('button', { onclick: () => go(`#/item/${item.id}`) }, item.name), times > 1 && h('span', { className: 'quiet' }, ` worn ${times} days`))),
        h('li', {}, `Underwear and socks for ${plural(trip.days, 'day')}`))),
      h('div', { className: 'grid outfits' }, plans.map((o, n) => {
        const d = days[n], right = h('select', { 'aria-label': `Occasion for ${label(d.today)}`, onchange: e => { trip.occasions[n] = e.target.value; render(); } }, Object.keys(OCCASIONS).map(x => h('option', { value: x, selected: x === d.occasion }, x)));
        const about = `${label(d.today)}${d.w ? `, ${feelsLike(d.w)}${d.rain ? ', rain' : ''}` : ''}`;
        return o ? outfitCell(o, d.occasion, about, right, false) : h('article', { className: 'cell' }, h('div', { className: 'head' }, h('span', {}, about), h('span', {}), right), h('p', {}, `Your closet needs ${(missing.find(m => m.occasion === d.occasion)?.slots ?? []).map(m => SLOT_NAMES[m]).join(' and ') || 'more pieces'} for ${d.occasion.toLowerCase()} days.`));
      }))));
}

function savedPage() {
  const list = db.feedback.filter(f => f.kind === 'love').reverse().map(f => ({ f, items: f.items.map(byId).filter(Boolean) })).filter(x => x.items.length === x.f.items.length);
  return h('div', { className: 'page' }, intro('Saved', 'Outfits you loved.', plural(list.length, 'outfit')), h('aside', { className: 'side' }),
    h('div', { className: 'grid outfits' }, list.length ? list.map(({ f, items }) => outfitCell({ items }, f.occasion, '♥', f.occasion)) : h('div', { className: 'empty' }, h('p', {}, 'Nothing saved yet. Press Love on an outfit to keep it here.'), h('button', { className: 'btn main', onclick: () => go('#/today') }, 'See outfits'))));
}

const SLOT_NAMES = { top: 'a top', bottom: 'bottoms', shoes: 'shoes' };
const listed = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0];
function gapSection() {
  const owned = db.items.filter(clothes.has);
  if (!owned.length) return null;
  const { occasions, warm, rain, adds } = gaps(owned, db.feedback);
  const rows = [...occasions.map(({ occasion, slots }) => [`${occasion} days`, `needs ${listed(slots.map(s => SLOT_NAMES[s]))}`]), warm && ['Cold days', 'needs a warm coat'], rain && ['Rainy days', 'needs a rain jacket or boots'],
    ...adds.map(a => [a.name, `goes into ${plural(a.outfits, 'good outfit')} with what you own`])].filter(Boolean);
  return h('section', {}, h('h2', {}, 'Gaps in your closet'), rows.length ? h('dl', { className: 'gaps' }, rows.map(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])) : h('p', {}, 'None. You can dress for every occasion, cold and rain, and you own the basics.'));
}

function stylePage() {
  const { likes, dislikes } = learned(db.feedback, db.items), max = Math.max(...[...likes, ...dislikes].map(r => Math.abs(r.weight)), 0.01);
  const bars = (rows, cls) => h('div', { className: 'bars' }, rows.flatMap(r => { const i = h('i', { className: cls }); i.style.width = `${Math.max(3, 100 * Math.abs(r.weight) / max)}%`; return [h('span', {}, r.text), i]; }));
  const forget = h('button', { className: 'link', onclick: () => { const old = db.feedback; db.feedback = old.filter(f => f.kind === 'wear').map(f => ({ ...f, traits: [] })); save('setFeedback', db.feedback); render(); toast('Style reset. Your wear history is kept.', () => { db.feedback = old; save('setFeedback', old); render(); }); } }, 'Start over');
  return h('div', { className: 'page' }, intro('Your style', 'What your reactions say so far, and the styling rules every outfit starts from.', plural(db.feedback.length, 'reaction')), h('div', { className: 'sections' }, gapSection(),
    h('section', {}, h('h2', {}, 'You go for'), likes.length ? bars(likes, '') : h('p', {}, 'Nothing yet. Every time you love, wear or pass on an outfit, its colors, shapes, pieces and brands count for or against the next ones.')),
    dislikes.length > 0 && h('section', {}, h('h2', {}, 'You pass on'), h('div', { className: 'stack' }, bars(dislikes, 'no'), h('p', {}, forget))),
    RULES.map(r => h('section', {}, h('h2', {}, r.title), h('div', { className: 'stack' }, h('p', {}, r.text), h('a', { className: 'quiet', href: r.url, target: '_blank' }, r.source))))));
}

function phoneSection() {
  const box = h('div', { className: 'stack' });
  const act = name => async () => { try { fill(await call(name)); } catch (e) { toast(e.message); } };
  const fill = info => box.replaceChildren(...(info ? [
    h('p', {}, 'Scan this with your iPhone camera and open the link. To keep it like an app, tap Share, then Add to Home Screen.'), info.link ? h('img', { className: 'qr', src: info.code, alt: 'Code for your phone camera' }) : h('p', { className: 'error' }, 'Connect this Mac to Wi-Fi, then come back here.'),
    h('p', {}, 'It works while Closet is open on this Mac, the Mac is awake, and both are on the same Wi-Fi. Changes show up on both right away.'),
    info.fallback && h('p', {}, "If the link doesn't open, type this in Safari: ", h('span', { className: 'address' }, info.fallback)),
    h('p', {}, 'Anyone on your Wi-Fi who has this code can see and change your closet, and the connection is not encrypted, so use it at home and not on public Wi-Fi.'),
    h('div', { className: 'row' }, h('button', { className: 'btn', onclick: act('phoneOff') }, 'Turn off'), h('button', { onclick: act('phoneOn') }, 'Make a new code and disconnect phones'))].filter(Boolean)
    : [h('p', {}, 'Take photos of your clothes with your iPhone and browse your closet from it. Your phone talks directly to this Mac.'), h('div', {}, h('button', { className: 'btn', onclick: act('phoneOn') }, 'Connect a phone'))]));
  call('phoneInfo').then(fill, e => toast(e.message));
  return h('section', {}, h('h2', {}, 'Phone'), box);
}

function updateSection() {
  const button = (label, name, main) => h('div', {}, h('button', { className: main ? 'btn main' : 'btn', onclick: () => call(name).catch(e => toast(e.message)) }, label));
  const [text, action] = {
    ready: [`Version ${update.next} is ready. It goes in when you quit Closet, or now if you restart.`, button('Restart and update', 'restartToUpdate', true)],
    downloading: [`Downloading version ${update.next}…`], checking: ['Checking for a new version…'],
    stuck: [`Version ${update.next} is out, but Closet couldn't replace itself. Download it and drag it to Applications.`, button('Open the download page', 'openDownload')],
    error: ["The last check for a new version didn't work.", button('Try again', 'checkUpdate')],
    current: ['Closet is up to date. It checks on its own and gets new versions for you.', button('Check now', 'checkUpdate')],
  }[update.state] ?? [];
  return text && h('section', {}, h('h2', {}, 'Updates'), h('div', { className: 'stack' }, h('div', { className: 'stack', role: 'status' }, h('p', {}, text), action),
    (update.notes ?? []).map(n => h('div', {}, h('p', {}, h('b', {}, `What's new in ${n.version}`)), h('ul', {}, n.lines.map(l => h('li', {}, l))))),
    h('p', { className: 'quiet' }, `You have version ${update.version}. Your clothes, photos and settings are kept apart from the app, so updating leaves them alone.`)));
}

function settingsPage() {
  const s = db.settings, note = h('div', { className: 'stack', role: 'status' }), calNote = h('p', { role: 'status' });
  const city = h('input', { className: 'line', placeholder: s.city?.name ?? 'City', 'aria-label': 'City' });
  const url = h('input', { className: 'line', placeholder: 'https://calendar.google.com/…/basic.ics', 'aria-label': 'Calendar link' });
  const changed = async () => { db = await call('load'); world.at = 0; shownFor = null; day.occasion = day.event = null; render(); };
  const find = async e => {
    e.preventDefault(); if (!city.value.trim()) return; note.replaceChildren('Looking…');
    try { const found = await call('findCity', city.value.trim()); note.replaceChildren(...(found.length ? found.map(c => h('button', { className: 'link', onclick: async () => { await save('setCity', c); await changed(); toast(`Weather set to ${c.name}`); } }, c.name)) : ['No city by that name. Try a nearby larger one.'])); }
    catch { note.replaceChildren("The city search couldn't be reached. Check your connection."); }
  };
  const connect = async e => {
    e.preventDefault(); const link = url.value.trim(); if (!link) return; calNote.className = 'busy'; calNote.textContent = 'Checking the calendar…';
    try {
      const n = await call('addCalendar', link); await changed(); toast(`Connected. ${plural(n, 'event')} in the next week.`);
    } catch (err) { calNote.className = 'error'; calNote.textContent = err.message; }
  };
  return h('div', { className: 'page' }, intro('Settings', onPhone ? 'Your closet, photos and reactions are stored on your Mac.' : 'Your closet, photos and reactions are stored on this computer only.'), h('div', { className: 'sections' },
    !onPhone && update.state === 'ready' && updateSection(),
    !onPhone && phoneSection(),
    h('section', {}, h('h2', {}, 'Weather'), h('div', { className: 'stack' }, h('p', {}, s.city ? `Using ${s.city.name}.` : 'Choose your city to match outfits to the temperature.'), h('form', { onsubmit: find }, city, h('div', {}, h('button', { className: 'btn' }, s.city ? 'Change city' : 'Find city'))), note,
      h('div', { className: 'row' }, 'Temperature in', ['F', 'C'].map(u => h('button', { className: s.units === u ? 'on' : '', 'aria-pressed': String(s.units === u), onclick: () => { s.units = u; shownFor = null; save('setUnits', u); render(); } }, `°${u}`))))),
    onPhone ? h('section', {}, h('h2', {}, 'Calendar'), h('p', {}, s.calendars.length ? `Using ${s.calendars.map(c => c.name).join(', ')}.` : 'Connect a calendar in Settings on your Mac.')) : h('section', {}, h('h2', {}, 'Calendar'), h('div', { className: 'stack' }, s.calendars.map(c => h('div', { className: 'row' }, c.name, h('button', { className: 'link', onclick: async () => { await save('removeCalendar', c.id); changed(); } }, 'Disconnect'))),
      h('p', {}, 'Paste a private calendar link. The app only reads it, and the link never leaves this computer except to fetch your events.'),
      h('ol', {}, h('li', {}, h('b', {}, 'Google: '), 'open Calendar settings in a browser, choose your calendar on the left, then copy "Secret address in iCal format".'), h('li', {}, h('b', {}, 'Outlook: '), 'Settings, Shared calendars, Publish a calendar, then copy the ICS link.'), h('li', {}, h('b', {}, 'iCloud: '), 'share the calendar as a Public Calendar and copy its link. Anyone with that link can see it.')),
      h('form', { onsubmit: connect }, url, h('div', {}, h('button', { className: 'btn' }, 'Connect calendar'))), calNote)),
    !onPhone && update.state !== 'ready' && updateSection(),
    !onPhone && h('section', {}, h('h2', {}, 'Your data'), h('div', { className: 'stack' }, h('p', {}, 'Copy this folder to back up your closet or move it to another computer.'), h('div', {}, h('button', { className: 'btn', onclick: () => call('showData') }, 'Show folder'))))));
}

// ---------- Shell ----------

const NAV = [['#/closet', 'Closet'], ['#/cologne', 'Cologne'], ['#/today', 'Outfits'], ['#/saved', 'Saved'], ['#/style', 'Style']];
const links = list => list.map(([href, label]) => h('a', { href, className: location.hash === href ? 'on' : '', 'aria-current': location.hash === href ? 'page' : null }, label));
function render() {
  const [, page, id] = location.hash.split('/');
  const focus = document.activeElement?.closest('main') ? [...document.querySelectorAll('main button, main input, main select')].indexOf(document.activeElement) : -1;
  const side = document.querySelector('.side')?.scrollTop;
  $('nav').replaceChildren(...links(NAV)); if (scanBtn) $('nav').children[1].after(scanBtn); $('side-nav').replaceChildren(...links([...(update?.state === 'ready' ? [['#/settings/update', 'Update']] : []), [addLink(), 'Add'], ['#/settings', 'Settings']]));
  $('main').replaceChildren({ item: () => itemPage(id), cologne: () => closetPage(colognes), add: () => addPage(id), edit: editPage, today: todayPage, pack: () => packPage(id), saved: savedPage, style: stylePage, settings: settingsPage }[page]?.() ?? closetPage(clothes));
  const next = document.querySelector('.side'); if (next && side) next.scrollTop = side;
  if (focus >= 0) document.querySelectorAll('main button, main input, main select')[focus]?.focus({ preventScroll: true });
}
let last = '';
addEventListener('hashchange', () => { if (last === '#/edit' && location.hash !== '#/edit') queue = []; last = location.hash; if (document.activeElement !== $('search')) document.activeElement?.blur(); render(); scrollTo(0, 0); });
$('search').addEventListener('input', () => { if (location.hash === view.hash) return render(); view = clothes; location.hash = '#/closet'; });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => e.preventDefault());

try {
  await load();
  if (onPhone) document.body.classList.add('phone');
  if (!location.hash) history.replaceState(null, '', '#/closet');
  render();
  onChange(() => refresh().catch(e => toast(e.message)));
} catch (e) { $('main').replaceChildren(h('div', { className: 'page' }, intro('Closet', h('span', { className: 'error' }, e.message)))); }
