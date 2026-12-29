// Understands a few plain sentences by looking for words, not with AI: a plan, a trip, or "do I own white sneakers?".
import { occasionFor } from './events.js';

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const MAX_DAYS = 14;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NUMBER = `(\\d+|${Object.keys(NUMBERS).join('|')})`;

/** The day a sentence names, or null. */
export function readDate(text, now = new Date()) {
  const t = text.toLowerCase(), d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const month = t.match(new RegExp(`\\b(${MONTHS.join('|')})[a-z]* (\\d{1,2})\\b`));
  if (month) {
    const named = new Date(d.getFullYear(), MONTHS.indexOf(month[1]), +month[2], 12);
    if (named < d) named.setFullYear(named.getFullYear() + 1);
    return dayKey(named);
  }
  if (/\b(tonight|today)\b/.test(t)) return dayKey(d);
  if (/\btomorrow\b/.test(t)) { d.setDate(d.getDate() + 1); return dayKey(d); }
  const week = DAYS.findIndex(name => new RegExp(`\\b${name}\\b`).test(t));
  if (week < 0) return null;
  d.setDate(d.getDate() + (week - d.getDay() + 7) % 7);
  return dayKey(d);
}

// A "no" has to be right, so a question also counts pieces filed under a closer name.
const ALSO = { jacket: /outerwear|blazer/, coat: /outerwear/, pant: /jeans|chinos|joggers|leggings/, trouser: /pants|chinos/, sneaker: /running shoes/, trainer: /sneakers|running shoes/, perfume: /cologne/ };
/** Whether a piece, described in lowercase words, fits a search. */
export const fits = (text, { asked, words }) => words.every(w => text.includes(w) || (asked && ALSO[w]?.test(text)));

/** What the search box should look for, and whether it was asked as a question. */
export function readSearch(text) {
  const t = text.toLowerCase().replace(/[?.!,]/g, ' ').trim();
  const asked = /^(do|did) i (already )?(own|have)\b|^have i got\b|^how many\b/.test(t);
  const words = (asked ? t.replace(/^((do|did) i (already )?(own|have)|have i got|how many)\b/, '').replace(/\b(do|i|own|have|any|some|a|an|the|my|pairs?|of|already|got)\b/g, ' ') : t).split(/\s+/).filter(Boolean);
  // A question is about whole things, so "shirts" also finds "shirt".
  return { asked, words: asked ? words.map(w => /[^s]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w) : words };
}

/** { trip: { days, city, start, occasion } }, { search }, { gaps } or { plan: { title, occasion, start, end } }. */
export function readAsk(text, saved, now = new Date()) {
  const t = text.toLowerCase().trim();
  if (readSearch(text).asked) return { search: text };
  if (/\bgaps?\b|\bmissing\b|\bshould i (buy|get|add)\b/.test(t)) return { gaps: true };
  const count = t.match(new RegExp(`\\b${NUMBER}[ -](day|night|week)s?\\b`)), weekend = /\bweekend\b/.test(t);
  if (/\bpack(ing)?\b|\btrip\b/.test(t) || ((count || weekend) && /\b(in|to)\b/.test(t))) {
    const n = count ? NUMBERS[count[1]] ?? +count[1] : 0;
    const days = !count ? 3 : count[2] === 'week' ? n * 7 : count[2] === 'night' ? n + 1 : n;
    const isMonth = w => MONTHS.some(m => new RegExp(`^${m}[a-z]*$`, 'i').test(w)), end = String.raw`(?=\s+(?:for|from|on|in|starting|leaving|next|this|tomorrow|today)\b|[,;?!]|\.?\s*$)`;
    const places = [`\\b(?:in|to)\\s+(\\p{L}[\\p{L} .'’-]*?)${end}`, `\\bfor\\s+(\\p{Lu}[\\p{L} .'’-]*?)${end}`].flatMap((re, i) => [...text.replace(/\bto pack\b/i, '').matchAll(new RegExp(re, i ? 'gu' : 'giu'))].map(m => m[1].trim()));
    const city = places.find(w => !isMonth(w)) ?? null;
    return { trip: { days: Math.max(1, Math.min(MAX_DAYS, days)), city, start: readDate(text, now), occasion: occasionFor({ title: city ? text.replace(city, '') : text }) ?? 'Casual' } };
  }
  const date = readDate(text, now) ?? dayKey(now), clock = t.match(/\b(\d{1,2})(?::\d\d)? ?([ap])m\b/);
  const hour = clock ? +clock[1] % 12 + (clock[2] === 'p' ? 12 : 0) : /tonight|dinner|evening|night|drinks|party|concert/.test(t) ? 18 : /breakfast|morning/.test(t) ? 8 : /lunch|brunch/.test(t) ? 12 : null;
  const at = h => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).toISOString();
  return { plan: { title: text.trim(), date, occasion: occasionFor({ title: text }, saved), allDay: hour == null, start: at(hour ?? 0), end: at(Math.min(23, (hour ?? 20) + 3)) } };
}
