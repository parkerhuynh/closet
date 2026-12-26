// Guesses what a photo shows and finds its backdrop, on this computer, with models that ship inside the app (see model/README.md).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const SIDE = 224, CUT_SIDE = 1024;
const MEAN = [0.48145466, 0.4578275, 0.40821073], SPREAD = [0.26862954, 0.26130258, 0.27577711];
const here = f => fileURLToPath(new URL(`model/${f}`, import.meta.url));

const opened = {};
// Without `enableCpuMemArena: false` the second cutout asks for one block of memory too big for Electron, which then quits.
const open = file => opened[file] ??= import('onnxruntime-node').then(async ({ default: ort }) => ({ ort, session: await ort.InferenceSession.create(here(file), { enableCpuMemArena: false }) }))
  .catch(err => { delete opened[file]; throw err; });
/** Runs a model on a square photo, three bytes a pixel. */
async function look(file, rgb, side, mean, spread) {
  if (rgb.length !== side * side * 3) throw new Error('Wrong photo size');
  const { ort, session } = await open(file), input = new Float32Array(rgb.length), plane = side * side;
  for (let i = 0; i < rgb.length; i++) input[(i % 3) * plane + Math.floor(i / 3)] = (rgb[i] / 255 - mean[i % 3]) / spread[i % 3];
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, side, side]) });
  return out[session.outputNames[0]].data;
}
const best = (labels, seen) => {
  const points = Object.entries(labels).map(([name, v]) => [name, Math.exp(100 * v.reduce((s, x, i) => s + x * seen[i], 0))]), total = points.reduce((s, [, p]) => s + p, 0);
  const [name, p] = points.sort((a, b) => b[1] - a[1])[0];
  return { name, sure: p / total };
};

/** `rgb` is a 224 by 224 photo, three bytes a pixel. */
export async function recognize(rgb) {
  const [labels, seen] = await Promise.all([readFile(here('labels.json'), 'utf8').then(JSON.parse), look('clothes.onnx', rgb, SIDE, MEAN, SPREAD)]);
  const type = best(labels.types, seen), pattern = best(labels.patterns, seen);
  // Shadows and creases pass for camo or checks unless the model is sure.
  return { type: type.name, pattern: pattern.sure > 0.8 ? pattern.name : 'Solid' };
}

/** `rgb` is a 1024 by 1024 photo. Returns one byte a pixel: 0 for the backdrop, 255 for the thing in front of it. */
export const findCutOut = async rgb => Uint8Array.from(await look('cutout.onnx', rgb, CUT_SIDE, [0.5, 0.5, 0.5], [1, 1, 1]), v => Math.round(Math.min(1, Math.max(0, v)) * 255));
