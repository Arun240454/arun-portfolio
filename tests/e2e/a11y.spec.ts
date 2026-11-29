import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test, waitForApp } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes[0]?.target.join(' ')}`);
  const critical = results.violations.filter((v) => v.impact === 'critical');
  const serious = results.violations.filter((v) => v.impact === 'serious');
  if (summary.length) console.log(`[axe:${label}]\n  ${summary.join('\n  ')}`);
  expect(critical, `critical a11y violations on ${label}`).toEqual([]);
  expect(serious, `serious a11y violations on ${label}`).toEqual([]);
}

test.describe('accessibility (axe-core)', () => {
  test('home page — arctic night theme', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    await page.evaluate(() =>
      document.querySelectorAll<HTMLElement>('.step__content').forEach((el) => {
        el.style.transition = 'none';
        el.style.opacity = '1';
        el.style.transform = 'none';
      }),
    );
    await page.waitForTimeout(300);
    await audit(page, 'home-dark');
  });

  test('home page — daylight theme', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    await page.locator('#theme-toggle').click();
    await page.evaluate(() =>
      document.querySelectorAll<HTMLElement>('.step__content').forEach((el) => {
        el.style.transition = 'none';
        el.style.opacity = '1';
        el.style.transform = 'none';
      }),
    );
    await page.waitForTimeout(300);
    await audit(page, 'home-light');
  });

  test('project modal open', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    const open = page.locator('[data-open-project="opensearch-claims"]');
    await open.scrollIntoViewIfNeeded();
    await open.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page, 'modal');
  });

  test('mobile menu open', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only');
    await page.goto('/?scene=off');
    await waitForApp(page);
    await page.locator('.nav__toggle').click();
    await audit(page, 'mobile-menu');
  });

  test('404 page', async ({ page }) => {
    await page.goto('/missing-page');
    await audit(page, '404');
  });

  test('all interactive elements are reachable by keyboard with a visible focus ring', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard navigation on desktop');
    await page.goto('/?scene=off');
    await waitForApp(page);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const cs = getComputedStyle(el);
        return { tag: el.tagName, outline: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
      });
      expect(info.tag).not.toBe('BODY');
      expect(info.outline, `focus ring on ${info.tag}`).not.toBe('none');
      expect(info.width).toBeGreaterThanOrEqual(2);
    }
  });
});
