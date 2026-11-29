/**
 * Responsive framing check for the photo hero: on every screen size the whole wolf (HERO.subject box)
 * must be on screen, with no console errors. Runs against the dev server (npm run dev).
 *   node scripts/verify-responsive.mjs [outDir-for-screenshots]
 */
import { chromium } from '@playwright/test';

const outDir = process.argv[2];
const URL = process.env.URL ?? 'http://127.0.0.1:5180/';
const sizes = [
  [1440, 900, 'laptop'],
  [1920, 1080, 'fhd'],
  [2560, 1080, 'ultrawide'],
  [1024, 1366, 'ipad-pro'],
  [768, 1024, 'tablet'],
  [390, 844, 'iphone'],
  [360, 740, 'android'],
  [844, 390, 'phone-landscape'],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const logs = [];
let failed = 0;
for (const [w, h, name] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900 });
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${name}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`${name}: ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => window.__experience?.loop.stats.frames > 40, null, { timeout: 60000 });
  // Check at rest and with the parallax pushed to two extremes (desktop only — touch has no hover).
  const positions = w >= 900 ? [[w / 2, h / 2], [2, 2], [w - 2, h - 2]] : [[w / 2, h / 2]];
  let worst = 0;
  for (const [x, y] of positions) {
    if (w >= 900) await page.mouse.move(x, y, { steps: 5 });
    await page.waitForTimeout(1600);
    const r = await page.evaluate(async () => {
      const { world } = window.__experience;
      const { HERO } = await import('/src/scenes/PhotoHeroScene.js');
      const photo = world.scene.children.find((o) => o.material?.uniforms?.uDepth);
      const cam = world.camera;
      cam.updateMatrixWorld();
      const { u0, u1, v0, v1 } = HERO.subject;
      return [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map(([u, v]) => {
        const p = cam.position.clone().set((u - 0.5) * HERO.aspect, 0.5 - v, 0);
        photo.localToWorld(p).project(cam);
        return Math.max(Math.abs(p.x), Math.abs(p.y));
      });
    });
    worst = Math.max(worst, ...r);
  }
  const ok = worst <= 1;
  if (!ok) failed++;
  console.log(`${ok ? '✔' : '✖'} ${name.padEnd(16)} ${`${w}×${h}`.padEnd(10)} whole wolf on screen (max |ndc| ${worst.toFixed(2)})`);
  if (outDir) await page.screenshot({ path: `${outDir}/resp-${name}.png` });
  await ctx.close();
}
await browser.close();
if (logs.length) {
  failed++;
  console.log(`✖ console:\n  ${logs.join('\n  ')}`);
} else console.log('✔ no console errors or warnings');
process.exit(failed ? 1 : 0);
