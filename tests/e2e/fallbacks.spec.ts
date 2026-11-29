import { expect, test, waitForApp } from './fixtures';

test.describe('no-WebGL fallback', () => {
  test('shows the static hero image and CSS snow when WebGL is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      const patched = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/i.test(type)) return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      };
      HTMLCanvasElement.prototype.getContext = patched as typeof orig;
    });
    await page.goto('/');
    await waitForApp(page);
    // Phones/tablets defer capability detection until the first interaction — scroll a little.
    await page.evaluate(() => window.scrollBy(0, 10));
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'fallback');
    await expect(page.locator('html')).toHaveAttribute('data-scene-reason', 'WebGL unavailable');
    await expect(page.locator('.hero__img')).toBeVisible();
    await expect(page.locator('.hero__img')).toHaveAttribute('alt', /snow wolf/);
    await expect(page.locator('.css-snow')).toBeVisible();
    await expect(page.locator('#scene-root canvas')).toHaveCount(0);
    // Content remains fully usable.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('?scene=off forces the fallback', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'fallback');
    await expect(page.locator('#scene-root canvas')).toHaveCount(0);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('disables particles, smooth scrolling and reveal animations', async ({ page }) => {
    await page.goto('/');
    await waitForApp(page);
    await expect(page.locator('.css-snow')).toBeHidden();
    // Lenis (smooth scroll) is never initialised.
    await expect(page.locator('html')).not.toHaveClass(/lenis/);
    // Content below the fold is immediately visible (no reveal-from-opacity-0).
    const opacity = await page
      .locator('#contact .step__content')
      .first()
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(opacity).toBe('1');
    expect(await page.locator('#contact .step__content').first().getAttribute('style')).toBeNull();
  });

  test('3D (when available) renders a still frame with no snow', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'WebGL in headless Chromium only');
    await page.goto('/?scene=full');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'static3d');
    await expect(page.locator('html')).toHaveClass(/scene-ready/, { timeout: 20_000 });
    await expect(page.locator('#scene-root canvas')).toHaveCount(1);
  });
});

test.describe('3D scene', () => {
  test('lazy-loads the wolf scene and hides the static fallback', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'software WebGL is available in headless Chromium');
    test.setTimeout(60_000);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    const res = await page.goto('/?scene=full');
    // The three.js chunk is not referenced by the initial HTML document.
    expect(await res!.text()).not.toMatch(/three-[\w-]+\.js/);
    await expect(page.locator('html')).toHaveClass(/scene-ready/, { timeout: 30_000 });
    await expect(page.locator('#scene-root canvas')).toHaveCount(1);
    await expect(page.locator('.hero__fallback')).toBeHidden();
    expect(requests.some((u) => u.endsWith('/models/snow-wolf.glb'))).toBe(true);
    expect(requests.some((u) => /draco_decoder-[\w-]+\.wasm$/.test(u))).toBe(true);
  });

  test('pauses rendering while the tab is hidden', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'software WebGL is available in headless Chromium');
    test.setTimeout(60_000);
    await page.goto('/?scene=full');
    await expect(page.locator('html')).toHaveClass(/scene-ready/, { timeout: 30_000 });
    // The scene exposes a cheap frame counter on its canvas (plain JS property).
    const frames = () =>
      page.evaluate(() => (document.querySelector('#scene-root canvas') as HTMLCanvasElement & { frames?: number }).frames ?? 0);
    const before = await frames();
    await expect.poll(frames, { timeout: 15_000 }).toBeGreaterThan(before); // renders while visible
    const setHidden = (hidden: boolean) =>
      page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await setHidden(true);
    const paused = await frames();
    await page.waitForTimeout(1000);
    expect(await frames()).toBeLessThanOrEqual(paused + 1);
    await setHidden(false);
    const resumed = await frames();
    await expect.poll(frames, { timeout: 15_000 }).toBeGreaterThan(resumed); // resumes when visible
  });
});
