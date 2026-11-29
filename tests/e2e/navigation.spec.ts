import { expect, openMenuIfNeeded, SECTIONS, test, waitForApp } from './fixtures';

test.describe('navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
  });

  test('renders the hero with name, title and CTAs', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Arun Singh Chauhan');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Solution Architect | Technical Lead');
    await expect(page.getByRole('link', { name: /View Work/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Download Resume/ })).toBeVisible();
  });

  for (const id of SECTIONS) {
    test(`nav link scrolls to #${id} and highlights it`, async ({ page }) => {
      await openMenuIfNeeded(page);
      await page.locator(`.nav__link[data-nav="${id}"]`).click();
      await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.1 });
      await expect(page.locator(`.nav__link[data-nav="${id}"]`)).toHaveAttribute('aria-current', 'true', { timeout: 8_000 });
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
    });
  }

  test('every section becomes visible when scrolled to', async ({ page }) => {
    for (const id of SECTIONS) {
      const section = page.locator(`#${id}`);
      // Chapters are tall (one viewport+ per camera shot); jump to the chapter's first shot.
      await page.evaluate((sid) => {
        const step = document.querySelector<HTMLElement>(`#${sid} .step`)!;
        window.scrollTo(0, step.getBoundingClientRect().top + window.scrollY + 10);
      }, id);
      await expect(section).toBeVisible();
      await expect(section.locator('h2').first()).toBeVisible();
      // Reveal animations must finish (opacity 1).
      await expect
        .poll(
          async () =>
            section
              .locator('.step__content')
              .first()
              .evaluate((el) => Number(getComputedStyle(el).opacity)),
          { timeout: 8_000 },
        )
        .toBeGreaterThan(0.95);
    }
  });

  test('View Work CTA goes to projects', async ({ page }) => {
    await page.getByRole('link', { name: /View Work/ }).click();
    await expect(page.locator('#projects')).toBeInViewport({ ratio: 0.05 });
  });

  test('skip link moves focus to main content', async ({ page, browserName }) => {
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    // WebKit only tabs to links when Safari's "Press Tab to highlight each item" is on, so focus it directly there.
    if (browserName === 'webkit') await skip.focus();
    else await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });

  test('back-to-top returns to the top', async ({ page }) => {
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.locator('#to-top').click();
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 8_000 }).toBeLessThan(5);
  });

  test('daylight theme toggle switches and persists', async ({ page }) => {
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'dark');
    const toggle = page.locator('#theme-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });

  test('wind sound is off by default and remembered', async ({ page }) => {
    const toggle = page.locator('#sound-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('sw-sound'))).toBe('on');
    await page.reload();
    await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#sound-toggle').click();
    expect(await page.evaluate(() => localStorage.getItem('sw-sound'))).toBe('off');
  });
});

test.describe('mobile menu', () => {
  test('opens, closes with Escape and closes after navigating', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile viewports only');
    await page.goto('/?scene=off');
    await waitForApp(page);
    const toggle = page.locator('.nav__toggle');
    await expect(toggle).toBeVisible();
    await expect(page.locator('#nav-menu')).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#nav-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.locator('.nav__link[data-nav="skills"]').click();
    await expect(page.locator('#nav-menu')).toBeHidden();
    await expect(page.locator('#skills')).toBeInViewport({ ratio: 0.05 });
  });

  test('no horizontal overflow at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/?scene=off');
    await waitForApp(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
