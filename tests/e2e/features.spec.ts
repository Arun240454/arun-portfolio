import { readFileSync } from 'node:fs';
import { expect, test, waitForApp } from './fixtures';

test.describe('skills constellation', () => {
  test('selecting a star shows details; filters dim other groups', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const star = page.getByRole('button', { name: 'Angular', exact: true });
    await star.click();
    const detail = page.locator('#skill-detail');
    await expect(detail).toContainText('Angular');
    await expect(detail).toContainText('Frontend · proficiency 5 of 5');
    await page.getByRole('button', { name: 'Cloud', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Cloud', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.constellation__group[data-group="frontend"]')).toHaveClass(/is-dimmed/);
    await expect(page.locator('.constellation__group[data-group="cloud"]')).not.toHaveClass(/is-dimmed/);
  });

  test('stars are keyboard focusable and announce details on focus', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard test on desktop');
    await page.goto('/?scene=off');
    await waitForApp(page);
    await page.getByRole('button', { name: 'PostgreSQL', exact: true }).focus();
    await expect(page.locator('#skill-detail')).toContainText('About 5 years in production systems.');
  });
});

test.describe('project case studies', () => {
  test('modal opens, traps focus in dialog, closes with Escape and restores focus', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    const open = page.locator('[data-open-project="automation-engine"]');
    await open.scrollIntoViewIfNeeded();
    await open.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Automation Engine (Mass Update)');
    await expect(dialog).toContainText('Problem');
    await expect(dialog).toContainText('Architecture');
    await expect(dialog.locator('.flow__node')).toHaveCount(5);
    await expect(dialog).toContainText('~40%');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });

  test('close button closes the modal', async ({ page }) => {
    await page.goto('/?scene=off');
    await waitForApp(page);
    const open = page.locator('[data-open-project="ai-sdlc"]');
    await open.scrollIntoViewIfNeeded();
    await open.click();
    await page.getByRole('button', { name: 'Close case study' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test.describe('certifications', () => {
  test('lists AWS and Claude certifications including Claude Certified Architect', async ({ page }) => {
    await page.goto('/?scene=off#certifications');
    const certs = page.locator('#certifications');
    await expect(certs).toContainText('AWS Certified Solutions Architect – Associate');
    await expect(certs).toContainText('Claude Certified Architect – Foundations');
    await expect(certs).toContainText('Claude Certified Developer – Foundations (CCDV-F)');
  });
});

test.describe('resume download', () => {
  test('downloads the PDF resume', async ({ page, browserName, isMobile }) => {
    test.skip(browserName === 'webkit' && isMobile, 'iOS Safari opens PDFs inline instead of downloading');
    await page.goto('/?scene=off');
    await waitForApp(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download Resume/ }).click()]);
    expect(download.suggestedFilename()).toBe('Arun-Singh-Chauhan-Resume.pdf');
    const path = await download.path();
    const bytes = readFileSync(path);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(10_000);
  });

  test('resume link points at a served PDF', async ({ page, request }) => {
    await page.goto('/?scene=off');
    const href = await page.getByRole('link', { name: /Download Resume/ }).getAttribute('href');
    const res = await request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('pdf');
  });
});

test.describe('404 page', () => {
  test('unknown URLs show the custom 404 with a way home', async ({ page }) => {
    const res = await page.goto('/this/trail/does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lost in the snow');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await page.getByRole('link', { name: 'Back to the den' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Arun Singh Chauhan');
  });
});

test.describe('SEO essentials', () => {
  test('meta, Open Graph, JSON-LD, robots and sitemap are present', async ({ page, request }) => {
    await page.goto('/?scene=off');
    await expect(page).toHaveTitle(/Arun Singh Chauhan/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Solution Architect/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-image\.jpg$/);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}') as { '@type': string };
    expect(ld['@type']).toBe('Person');
    expect((await request.get('/robots.txt')).status()).toBe(200);
    expect(await (await request.get('/sitemap.xml')).text()).toContain('<urlset');
    expect((await request.get('/site.webmanifest')).status()).toBe(200);
    expect((await request.get('/og-image.jpg')).status()).toBe(200);
  });
});
