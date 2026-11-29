/**
 * Stage (a) verification: render loop + pointer system, against the production build.
 *   npm run build && npm run verify:a
 * Uses installed Chrome with the real GPU. Exits non-zero on any failed check.
 */
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

// Stage (a) checks run on the pointer test field; the realistic scene is checked separately.
const URL = 'http://127.0.0.1:4180/?debug&scene=debug';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? `  — ${detail}` : ''}`);
};

const server = spawn('npx', ['vite', 'preview', '--port', '4180', '--strictPort'], { shell: true, stdio: 'ignore' });
const until = async (fn, ms = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      if (await fn()) return true;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};
await until(async () => (await fetch('http://127.0.0.1:4180/')).ok);

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const S = (page, expr) => page.evaluate(expr);
try {
  // ---------------------------------------------------------------- desktop / mouse, DPR 3
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => window.__experience?.loop.stats.frames > 30);

  const dpr = await S(page, () => window.__experience.gl.renderer.getPixelRatio());
  check('DPR capped at 2 on a 3x screen', dpr === 2, `pixelRatio=${dpr}`);

  // Mouse move → raw snaps immediately, ndc lags behind (weighty lerp), then converges.
  await page.mouse.move(640, 400);
  await page.waitForTimeout(300);
  await page.mouse.move(1100, 150, { steps: 1 });
  const lag = await S(page, () => {
    const p = window.__experience.pointer;
    return { raw: p.raw.toArray(), ndc: p.ndc.toArray(), vel: p.velocity.length() };
  });
  const dist = Math.hypot(lag.raw[0] - lag.ndc[0], lag.raw[1] - lag.ndc[1]);
  check('ndc lags behind the raw pointer right after a move (lerp)', dist > 0.2, `gap=${dist.toFixed(3)}`);
  await page.waitForTimeout(80);
  const midVel = await S(page, () => window.__experience.pointer.velocity.length());
  check('velocity is non-zero while the lerped pointer travels', midVel > 0.001, `|v|=${midVel.toFixed(4)}`);
  await page.waitForTimeout(1500);
  const settled = await S(page, () => {
    const p = window.__experience.pointer;
    return { gap: p.raw.distanceTo(p.ndc), vel: p.velocity.length(), active: p.active, hover: p.hover, world: p.world.toArray() };
  });
  check('ndc converges on the raw pointer', settled.gap < 0.005, `gap=${settled.gap.toFixed(5)}`);
  check('velocity decays to ~0 at rest', settled.vel < 0.0005, `|v|=${settled.vel.toFixed(5)}`);
  check('mouse: active + hover', settled.active && settled.hover);
  check('pointer.world projected onto the z=0 plane, upper-right quadrant', Math.abs(settled.world[2]) < 1e-6 && settled.world[0] > 0 && settled.world[1] > 0, settled.world.map((v) => v.toFixed(2)).join(', '));

  // Mouse leaves the window → inactive.
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null, pointerType: 'mouse' })));
  check('mouse leaving the window → active=false', !(await S(page, () => window.__experience.pointer.active)));

  // Resize → renderer + camera aspect follow.
  await page.setViewportSize({ width: 900, height: 900 });
  await page.waitForTimeout(200);
  const rs = await S(page, () => ({ size: { ...window.__experience.gl.size }, aspect: window.__experience.world.camera.aspect }));
  check('resize updates size and camera aspect', rs.size.width === 900 && Math.abs(rs.aspect - 1) < 1e-6, `${rs.size.width}x${rs.size.height} aspect=${rs.aspect}`);

  // Tab hidden → loop pauses; visible → resumes without a dt spike.
  const cdp = await ctx.newCDPSession(page);
  const f0 = await S(page, () => window.__experience.loop.stats.frames);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const fHidden = await S(page, () => window.__experience.loop.stats.frames);
  await page.waitForTimeout(700);
  const fAfter = await S(page, () => window.__experience.loop.stats.frames);
  check('loop pauses while the tab is hidden', fAfter - fHidden <= 1 && fHidden >= f0, `frames during 700 ms hidden: ${fAfter - fHidden}`);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  const resumed = await S(page, () => ({ frames: window.__experience.loop.stats.frames, dt: window.__experience.loop.stats.dt, running: window.__experience.loop.stats.running }));
  check('loop resumes when visible, no dt spike', resumed.running && resumed.frames > fAfter && resumed.dt < 0.05, `dt=${(resumed.dt * 1000).toFixed(1)} ms`);

  // FPS on the real GPU.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2000);
  const fps = await S(page, () => window.__experience.loop.stats.fps);
  check('frame rate (real GPU, 1440×900 @2x)', fps >= 55, `${fps.toFixed(1)} fps`);

  await page.mouse.move(500, 500);
  await page.waitForTimeout(100);
  await page.mouse.move(820, 420, { steps: 8 });
  await page.waitForTimeout(120);
  await page.screenshot({ path: process.env.SHOT ?? 'stage-a.png' });
  check('no console errors or warnings (desktop)', logs.length === 0, logs.join(' | '));
  await ctx.close();

  // ---------------------------------------------------------------- touch device
  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const tp = await tctx.newPage();
  const tlogs = [];
  tp.on('console', (m) => ['error', 'warning'].includes(m.type()) && tlogs.push(`${m.type()}: ${m.text()}`));
  await tp.goto(URL);
  await tp.waitForFunction(() => window.__experience?.loop.stats.frames > 30);
  const tcdp = await tctx.newCDPSession(tp);
  const touch = (type, x, y) => tcdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 100, 600);
  await tp.waitForTimeout(50);
  const t1 = await S(tp, () => ({ active: window.__experience.pointer.active, hover: window.__experience.pointer.hover, type: window.__experience.pointer.type }));
  check('touch: finger down → active, no hover', t1.active && !t1.hover && t1.type === 'touch', JSON.stringify(t1));
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', 100 + i * 25, 600 - i * 40);
    await tp.waitForTimeout(16);
  }
  // The page scrolls, so an upward drag must scroll it (the browser takes the gesture and cancels the
  // pointer), and the pointer must follow the finger until that happens.
  const t2 = await S(tp, () => ({ raw: window.__experience.pointer.raw.toArray(), scrollY: window.scrollY }));
  check(
    'touch: drag tracks the finger, then scrolls the page',
    t2.raw[0] > -0.6 && t2.scrollY > 50,
    `raw=${t2.raw.map((v) => v.toFixed(2))} scrollY=${Math.round(t2.scrollY)}`,
  );
  await touch('touchEnd');
  await tp.waitForTimeout(50);
  check('touch: finger up → inactive', !(await S(tp, () => window.__experience.pointer.active)));
  const tdpr = await S(tp, () => window.__experience.gl.renderer.getPixelRatio());
  check('mobile DPR capped at 2', tdpr === 2, `pixelRatio=${tdpr}`);
  check('no console errors or warnings (touch)', tlogs.length === 0, tlogs.join(' | '));
  await tctx.close();
} finally {
  await browser.close();
  server.kill();
  if (process.platform === 'win32') spawn('cmd', ['/c', 'for /f "tokens=5" %a in (\'netstat -ano ^| findstr :4180 ^| findstr LISTENING\') do taskkill /F /PID %a'], { stdio: 'ignore' });
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
