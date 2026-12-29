/** True when version a ("1.0.10") is later than b ("1.0.9"). Anything that isn't a plain version is never newer. */
export function isNewer(a, b) {
  if (!/^\d+\.\d+\.\d+$/.test(a)) return false;
  const [x, y] = [a, b].map(v => v.split('.').map(Number)), at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}

/** The "- " lines of a release's description. The rest is for people reading it on GitHub. */
export const releaseNotes = body => String(body ?? '').split(/\r?\n/).filter(l => l.startsWith('- ')).map(l => l.slice(2).trim());
