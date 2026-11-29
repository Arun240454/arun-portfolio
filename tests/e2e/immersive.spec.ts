import { expect, test, waitForApp } from './fixtures';

/** Smoke test of the default (immersive) experience in every browser — no query overrides. */
test.describe('immersive experience', () => {
  test('loads the frozen world (or a fallback) without errors and drives the HUD', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await waitForApp(page);
    const mode = await page.locator('html').getAttribute('data-scene');
    expect(['full', 'static3d', 'fallback']).toContain(mode);
    if (mode !== 'fallback') await expect(page.locator('html')).toHaveClass(/scene-ready/, { timeout: 45_000 });
    await expect(page.locator('#hud-label')).toHaveText('Intro');
    await page.locator('#projects').scrollIntoViewIfNeeded();
    await expect(page.locator('#hud-label')).toHaveText('Projects', { timeout: 10_000 });
    await expect(page.locator('#projects .step.is-active')).toHaveCount(1);
  });

  test('headings scramble visually but stay readable to assistive tech', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    const name = page.locator('.hero__name');
    await expect(name.locator('.visually-hidden')).toHaveText('Arun Singh Chauhan');
    await expect(name.locator('.scramble')).toHaveAttribute('aria-hidden', 'true');
    await expect(name.locator('.scramble')).toHaveText('Arun Singh Chauhan', { timeout: 5_000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Arun Singh Chauhan');
  });

  test('chapter steps become active as you scroll and the progress bar advances', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    const steps = page.locator('#experience .step');
    await expect(steps).toHaveCount(5);
    await steps.nth(2).scrollIntoViewIfNeeded();
    await expect(steps.nth(2)).toHaveClass(/is-active/, { timeout: 8_000 });
    await expect(page.locator('#hud-label')).toHaveText('Experience');
    const p = await page.locator('#hud-progress').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--p') || '0'));
    expect(p).toBeGreaterThan(0.1);
  });
});
