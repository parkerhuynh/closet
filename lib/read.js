// Turns text (a file name, a clothing tag, a shop page) into closet details with plain word matching.
import { COLORS, MATERIALS } from './taxonomy.js';

// Order matters: the more specific phrase has to win ("dress shirt" before "dress", "sweatpants" before "sweat").
const TYPE_WORDS = [
  ['Cologne', /\bcolognes?\b|\beau de (toilette|parfum)|\b(edt|edp)\b|\bfragrances?\b|\bparfums?\b|\bperfumes?\b/],
  ['Suit jacket', /suit jackets?|tuxedo jackets?|dinner jackets?/], ['Suit pants', /suit (pants|trousers)|tuxedo (pants|trousers)/],
  ['Dress shirt', /dress shirts?|tuxedo shirts?|formal shirts?/], ['Dress shoes', /dress shoes?|oxfords? shoes?|derby shoes?|derbys|derbies|brogues?|monk ?straps?|oxfords(?! shirt)/],
  ['Dress pants', /dress (pants|trousers)|slacks|trousers?/],
  ['Athletic shorts', /(athletic|running|training|gym|basketball|dri-?fit|soccer|workout)\b.{0,25}\bshorts/],
  ['Athletic top', /(running|training|gym|workout|dri-?fit|compression|athletic)\b.{0,25}\b(tee|t-?shirt|top|tank|shirt)|sports bra|jersey(?! (knit|cotton|dress))/],
  ['Athletic layer', /track jackets?|(running|training)\b.{0,20}\b(jacket|hoodie|quarter[- ]zip)/],
  ['Running shoes', /(running|training|tennis|basketball) shoes?|trainers? shoes?|cleats/], ['Hiking boots', /hiking (boots?|shoes?)/],
  ['Rain jacket', /rain ?(jacket|coat)s?|raincoats?|windbreakers?|anoraks?|shell jackets?/], ['Denim jacket', /(denim|jean|trucker) jackets?/],
  ['Leather jacket', /(leather|biker|moto) jackets?/], ['Puffer', /puffers?|down jackets?|quilted jackets?/], ['Parka', /parkas?/],
  ['Overcoat', /overcoats?|top ?coats?|trench( coat)?s?|pea ?coats?|wool coats?|\bcoats?\b/],
  ['Fleece', /fleece (jacket|pullover|zip)|\bfleece jacket/], ['Cardigan', /cardigans?/], ['Hoodie', /hoodies?|hooded sweat ?shirts?/],
  ['Sweatpants', /sweat ?pants?|track ?pants?/], ['Sweatshirt', /sweat ?shirts?|crewneck sweat/], ['Joggers', /joggers?/],
  ['Turtleneck', /turtle ?necks?|roll ?necks?|mock ?necks?/], ['Sweater', /sweaters?|jumpers?|pullovers?|knitwear/],
  ['Blazer', /blazers?|sport ?coats?/], ['Waistcoat', /waistcoats?|suit vests?/],
  ['Light jacket', /jackets?|overshirts?|shackets?|bombers?/],
  ['Leggings', /leggings?|tights/], ['Cargo pants', /cargo (pants|trousers)|cargos/], ['Chinos', /chinos?|khakis?/], ['Jeans', /jeans?/],
  ['Shorts', /shorts/], ['Skirt', /skirts?/], ['Jumpsuit', /jumpsuits?|rompers?/], ['Gown', /gowns?/],
  ['Polo', /\bpolos?\b(?! ralph)/], ['Blouse', /blouses?/], ['Tank top', /tank ?tops?|\btanks?\b|camisoles?/],
  ['Long-sleeve tee', /long[- ]sleeved? (tee|t-?shirt|top)/], ['T-shirt', /t-? ?shirts?|\btees?\b/],
  ['Casual shirt', /shirts?|button[- ](up|down)|flannels?/], ['Dress', /dress(es)?/],
  ['Loafers', /loafers?|moccasins?/], ['Heels', /heels?|pumps|stilettos?/], ['Flats', /ballet flats?|\bflats\b/],
  ['Slides', /\bslides?\b|slippers?/], ['Sandals', /sandals?|flip[- ]flops?|birkenstocks?/], ['Boots', /\bboots?\b|chelseas?|chukkas?/],
  ['Sneakers', /sneakers?|trainers?|\bdunks?\b|\bjordan \d+|air force|air max|yeezy|stan smith|chuck taylor|\bsamba/],
  ['Beanie', /beanies?/], ['Cap', /\bcaps?\b|snapbacks?|\bhats?\b/], ['Scarf', /scarf|scarves/], ['Gloves', /gloves?|mittens?/],
  ['Belt', /belts?/], ['Tie', /\b(neck|bow)? ?ties?\b/], ['Watch', /watch(es)?/], ['Sunglasses', /sunglasses/],
  ['Bag', /\bbags?\b|backpacks?|totes?|purses?/], ['Jewelry', /necklaces?|bracelets?|earrings?|\brings?\b/], ['Socks', /socks?/],
];
const COLOR_WORDS = [
  ['Light blue', /(light|sky|pale|baby|powder) blue/], ['Navy', /navy|midnight/], ['Olive', /olive|army green|khaki green/],
  ['Burgundy', /burgundy|maroon|wine|oxblood|bordeaux/], ['Cream', /cream|ivory|ecru|off[- ]white|bone/],
  ['Beige', /beige|tan\b|khaki(?!s)|camel|sand\b|stone|oatmeal|taupe/], ['Brown', /brown|chocolate|cognac|mocha|espresso/],
  ['Black', /\bblack|jet\b|onyx/], ['Gray', /gr[ea]y|charcoal|heather|slate|silver/], ['White', /(?<!off[- ])white/],
  ['Teal', /teal|turquoise/], ['Green', /(?<!army |khaki )green|sage|emerald|forest/], ['Blue', /(?<!(light|sky|pale|baby|powder) )blue|indigo|cobalt|royal\b/],
  ['Yellow', /yellow|mustard|\bgold\b/], ['Orange', /orange|rust\b|terracotta/], ['Red', /\bred\b|crimson|scarlet/],
  ['Pink', /pink|\brose\b|blush|fuchsia/], ['Purple', /purple|lilac|lavender|violet|plum/],
];
const PATTERN_WORDS = [
  ['Striped', /stripe[ds]?|pinstripe|breton/], ['Checked', /plaid|check(ed|ered)?\b|gingham|tartan|houndstooth/], ['Floral', /floral|flower/],
  ['Dotted', /polka|dotted/], ['Camo', /\bcamo/], ['Graphic', /graphic|logo|print(ed)? tee/],
];
const FIT_WORDS = [['Slim', /slim|skinny|fitted|tapered/], ['Oversized', /oversized|baggy/], ['Relaxed', /relaxed|loose|wide[- ]leg|boxy/], ['Regular', /regular fit|classic fit|straight/]];
const SCENT_WORDS = {
  Citrus: /citrus|bergamot|lemon|grapefruit|mandarin|\blime\b|yuzu|neroli|\borange\b(?! blossom)/g, Fresh: /\bfresh|\bmint\b|herbal|aromatic|lavender|\bsage\b/g,
  Aquatic: /aquatic|marine|ocean|\bsea\b|\baqua\b|\bacqua di gio/g, Floral: /floral|\brose\b|jasmine|\biris\b|violet|geranium|orange blossom/g,
  Woody: /wood|cedar|vetiver|\boud\b|patchouli|oakmoss/g, Spicy: /\bspic[ey]|pepper(?!mint)|cinnamon|cardamom|nutmeg|ginger|\bcloves?\b|saffron|tobacco/g,
  Sweet: /\bsweet|vanilla|tonka|honey|caramel|\bamber|praline|gourmand/g, Leather: /leather|suede/g,
};
const MATERIAL_WORDS = {
  coton: 'Cotton', algodon: 'Cotton', baumwolle: 'Cotton', wolle: 'Wool', laine: 'Wool', lana: 'Wool', merino: 'Wool', cachemire: 'Cashmere',
  lin: 'Linen', leinen: 'Linen', seide: 'Silk', soie: 'Silk', rayon: 'Viscose', modal: 'Viscose', lyocell: 'Viscose', tencel: 'Viscose',
  spandex: 'Elastane', lycra: 'Elastane', elasthan: 'Elastane', elasthanne: 'Elastane', polyamide: 'Nylon', polyamid: 'Nylon', polyester: 'Polyester',
};
const BRANDS = ['Nike', 'Jordan', 'adidas', "Levi's", 'Uniqlo', 'Zara', 'H&M', 'Gap', 'Old Navy', 'Banana Republic', 'J.Crew', 'Ralph Lauren',
  'Tommy Hilfiger', 'Calvin Klein', 'Patagonia', 'The North Face', "Arc'teryx", 'Carhartt', 'Dickies', 'Champion', 'Under Armour', 'Lululemon',
  'New Balance', 'Converse', 'Vans', 'Puma', 'Reebok', 'ASICS', 'Saucony', 'Hoka', 'Supreme', 'Stussy', 'Essentials', 'Fear of God', 'Off-White',
  'Chrome Hearts', 'Gucci', 'Prada', 'Burberry', 'Hugo Boss', 'Brooks Brothers', 'Everlane', 'Madewell', 'American Eagle', 'Hollister',
  'Abercrombie & Fitch', 'Aritzia', 'COS', 'Massimo Dutti', 'Columbia', 'Birkenstock', 'Dr. Martens', 'Timberland', 'Cole Haan', 'Clarks',
  'Bonobos', 'Suitsupply', 'Express', 'Vuori', 'Gymshark', 'Champion', 'Lacoste', 'Fila', 'Guess', 'Wrangler', 'Lee',
  'Dior', 'Chanel', 'Creed', 'Tom Ford', 'Versace', 'Yves Saint Laurent', 'YSL', 'Giorgio Armani', 'Armani', 'Jean Paul Gaultier', 'Paco Rabanne', 'Rabanne',
  'Dolce & Gabbana', 'Hermès', 'Givenchy', 'Valentino', 'Bvlgari', 'Montblanc', 'Azzaro', 'Viktor & Rolf', 'Le Labo', 'Maison Margiela', 'Maison Francis Kurkdjian',
  'Parfums de Marly', 'Byredo', 'Diptyque', 'Jo Malone', 'Acqua di Parma', 'Nautica', 'Davidoff', 'Issey Miyake', 'John Varvatos', 'Mugler', 'Armaf', 'Lattafa'];

const simple = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const first = (table, text) => table.find(([, re]) => re.test(text))?.[0];

export function findBrand(text, ownBrands = []) {
  const t = simple(text);
  return [...ownBrands, ...BRANDS].filter(Boolean).sort((a, b) => b.length - a.length)
    .find(b => new RegExp(`(^|[^a-z0-9])${escapeRe(simple(b))}($|[^a-z0-9])`).test(t));
}

export function findMaterials(text) {
  const t = simple(text);
  const known = Object.fromEntries([...MATERIALS.map(m => [m.toLowerCase(), m]), ...Object.entries(MATERIAL_WORDS)]);
  const percents = [...t.matchAll(/(\d{1,3})\s*%\s*(?:[a-z]+\s+){0,2}?([a-z]+)/g)]
    .map(([, pct, word]) => ({ pct: +pct, material: known[word] })).filter(x => x.material && x.pct >= 5 && x.pct <= 100)
    .sort((a, b) => b.pct - a.pct).map(x => x.material);
  const found = percents.length ? percents : MATERIALS.filter(m => new RegExp(`\\b${m.toLowerCase()}\\b`).test(t));
  return [...new Set(found)];
}

const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));

/** The scents a fragrance's description mentions most, and the bottle size. */
export function parseScent(text) {
  const t = simple(text);
  const scents = Object.entries(SCENT_WORDS).map(([s, re]) => [s, t.match(re)?.length ?? 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s);
  const [, amount, unit] = t.match(/(\d+(?:\.\d+)?)\s?(ml|(?:fl\.? ?)?oz)\b/) ?? [];
  return clean({ scents, size: amount && `${amount} ${unit === 'ml' ? 'ml' : 'oz'}` });
}

/** Details that can be read from any descriptive text, such as a product title. */
export function guess(text, ownBrands) {
  const t = simple(text);
  const type = first(TYPE_WORDS, t);
  if (type === 'Cologne') return clean({ type, brand: findBrand(text, ownBrands), ...parseScent(text) });
  const colors = COLOR_WORDS.filter(([, re]) => re.test(t)).map(([c]) => c).slice(0, 3);
  return clean({
    type, colors, pattern: first(PATTERN_WORDS, t), fit: first(FIT_WORDS, t),
    materials: findMaterials(text), brand: findBrand(text, ownBrands),
  });
}

/** True when what parseLabel found can only come from a tag, not from words printed on a shirt. */
export const isLabel = f => !!(f.materials?.length || f.care || (f.size && (f.brand || f.price)));

/** Details printed on a sewn-in label or a hang tag. */
export function parseLabel(text, ownBrands) {
  const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const upper = text.toUpperCase();
  const LETTER = '(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)';
  const size =
    upper.match(/\bW\s?(\d{2})\s*[X/]?\s*L\s?(\d{2})\b/)?.slice(1).join('x') ??
    upper.match(/\b(\d{2})\s?[X×]\s?(\d{2})\b/)?.slice(1).join('x') ??
    upper.match(new RegExp(`\\b(?:SIZE|TAILLE|TALLA|GR(?:OSSE|ÖSSE)?|SZ)\\s*[:.]?\\s*(${LETTER}|\\d{1,2}(?:\\.5)?)(?![\\w%])`))?.[1] ??
    upper.match(/\bUS\s*[:.]?\s*(?:M\s*)?(\d{1,2}(?:\.5)?)(?![\w%])/)?.[1] ??
    lines.map(l => l.toUpperCase().match(new RegExp(`^(?:(?:US|EU|UK)\\s*)?(${LETTER})(?:\\s*[/|].*)?$`))?.[1]).find(Boolean);
  const care = [
    [/HAND WASH/, 'Hand wash'], [/MACHINE WASH[^.\n]*COLD|WASH COLD|30\s?°/, 'Machine wash cold'], [/MACHINE WASH[^.\n]*WARM|40\s?°/, 'Machine wash warm'],
    [/DO NOT BLEACH/, 'Do not bleach'], [/TUMBLE DRY LOW/, 'Tumble dry low'], [/DO NOT TUMBLE/, 'Do not tumble dry'],
    [/(HANG|LINE) DRY/, 'Hang to dry'], [/DRY FLAT|LAY FLAT/, 'Dry flat'], [/(?<!NOT )DRY CLEAN ONLY/, 'Dry clean only'], [/DO NOT IRON/, 'Do not iron'],
  ].filter(([re]) => re.test(upper)).map(([, c]) => c).join(', ');
  // Care text talks about "warm iron" and "like colors", so only a short label line may name the garment.
  const { type, fit } = guess(lines.filter(l => !/wash|iron|dry|bleach|%/i.test(l)).join('\n'), ownBrands);
  return clean({ size, materials: /\d\s*%/.test(text) ? findMaterials(text) : [], care, brand: findBrand(text, ownBrands), type, fit, price: price(text.match(/[$£€]\s?(\d+(?:[.,]\d{2})?)/)?.[1]) });
}

const price = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n > 0 && n < 1e6 ? n : undefined; };
const str = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 300) : undefined;
const asList = v => Array.isArray(v) ? v : v == null ? [] : [v];

/** Reads the product details that shops publish in a page for search engines. */
export function parseProduct({ jsonld = [], meta = {}, title = '', heading = '', image = '', url = '' }, ownBrands) {
  const nodes = [];
  const walk = (n, depth = 0) => {
    if (!n || typeof n !== 'object' || depth > 6) return;
    if (Array.isArray(n)) return n.forEach(x => walk(x, depth + 1));
    nodes.push(n);
    for (const key of ['@graph', 'mainEntity', 'hasVariant', 'itemListElement']) walk(n[key], depth + 1);
  };
  for (const text of jsonld) { try { walk(JSON.parse(text)); } catch { /* shops do publish broken JSON; the meta tags still work */ } }
  const isA = kind => n => asList(n['@type']).includes(kind);
  const p = nodes.find(isA('Product')) ?? nodes.find(isA('ProductGroup')) ?? {};
  const offer = asList(p.offers)[0] ?? asList(p.hasVariant)[0]?.offers ?? {};
  const pic = asList(p.image)[0];
  const name = str(p.name) ?? str(meta['og:title']) ?? str(heading) ?? str(title) ?? '';
  const brand = str(p.brand?.name) ?? str(asList(p.brand)[0]?.name) ?? str(p.brand) ?? str(meta['product:brand']) ?? findBrand(`${name} ${title}`, ownBrands);
  const described = guess([name, str(p.color), str(p.material), str(meta['product:color'])].filter(Boolean).join(' '), ownBrands);
  const extra = guess(`${str(p.category) ?? ''} ${title} ${decodeURIComponent(url.replace(/%(?![0-9a-f]{2})/gi, '')).replace(/[-_/]/g, ' ')}`, ownBrands);
  let photo = str(pic?.url) ?? str(pic?.contentUrl) ?? (typeof pic === 'string' ? pic : undefined) ?? meta['og:image:secure_url'] ?? meta['og:image'] ?? meta['twitter:image'] ?? image;
  try { photo = new URL(photo, url).href; } catch { photo = ''; }
  return {
    photo, isProduct: !!(p.name || meta['product:price:amount'] || /product/.test(meta['og:type'] ?? '')),
    about: [name, str(p.description) ?? str(meta['og:description']) ?? str(meta.description)].filter(Boolean).join(' '),
    item: clean({
      ...described, type: described.type ?? extra.type, colors: described.colors ?? extra.colors, brand,
      name: name.replace(/\s+[|–—]\s+.*$/, ''), price: price(offer.price ?? offer.lowPrice ?? meta['product:price:amount'] ?? meta['og:price:amount']), link: url,
    }),
  };
}
