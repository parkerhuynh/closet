/** Builds an element. Text always goes in as text, so names from shop pages can't inject markup. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k === 'className' ? 'class' : k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return el;
}

// On the Mac, requests go straight to the app. On a phone, they go over Wi-Fi to the Mac.
export const onPhone = !window.desktop;
const pack = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return { $bytes: btoa(s) }; };
async function remote(name, args) {
  let r;
  try { r = await fetch(`../api/${name}`, { method: 'POST', body: JSON.stringify(args.map(a => a instanceof Uint8Array ? pack(a) : a)) }); } catch { r = null; }
  if (r?.status === 404) throw new Error('This phone is no longer connected. Scan the code in Settings on your Mac again.');
  if (!r?.ok) throw new Error("Your Mac can't be reached. Check that Closet is open, the Mac is awake, and both are on the same Wi-Fi.");
  const out = await r.json();
  if (out.value?.$bytes !== undefined) out.value = Uint8Array.from(atob(out.value.$bytes), c => c.charCodeAt(0));
  return out;
}
export function onChange(fn) {
  if (!onPhone) return window.desktop.onChange(fn);
  let first = true;
  const live = new EventSource('../changes');
  live.onmessage = fn;
  live.onopen = () => { if (!first) fn(); first = false; };
}

// crypto.randomUUID only exists on https pages, and the phone's connection to the Mac is plain http.
export const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join('');

export async function call(name, ...args) {
  const { value, error, detail } = await (onPhone ? remote(name, args) : window.desktop[name](...args));
  if (error !== undefined) throw new Error(error ?? `Something went wrong: ${detail}`);
  return value;
}

let timer;
export function toast(text, undo) {
  const box = document.getElementById('toast');
  box.replaceChildren(text, ...(undo ? [h('button', { onclick: () => { box.replaceChildren(); undo(); } }, 'Undo')] : []));
  clearTimeout(timer);
  timer = setTimeout(() => box.replaceChildren(), undo ? 8000 : 5000);
}
