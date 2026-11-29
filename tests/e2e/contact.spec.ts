import { type Page } from '@playwright/test';
import { expect, test, waitForApp } from './fixtures';

const ENDPOINT = 'https://api.web3forms.com/submit';

/** The shipped content has placeholder credentials, so simulate a configured provider for these tests. */
async function configureForm(page: Page) {
  await page.evaluate((endpoint) => {
    const form = document.getElementById('contact-form') as HTMLFormElement;
    form.dataset.configured = 'true';
    form.dataset.endpoint = endpoint;
    const key = document.createElement('input');
    key.type = 'hidden';
    key.name = 'access_key';
    key.value = 'e2e-test-key';
    form.prepend(key);
  }, ENDPOINT);
}

async function fill(page: Page, name: string, email: string, message: string) {
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Message').fill(message);
}

test.describe('contact form', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?scene=off#contact');
    await waitForApp(page);
    await page.locator('#contact-form').scrollIntoViewIfNeeded();
  });

  test('shows inline validation errors', async ({ page }) => {
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#cf-name-error')).toHaveText('Please enter your name.');
    await expect(page.locator('#cf-email-error')).toHaveText('Please enter your email address.');
    await expect(page.locator('#cf-message-error')).toHaveText('Please enter a message.');
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Name')).toBeFocused();
    await fill(page, 'Ada', 'not-an-email', 'short');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#cf-email-error')).toContainText('valid email');
    await expect(page.locator('#cf-message-error')).toContainText('at least 10');
  });

  test('submits to the (mocked) provider and confirms', async ({ page }) => {
    await configureForm(page);
    let body: Record<string, string> | null = null;
    await page.route(ENDPOINT, async (route) => {
      body = route.request().postDataJSON() as Record<string, string>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"success":true}',
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await fill(page, 'Ada Lovelace', 'ada@example.com', 'I would love to talk about an architecture review.');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#form-status')).toContainText('on its way');
    expect(body).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com', access_key: 'e2e-test-key' });
    await expect(page.getByLabel('Name')).toHaveValue('');
  });

  test('offers a mailto fallback when the provider fails', async ({ page }) => {
    await configureForm(page);
    await page.route(ENDPOINT, (route) => route.fulfill({ status: 500, body: 'error', headers: { 'access-control-allow-origin': '*' } }));
    await fill(page, 'Ada', 'ada@example.com', 'A message that will fail to send.');
    await page.getByRole('button', { name: /Send message/ }).click();
    const status = page.locator('#form-status');
    await expect(status).toContainText('could not be sent');
    await expect(status.getByRole('link', { name: 'Email me directly instead' })).toHaveAttribute(
      'href',
      /^mailto:arunchauhan\.2404@gmail\.com/,
    );
  });

  test('honeypot submissions never reach the provider', async ({ page }) => {
    await configureForm(page);
    let called = false;
    await page.route(ENDPOINT, (route) => {
      called = true;
      return route.fulfill({ status: 200, body: '{}' });
    });
    await fill(page, 'Bot', 'bot@example.com', 'Totally legitimate message here.');
    await page.locator('#cf-company').evaluate((el) => ((el as HTMLInputElement).value = 'Spam LLC'));
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#form-status')).toContainText('on its way');
    expect(called).toBe(false);
  });

  test('without a configured provider it hands off to the email client', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit navigates to an error page for mailto: (covered by unit tests)');
    await expect(page.locator('#contact-form')).toHaveAttribute('data-configured', 'false');
    await page.evaluate(() => {
      // Swallow the mailto: navigation so the test page stays put.
      window.addEventListener('beforeunload', (e) => e.preventDefault());
    });
    await fill(page, 'Ada', 'ada@example.com', 'Hello there, this is a test message.');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#form-status')).toContainText('Opening your email app');
  });
});
