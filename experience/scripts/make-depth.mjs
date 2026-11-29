/**
 * Turns a still image into a 2.5D hero:
 *   1. a web-optimised JPG of the image
 *   2. a depth map estimated with Depth Anything V2 (small) via transformers.js, run locally
 *      in headless Chrome (the image never leaves this machine; the model is fetched from Hugging Face once).
 *
 *   node scripts/make-depth.mjs <input image> [outDir=src/assets/hero] [name=wolf]
 * Writes <outDir>/<name>.jpg and <outDir>/<name>-depth.png (white = near, black = far).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [, , input, outDir = 'src/assets/hero', name = 'wolf'] = process.argv;
if (!input) {
  console.error('usage: node scripts/make-depth.mjs <image> [outDir] [name]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const mime = extname(input).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
const src = `data:${mime};base64,${readFileSync(input).toString('base64')}`;

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
await page.goto('about:blank');

const out = await page.evaluate(async (src) => {
  const { pipeline, RawImage } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2');
  const img = await RawImage.fromURL(src);

  // 1) Optimised JPG of the source.
  const el = new Image();
  el.src = src;
  await el.decode();
  const c = document.createElement('canvas');
  c.width = el.naturalWidth;
  c.height = el.naturalHeight;
  c.getContext('2d').drawImage(el, 0, 0);
  const jpg = c.toDataURL('image/jpeg', 0.9);

  // 2) Depth (relative inverse depth: bright = near).
  const estimator = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device: 'wasm', dtype: 'q8' });
  const { depth } = await estimator(img);
  const d = depth.resize(img.width, img.height);
  const dc = document.createElement('canvas');
  dc.width = d.width;
  dc.height = d.height;
  const ctx = dc.getContext('2d');
  const id = ctx.createImageData(d.width, d.height);
  for (let i = 0; i < d.width * d.height; i++) {
    const v = d.data[i * d.channels];
    id.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(id, 0, 0);
  return { jpg, depth: dc.toDataURL('image/png'), w: img.width, h: img.height };
}, src);

const save = (file, dataUrl) => writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
save(resolve(outDir, `${name}.jpg`), out.jpg);
save(resolve(outDir, `${name}-depth.png`), out.depth);
await browser.close();
console.log(`wrote ${outDir}/${name}.jpg and ${name}-depth.png (${out.w}×${out.h})`);
