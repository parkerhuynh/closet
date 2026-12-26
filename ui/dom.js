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

export async function call(name, ...args) {
  const { value, error, detail } = await window.desktop[name](...args);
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
