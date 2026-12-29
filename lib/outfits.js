// The stylist. Plain scoring rules plus preferences learned from what you wear, love and pass on. No AI service.
import { OCCASIONS, COLORS, SCENTS, typeOf } from './taxonomy.js';

export const RULES = [
  { id: 'colors', title: 'Keep it to about three colors', text: 'Every visible color counts, including black, white and your shoes. Shades of one color count once.', source: 'The VOU, The three-colour rule', url: 'https://thevou.com/blog/three-colour-rule-style-guide-men/' },
  { id: 'harmony', title: 'Neighbors or opposites on the color wheel', text: 'Two bright colors work when they sit next to each other or directly across. Anything between is left out unless you prove you like it.', source: 'The VOU, Using the colour wheel', url: 'https://thevou.com/blog/three-colour-rule-style-guide-men/' },
  { id: 'sandwich', title: 'Echo your shoes higher up', text: 'Repeating the shoe color in a top, jacket or hat balances the outfit from both ends.', source: 'Stylist Lydia Tomlinson, via PureWow', url: 'https://www.purewow.com/fashion/sandwich-dressing-fashion-trick' },
  { id: 'proportion', title: 'Balance loose with fitted', text: 'A wide leg with a slim top, or a roomy top with a slimmer leg, gives the outfit a shape.', source: 'Eileen Fisher, Keeping things in proportion', url: 'https://www.eileenfisher.com/a-sustainable-life/journal/a-simple-wardrobe/three-easy-proportions.html' },
  { id: 'patterns', title: 'Let one pattern lead', text: 'One patterned piece with solids is the safe choice. Two of the same pattern compete, and more than three is too much.', source: 'Edit Suits Co., Mixing and matching patterns', url: 'https://www.editsuits.com/en-sg/blogs/news/the-dos-and-donts-of-mixing-and-matching-patterns' },
  { id: 'dresscode', title: 'Match the dress code', text: 'Each piece has a level from loungewear to black tie. Pieces should sit close to each other and to the occasion.', source: 'Emily Post, Attire guide', url: 'https://emilypost.com/advice/attire-guide-dress-codes-from-casual-to-white-tie' },
  { id: 'leather', title: 'Belt and shoes agree', text: 'Match them for formal occasions. Otherwise keep them in the same color family.', source: 'Stitch Fix, 20 rules for dressing well', url: 'https://www.stitchfix.com/men/blog/style-guides/20-rules-mens-style/' },
  { id: 'scent', title: 'Lighter scents for heat, richer ones for cold', text: 'Bright, fresh colognes suit warm days. Spice, amber and wood suit cool ones, and evenings can carry something richer.', source: 'The Fashionisto, How to choose a cologne', url: 'https://www.thefashionisto.com/articles/how-to-choose-cologne/' },
  { id: 'warmth', title: 'Layer for how it feels outside', text: 'Layers are added as the feels-like temperature drops. For exercise, dress as if it were 15°F warmer.', source: 'Nike, What to wear by temperature', url: 'https://www.nike.com/a/what-to-wear-by-temperature' },
];

const WARM = ['Wool', 'Cashmere', 'Fleece', 'Down'];
const warmth = i => typeOf(i).warmth + (i.materials?.some(m => WARM.includes(m)) ? 0.7 : 0) - (i.materials?.includes('Linen') ? 0.5 : 0);
const mainColor = i => i.colors?.[0];
const family = c => COLORS[c]?.family;
const roomy = i => i?.fit === 'Oversized' || i?.fit === 'Relaxed';
const patterned = i => i.pattern && i.pattern !== 'Solid';
const slot = i => typeOf(i).slot;
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;

/** How much clothing a feels-like temperature (°F) calls for, on the same scale as the warmth of the pieces. */
export function warmthNeeded(tempF) {
  const points = [[10, 14], [32, 11], [45, 8], [55, 6], [65, 4], [75, 2.5], [90, 1]];
  if (tempF <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [t0, w0] = points[i - 1], [t1, w1] = points[i];
    if (tempF <= t1) return w0 + (w1 - w0) * (tempF - t0) / (t1 - t0);
  }
  return 1;
}

function palette(items) {
  // Denim behaves like a neutral, so jeans never clash.
  const hues = [...new Map(items.filter(i => i.type !== 'Jeans').flatMap(i => (i.colors ?? []).slice(0, 2))
    .filter(c => COLORS[c]?.hue != null).map(c => [family(c), COLORS[c].hue])).values()];
  if (hues.length === 0) return 'all neutral';
  if (hues.length === 1) return 'one color with neutrals';
  if (hues.length > 2) return 'three or more bright colors';
  const gap = Math.abs(hues[0] - hues[1]), d = Math.min(gap, 360 - gap);
  return d <= 50 ? 'neighboring colors' : d >= 145 ? 'opposite colors' : 'unrelated colors';
}

/** Describes an outfit as traits the learner can like or dislike. */
export function traits(items, occasion) {
  const core = items.filter(i => slot(i) !== 'accessory');
  const pairs = (list, get) => {
    const vals = [...new Set(list.map(get).filter(Boolean))].sort(), out = [];
    for (let a = 0; a < vals.length; a++) for (let b = a + 1; b < vals.length; b++) out.push(`${vals[a]} with ${vals[b]}`);
    return out;
  };
  const top = core.find(i => slot(i) === 'layer') ?? core.find(i => slot(i) === 'top'), bottom = core.find(i => slot(i) === 'bottom');
  return [...new Set([
    ...items.map(i => `item:${i.id}`),
    ...core.map(i => `type:${i.type}`),
    ...core.map(mainColor).filter(Boolean).map(c => `color:${c}`),
    ...pairs(core, i => i.type).map(p => `types:${p}`),
    ...pairs(core, mainColor).map(p => `colors:${p}`),
    `palette:${palette(core)}`,
    ...(top?.fit && bottom?.fit ? [`shape:${top.fit} top with ${bottom.fit.toLowerCase()} bottoms`] : []),
    ...core.filter(patterned).map(i => `pattern:${i.pattern}`),
    ...core.map(i => i.brand).filter(Boolean).map(b => `brand:${b}`),
    ...core.map(i => `${occasion}:${i.type}`),
  ])];
}

const LABEL = { love: 1, wear: 1, skip: 0 };
/** Replays your reactions through a small logistic model: one weight per trait, nudged by each reaction. */
export function learn(feedback) {
  const w = new Map();
  for (const f of feedback) {
    const seen = f.traits, z = seen.reduce((s, t) => s + (w.get(t) ?? 0), 0);
    const step = 0.5 * (LABEL[f.kind] - 1 / (1 + Math.exp(-z))) / Math.sqrt(seen.length);
    for (const t of seen) w.set(t, (w.get(t) ?? 0) + step);
  }
  return w;
}

function score(items, ctx) {
  const reasons = [];
  let s = 0;
  const add = (pts, id, text) => { s += pts; if (text && pts > 0) reasons.push({ pts, id, text }); };
  const by = name => items.find(i => slot(i) === name);
  const core = items.filter(i => slot(i) !== 'accessory');
  const shoes = by('shoes'), bottom = by('bottom'), upper = by('layer') ?? by('top');

  const families = new Set(core.flatMap(i => (i.colors ?? []).slice(0, 2)).map(family).filter(Boolean));
  const pal = palette(core);
  if (families.size && families.size <= 3) add(8, 'colors', families.size === 1 ? 'One color from head to toe' : `Only ${families.size === 2 ? 'two' : 'three'} colors in play`);
  else add(-7 * (families.size - 3), 'colors');
  const palPts = { 'all neutral': 6, 'one color with neutrals': 9, 'neighboring colors': 7, 'opposite colors': 5, 'unrelated colors': -12, 'three or more bright colors': -20 }[pal];
  const accent = core.flatMap(i => i.type === 'Jeans' ? [] : (i.colors ?? []).slice(0, 2)).find(c => COLORS[c]?.hue != null);
  if (families.size) add(palPts, 'harmony', { 'all neutral': 'Neutrals that all go together', 'one color with neutrals': `${accent} stands out against neutrals`, 'neighboring colors': 'Colors that sit side by side on the wheel', 'opposite colors': 'Contrasting colors from across the wheel' }[pal]);

  const above = items.filter(i => i !== shoes && slot(i) !== 'bottom');
  if (shoes && family(mainColor(shoes)) && above.some(i => family(mainColor(i)) === family(mainColor(shoes))))
    add(5, 'sandwich', `${mainColor(shoes)} shoes echo the ${above.find(i => family(mainColor(i)) === family(mainColor(shoes))).type.toLowerCase()}`);

  if (upper && bottom) {
    if (roomy(upper) !== roomy(bottom) && (upper.fit === 'Slim' || bottom.fit === 'Slim')) add(6, 'proportion', roomy(upper) ? 'Roomy top balanced by a slim leg' : 'Fitted top balanced by a looser leg');
    else if (upper.fit === 'Oversized' && bottom.fit === 'Oversized') add(-4, 'proportion');
  }

  const pats = items.filter(patterned).map(i => i.pattern);
  if (pats.length === 1) add(3, 'patterns', `${pats[0] === 'Other pattern' ? 'One pattern' : pats[0] + ' piece'} kept clean with solids`);
  else if (pats.length > 1) add((new Set(pats).size < pats.length ? -14 : -5) - 8 * Math.max(0, pats.length - 2), 'patterns');

  const levels = core.map(i => typeOf(i).formality), spread = Math.max(...levels) - Math.min(...levels);
  const target = OCCASIONS[ctx.occasion].target;
  add(6 - 6 * Math.max(0, spread - 1.2), 'dresscode', spread <= 1.5 ? 'Every piece is equally dressed up' : null);
  // Formal is a floor, not a midpoint: overshooting a dress code is safer than undershooting it.
  const off = avg(levels) - target;
  add(-(off < 0 ? 7 : 4) * Math.abs(off), 'dresscode');

  // Tailoring stays on in warm weather: a formal dress code asks for the jacket, and a suit has to match.
  const jacket = items.find(i => ['Suit jacket', 'Blazer'].includes(i.type));
  if (ctx.occasion === 'Formal' && !by('full')) add(jacket ? 16 : 0, 'dresscode', `${jacket?.type} for the dress code`);
  if (jacket?.type === 'Suit jacket' && bottom) {
    if (bottom.type !== 'Suit pants') add(-10, 'dresscode');
    else if (mainColor(jacket) === mainColor(bottom)) add(8, 'dresscode', 'Matching suit');
    else add(-15, 'dresscode');
  }

  if (bottom?.type === 'Suit pants' && !jacket) add(-8, 'dresscode');

  if (ctx.tempF != null) {
    const feels = ctx.tempF + (ctx.occasion === 'Athletic' ? 15 : 0);
    const gap = items.reduce((n, i) => n + warmth(i), 0) - warmthNeeded(feels);
    add(8 - 5 * Math.abs(gap), 'warmth', Math.abs(gap) <= 1.6 ? `Right for ${ctx.tempLabel ?? Math.round(ctx.tempF) + '°F'}` : null);
  } else {
    add(-2 * Math.max(0, core.length - 4), 'warmth');
  }
  if (ctx.rain) {
    const dry = items.filter(i => typeOf(i).wet);
    if (dry.length) add(3 * dry.length, 'warmth', `${dry[0].type} for the rain`);
    if (shoes?.materials?.some(m => m === 'Suede' || m === 'Canvas')) add(-10, 'warmth');
  }

  const z = ctx.weights.size ? traits(items, ctx.occasion).reduce((n, t) => n + (ctx.weights.get(t) ?? 0), 0) : 0;
  add(30 * Math.tanh(z), 'learned', z > 0.15 ? 'Close to outfits you liked' : null);

  for (const i of core) {
    if (i.favorite) add(1.5, 'favorite');
    const days = ctx.daysSince(i.id);
    const reusable = ['shoes', 'outer'].includes(slot(i)) ? 0.25 : 1;
    if (days < 7) add(-(7 - days) * 1.6 * reusable, 'recent');
    // In a suitcase, shoes, coats and pants earn their space by being worn again. Tops need a wash.
    const worn = ctx.packed?.get(i.id) ?? 0;
    if (worn) add(['top', 'full'].includes(slot(i)) ? -14 * worn : slot(i) === 'bottom' ? 14 - 6 * worn : 12, 'packed');
  }
  return { score: s, reasons: reasons.sort((a, b) => b.pts - a.pts).slice(0, 4).map(r => r.text) };
}

export const outfitKey = items => items.filter(i => slot(i) !== 'accessory').map(i => i.id).sort().join('+');

/**
 * Picks outfits for an occasion.
 * ctx: { occasion, tempF, rain, sunny, mustInclude, skip:Set<outfitKey>, today:Date }
 * Returns { outfits: [{ items, score, reasons }], missing: [slot] }.
 */
export function suggest(items, feedback, ctx, count = 8) {
  const { occasion, mustInclude: must } = ctx;
  const today = ctx.today ?? new Date();
  const lastWorn = new Map();
  for (const f of feedback) if (f.kind === 'wear') for (const id of f.items) lastWorn.set(id, Math.max(lastWorn.get(id) ?? 0, +new Date(f.date)));
  const c = { ...ctx, weights: learn(feedback), daysSince: id => lastWorn.has(id) ? Math.max(0, (today - lastWorn.get(id)) / 864e5) : Infinity };
  const passed = new Set(feedback.filter(f => f.kind === 'skip').map(f => f.items.filter(id => items.some(i => i.id === id && slot(i) !== 'accessory')).sort().join('+')));

  const feels = ctx.tempF == null ? null : ctx.tempF + (occasion === 'Athletic' ? 15 : 0);
  const usable = items.filter(i => {
    if (i.id === must?.id) return true;
    if (!(i.uses?.length ? i.uses : typeOf(i).uses).includes(occasion)) return false;
    if (feels == null) return true;
    if (['Shorts', 'Athletic shorts'].includes(i.type) && feels < 58) return false;
    if (['Sandals', 'Slides'].includes(i.type) && occasion !== 'Lounge' && (feels < 60 || ctx.rain)) return false;
    if (slot(i) === 'outer' && feels > 72 && !(ctx.rain && typeOf(i).wet)) return false;
    return true;
  });
  const pool = (name, extra = () => false) => {
    const all = usable.filter(i => slot(i) === name || extra(i));
    return must && all.some(i => i.id === must.id) ? all.filter(i => i.id === must.id) : all;
  };
  const layers = pool('layer');
  const mustIsLayer = must && slot(must) === 'layer';
  const tops = usable.filter(i => slot(i) === 'top' && (!must || slot(must) !== 'top' || i.id === must.id));
  const solos = must && slot(must) === 'top' ? [] : layers.filter(i => typeOf(i).solo);
  const bottoms = pool('bottom'), fulls = pool('full'), shoes = pool('shoes'), outers = pool('outer');

  const missing = [];
  if (!tops.length && !solos.length && !fulls.length) missing.push('top');
  if (!bottoms.length && !fulls.length) missing.push('bottom');
  if (!shoes.length) missing.push('shoes');
  if (missing.length) return { outfits: [], missing };

  // shortcut: keeps the best 80 partial outfits per step instead of trying every combination; raise it if a huge closet feels repetitive.
  // Partial outfits are scored without weather, because a missing coat would make them all look too cold.
  const KEEP = 80, dry = { ...c, tempF: null, rain: false };
  const best = list => list.map(o => [o, score(o, dry).score]).sort((a, b) => b[1] - a[1]).slice(0, KEEP).map(([o]) => o);
  let sets = [];
  if (!(must && slot(must) === 'full')) for (const b of bottoms) for (const t of [...tops, ...solos]) sets.push([t, b]);
  if (!(must && ['top', 'bottom'].includes(slot(must)))) for (const f of fulls) sets.push([f]);
  sets = best(sets);
  sets = best(sets.flatMap(o => shoes.map(s => [...o, s])));
  sets = sets.flatMap(o => {
    const canLayer = slot(o[0]) !== 'layer';
    const opts = canLayer ? layers.map(l => [...o, l]) : [];
    return mustIsLayer && canLayer ? opts : [o, ...opts];
  });
  const mustOuter = must && slot(must) === 'outer';
  sets = sets.flatMap(o => [...(mustOuter ? [] : [o]), ...outers.map(x => [...o, x])]);
  const ranked = sets.filter(o => !ctx.skip?.has(outfitKey(o)) && !passed.has(outfitKey(o)))
    .map(o => ({ items: o, ...score(o, c) })).sort((a, b) => b.score - a.score);

  // Show variety: an outfit loses points for each piece already on screen.
  const chosen = [], shown = new Map();
  while (chosen.length < count && ranked.length) {
    let top = 0, topValue = -Infinity;
    for (let i = 0; i < ranked.length; i++) {
      if (ranked[i].score <= topValue) break;
      const v = ranked[i].score - ranked[i].items.reduce((n, x) => n + (x.id === must?.id ? 0 : 5 * (shown.get(x.id) ?? 0)), 0);
      if (v > topValue) { topValue = v; top = i; }
    }
    const [o] = ranked.splice(top, 1);
    o.items.forEach(x => shown.set(x.id, (shown.get(x.id) ?? 0) + 1));
    chosen.push(finish(o, usable, c, must));
  }
  return { outfits: chosen, missing: [] };
}

/**
 * Plans a trip out of as few pieces as it can. `days` is a list of { occasion, tempF, rain, sunny }.
 * Returns { days: [{ items, reasons } or null], bag: Map<id, times worn>, missing: [{ occasion, slots }] }.
 */
export function pack(items, feedback, days) {
  const bag = new Map(), done = new Set(), missing = [];
  const plans = days.map(d => {
    const packedTypes = new Set(items.filter(i => bag.has(i.id) && slot(i) === 'accessory').map(i => i.type));
    // One watch, bag or cologne is enough for a trip. Belts and ties have to match the outfit.
    const mine = items.filter(i => slot(i) !== 'accessory' || ['Belt', 'Tie'].includes(i.type) || bag.has(i.id) || !packedTypes.has(i.type));
    const ctx = { ...d, packed: bag };
    const fresh = suggest(mine, feedback, { ...ctx, skip: done }, 1);
    const plan = fresh.outfits[0] ?? suggest(mine, feedback, ctx, 1).outfits[0];
    if (!plan) { if (fresh.missing.length && !missing.some(m => m.occasion === d.occasion)) missing.push({ occasion: d.occasion, slots: fresh.missing }); return null; }
    done.add(outfitKey(plan.items));
    for (const i of plan.items) bag.set(i.id, (bag.get(i.id) ?? 0) + 1);
    return plan;
  });
  return { days: plans, bag, missing };
}

const STAPLES = [['T-shirt', 'White'], ['T-shirt', 'Black'], ['Casual shirt', 'Light blue'], ['Dress shirt', 'White'], ['Sweater', 'Gray'], ['Blazer', 'Navy'], ['Light jacket', 'Olive'],
  ['Jeans', 'Blue'], ['Jeans', 'Black'], ['Chinos', 'Beige'], ['Dress pants', 'Gray'], ['Sneakers', 'White'], ['Boots', 'Brown'], ['Loafers', 'Brown'], ['Dress shoes', 'Black']];
/**
 * What the closet lacks. Returns { occasions: [{ occasion, slots }], warm, rain, adds: [{ name, outfits }] }:
 * occasions it can't dress for, whether a warm coat or rain-ready piece is missing, and the basics that go with the most of what's there.
 */
export function gaps(items, feedback) {
  const best = (list, occasion, must, count) => suggest(list, feedback, { occasion, mustInclude: must }, count);
  // Coats go over nearly anything and multiply the combinations, so they are left out of the counting.
  const indoors = items.filter(i => slot(i) !== 'outer');
  const now = Object.fromEntries(Object.keys(OCCASIONS).map(o => [o, best(indoors, o, null, 8)]));
  const adds = STAPLES.filter(([type, color]) => !items.some(i => i.type === type && family(mainColor(i)) === family(color))).map(([type, color]) => {
    const piece = { id: 'new', name: `${color} ${type}`, type, colors: [color], fit: 'Regular', pattern: 'Solid', uses: [], materials: [] };
    // Only outfits about as good as the ones the closet already makes count.
    const outfits = typeOf(piece).uses.reduce((n, o) => n + best([...indoors, piece], o, piece, 40).outfits.filter(x => x.score >= (now[o].outfits.at(-1)?.score ?? 0)).length, 0);
    return { name: piece.name, outfits };
  }).filter(a => a.outfits > 1).sort((a, b) => b.outfits - a.outfits).slice(0, 4);
  return {
    occasions: Object.entries(now).filter(([, r]) => r.missing.length).map(([occasion, r]) => ({ occasion, slots: r.missing })),
    warm: !items.some(i => slot(i) === 'outer' && warmth(i) >= 5), rain: !items.some(i => typeOf(i).wet), adds,
  };
}

/** How well a cologne suits the weather and occasion: above 0 fits, below 0 is too light or too heavy. */
function scentFit(cologne, c) {
  const leans = (cologne.scents ?? []).map(s => SCENTS[s] ?? 0);
  if (!leans.length) return 0;
  const heat = c.tempF == null ? 0 : Math.max(-1, Math.min(1, (c.tempF - 60) / 15));
  return avg(leans) * (heat + ({ 'Night out': -0.4, Work: 0.4 }[c.occasion] ?? 0));
}

function finish(outfit, usable, c, must) {
  const has = type => outfit.items.some(i => i.type === type);
  const level = avg(outfit.items.map(i => typeOf(i).formality));
  const cold = c.tempF != null && c.tempF < 42, active = c.occasion === 'Athletic';
  const wanted = {
    Belt: ['Jeans', 'Chinos', 'Dress pants', 'Suit pants'].some(has) && level >= 2,
    Tie: has('Dress shirt') && (c.occasion === 'Formal' || has('Suit jacket')),
    Beanie: cold && level < 3, Gloves: cold, Scarf: cold && !active,
    Sunglasses: c.sunny && level < 3, Cap: c.sunny && level < 2 && !cold,
    Cologne: true, Watch: level >= 1.5 && !active, Bag: level >= 1.5 && !active, Jewelry: level >= 2 && !active,
  };
  if (must && slot(must) === 'accessory') wanted[must.type] = true;
  const items = [...outfit.items];
  const shoeFamily = family(mainColor(items.find(i => slot(i) === 'shoes') ?? {}));
  const notes = [];
  for (const [type, want] of Object.entries(wanted)) {
    if (!want) continue;
    let options = usable.filter(i => i.type === type);
    if (type === must?.type) options = [must];
    if (type === 'Belt' && shoeFamily && options[0] !== must) {
      // White sneakers have no matching belt, so any belt will do; brown with black will not.
      const match = options.filter(i => family(mainColor(i)) === shoeFamily);
      if (match.length || ['black', 'brown'].includes(shoeFamily)) options = match;
      if (match.length) notes.push('Belt matches the shoes');
    }
    const extra = i => type !== 'Cologne' ? 0 : 12 * scentFit(i, c) + (i.favorite ? 1.5 : 0) - Math.max(0, 3 - c.daysSince(i.id));
    const pick = options.map(i => [i, score([...items, i], { ...c, tempF: null }).score + extra(i)]).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (pick) items.push(pick);
    if (pick && type === 'Cologne' && c.tempF != null && Math.abs(c.tempF - 60) >= 8 && scentFit(pick, { tempF: c.tempF }) > 0) {
      const warm = c.tempF > 60;
      notes.push(`${pick.scents.find(s => warm ? SCENTS[s] > 0 : SCENTS[s] < 0)} scent for ${warm ? 'warm' : 'cool'} weather`);
    }
  }
  return { ...outfit, items, reasons: [...outfit.reasons.slice(0, 4 - notes.length), ...notes] };
}

/** The strongest things the learner has picked up, in words. */
export function learned(feedback, items) {
  const name = new Map(items.map(i => [i.id, i.name]));
  const weights = learn(feedback);
  const rows = [...weights].flatMap(([t, weight]) => {
    const [kind, ...rest] = t.split(':'), value = rest.join(':');
    if (kind === 'item') return name.has(value) ? [{ text: name.get(value), weight }] : [];
    // Only worth saying when it differs from how you feel about that piece in general.
    if (kind in OCCASIONS) return weight * (weights.get(`type:${value}`) ?? 0) > 0 ? [] : [{ text: `${value} for ${kind.toLowerCase()}`, weight }];
    return [{ text: value[0].toUpperCase() + value.slice(1), weight }];
  }).sort((a, b) => b.weight - a.weight);
  return { likes: rows.filter(r => r.weight > 0.05).slice(0, 12), dislikes: rows.filter(r => r.weight < -0.05).reverse().slice(0, 12) };
}
