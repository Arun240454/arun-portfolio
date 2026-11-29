/**
 * Smoothness check: sweeps the mouse over the hero and wheel-scrolls through the whole journey while
 * recording main-thread long tasks (≥ 50 ms — what makes a cursor feel stuck) and the frame rate.
 * Runs against the dev server (npm run dev).
 *   node scripts/verify-smoothness.mjs [outDir-for-screenshots]
 */
import { chromium } from '@playwright/test';

const outDir = process.argv[2];
const URL = process.env.URL ?? 'http://127.0.0.1:5180/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(URL);
await page.waitForFunction(() => window.__experience?.loop.stats.frames > 60, null, { timeout: 60000 });
await page.waitForTimeout(3500); // past warm-up
await page.evaluate(() => {
  window.__long = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask' });
});

// 1) Cursor sweeps across the hero (particles react under the cursor).
for (let i = 0; i < 4; i++) {
  await page.mouse.move(200, 300, { steps: 25 });
  await page.mouse.move(1250, 650, { steps: 25 });
}
if (outDir) await page.screenshot({ path: `${outDir}/smooth-cursor.png` });
const fpsHero = await page.evaluate(() => window.__experience.loop.stats.fps);

// 2) Wheel-scroll through the whole journey and into the content while moving the mouse.
const frames = [];
for (let i = 0; i < 60; i++) {
  await page.mouse.wheel(0, 110);
  await page.mouse.move(400 + (i % 30) * 25, 280 + (i % 6) * 50);
  await page.waitForTimeout(45);
  if (i % 10 === 9) frames.push(Math.round(await page.evaluate(() => window.__experience.loop.stats.fps)));
}
await page.waitForTimeout(1500);
const result = await page.evaluate(() => ({ longTasks: window.__long, scrollY: Math.round(scrollY), dpr: window.__experience.gl.size.dpr }));
await browser.close();

const worst = Math.max(0, ...result.longTasks);
console.log(`fps hero ${Math.round(fpsHero)} | while scrolling ${frames.join(', ')} | dpr ${result.dpr} | scrolled to ${result.scrollY}px`);
console.log(`main-thread long tasks: ${result.longTasks.length ? `${result.longTasks.join(', ')} ms (worst ${worst} ms)` : 'none'}`);
console.log(logs.length ? `console: ${logs.join(' | ')}` : 'no console errors or warnings');
process.exit(logs.length || worst > 100 ? 1 : 0);
