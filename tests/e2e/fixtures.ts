import { test as base, expect, type Page } from '@playwright/test';

/** Fails any test that logs a console error, uncaught exception or CSP violation. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      await use(errors);
      // The 404 test loads a 404 document and the contact test mocks a 500 — both are expected.
      const relevant = errors.filter((e) => !/status of (404|500)/.test(e));
      expect(relevant, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const SECTIONS = ['about', 'experience', 'skills', 'projects', 'certifications', 'contact'] as const;

/** Opens the mobile menu when the hamburger is visible (small viewports). */
export async function openMenuIfNeeded(page: Page): Promise<void> {
  const toggle = page.locator('.nav__toggle');
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(page.locator('#nav-menu')).toBeVisible();
  }
}

/** Waits until the loader is gone (3D ready, fallback chosen, or time cap). */
export async function waitForApp(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-scene', /full|static3d|fallback|deferred/);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 20_000 });
}
