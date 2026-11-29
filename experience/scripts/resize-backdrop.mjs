/**
 * Downscales a large equirectangular JPG (e.g. Poly Haven's 8k tonemapped backplate, ~33 MB)
 * to a web-friendly size using headless Chrome's canvas — no native image libraries needed.
 *   node scripts/resize-backdrop.mjs <in.jpg> <out.jpg> [width=4096] [quality=0.85]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [, , input, output, w = '4096', q = '0.85'] = process.argv;
if (!input || !output) {
  console.error('usage: node scripts/resize-backdrop.mjs <in.jpg> <out.jpg> [width] [quality]');
  process.exit(1);
}
const width = Number(w);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('http://local.asset/in.jpg', (route) => route.fulfill({ body: readFileSync(input), contentType: 'image/jpeg' }));
await page.goto('about:blank');
const dataUrl = await page.evaluate(
  async ({ width, quality }) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = 'http://local.asset/in.jpg';
    await img.decode();
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round((img.naturalHeight / img.naturalWidth) * width);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  },
  { width, quality: Number(q) },
);
writeFileSync(output, Buffer.from(dataUrl.split(',')[1], 'base64'));
await browser.close();
console.log(`wrote ${output}`);
