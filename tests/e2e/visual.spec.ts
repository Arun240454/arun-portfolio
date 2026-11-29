import { expect, test, waitForApp } from './fixtures';

/**
 * Visual regression of every chapter. Uses the static fallback (?scene=off) and reduced motion so
 * screenshots are deterministic (WebGL output varies by GPU/driver). Each shot scrolls to the exact
 * top of the chapter's first camera step and captures the viewport (HUD included).
 * Baselines live per-platform in tests/e2e/__screenshots__/; refresh with `npm run test:visual:update`.
 */
const SECTIONS = ['hero', 'about', 'experience', 'skills', 'projects', 'certifications', 'contact'];

for (const theme of ['dark', 'light'] as const) {
  test.describe(`visual — ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      if (theme === 'light') await page.addInitScript(() => localStorage.setItem('sw-theme', 'light'));
      await page.goto('/?scene=off');
      await waitForApp(page);
      await page.evaluate(() => document.fonts.ready);
    });

    for (const id of SECTIONS) {
      test(`${id}`, async ({ page }) => {
        await page.evaluate((sid) => {
          const step = document.querySelector<HTMLElement>(`#${sid} .step`)!;
          window.scrollTo(0, Math.round(step.getBoundingClientRect().top + window.scrollY));
        }, id);
        await page.waitForTimeout(400);
        await expect(page).toHaveScreenshot(`${theme}-${id}.png`);
      });
    }
  });
}

test('404 page', async ({ page }) => {
  await page.goto('/missing');
  await expect(page).toHaveScreenshot('404.png');
});
