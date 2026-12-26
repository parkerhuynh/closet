// Guesses what a photo shows, on this computer, with a model that ships inside the app (see model/README.md).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const SIDE = 224;
const MEAN = [0.48145466, 0.4578275, 0.40821073], SPREAD = [0.26862954, 0.26130258, 0.27577711];
const here = f => fileURLToPath(new URL(`model/${f}`, import.meta.url));

let ready;
const open = async () => {
  const [{ default: ort }, labels] = await Promise.all([import('onnxruntime-node'), readFile(here('labels.json'), 'utf8').then(JSON.parse)]);
  return { ort, labels, session: await ort.InferenceSession.create(here('clothes.onnx')) };
};
const best = (labels, seen) => {
  const points = Object.entries(labels).map(([name, v]) => [name, Math.exp(100 * v.reduce((s, x, i) => s + x * seen[i], 0))]), total = points.reduce((s, [, p]) => s + p, 0);
  const [name, p] = points.sort((a, b) => b[1] - a[1])[0];
  return { name, sure: p / total };
};

/** `rgb` is a 224 by 224 photo, three bytes a pixel. */
export async function recognize(rgb) {
  if (rgb.length !== SIDE * SIDE * 3) throw new Error('Wrong photo size');
  ready ??= open().catch(err => { ready = null; throw err; });
  const { ort, labels, session } = await ready;
  const input = new Float32Array(rgb.length), plane = SIDE * SIDE;
  for (let i = 0; i < rgb.length; i++) input[(i % 3) * plane + Math.floor(i / 3)] = (rgb[i] / 255 - MEAN[i % 3]) / SPREAD[i % 3];
  const { embedding } = await session.run({ image: new ort.Tensor('float32', input, [1, 3, SIDE, SIDE]) });
  const type = best(labels.types, embedding.data), pattern = best(labels.patterns, embedding.data);
  // Shadows and creases pass for camo or checks unless the model is sure.
  return { type: type.name, pattern: pattern.sure > 0.8 ? pattern.name : 'Solid' };
}
