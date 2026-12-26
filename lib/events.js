// Which kind of outfit a calendar event calls for, from the words in it.
const WORDS = [
  ['Lounge', /\bwfh\b|work from home|stay home|movie night in|nap\b/],
  ['Formal', /wedding|gala|black[- ]tie|funeral|memorial service|ceremony|formal|prom\b|opera|symphony|graduation|banquet|cocktail|awards?\b|debate|tournament|quincea|bar mitzvah|bat mitzvah/],
  ['Athletic', /\bgym\b|workout|work out|\brun(ning)?\b|yoga|pilates|spin class|cross ?fit|soccer|basketball|football practice|tennis|pickleball|swim|training session|\blift(ing)?\b|marathon|5k|volleyball|track practice|\bgolf/],
  ['Outdoors', /hik(e|ing)|camping|picnic|beach|\bpark\b|bbq|barbecue|fishing|ski(ing)?\b|snowboard|garden/],
  ['Night out', /dinner|date night|\bdate\b|drinks|\bbar\b|party|concert|club\b(?! meeting)|theat(er|re)|birthday|happy hour|show\b|restaurant/],
  ['Work', /interview|meeting|office|client|presentation|conference|stand-?up|1:1|one[- ]on[- ]one|review|networking|internship|\bwork\b|seminar|pitch/],
  ['Casual', /lunch|coffee|brunch|movie|class\b|school|study|errand|shopping|dentist|doctor|appointment|haircut|museum|game\b/],
];
export function occasionFor(event, saved = {}) {
  const fixed = saved[event.title.trim().toLowerCase()];
  if (fixed) return fixed;
  const match = text => WORDS.find(([, re]) => re.test(text.toLowerCase()))?.[0];
  return match(event.title) ?? match(event.place ?? '') ?? null;
}
