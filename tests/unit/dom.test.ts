// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import raw from '../../src/content.json';
import { validateContent } from '../../src/lib/content';
import { renderHome } from '../../src/lib/render';
import { detectCapabilities } from '../../src/scene/capabilities';
import { initContact } from '../../src/ui/contact';

const content = validateContent(raw);

function mountHome(configured: boolean) {
  const c = structuredClone(content);
  if (configured) c.contact.form.accessKey = 'test-key-123';
  document.body.innerHTML = renderHome(c, { base: '/' });
}

function fill(name: string, email: string, message: string, company = '') {
  (document.getElementById('cf-name') as HTMLInputElement).value = name;
  (document.getElementById('cf-email') as HTMLInputElement).value = email;
  (document.getElementById('cf-message') as HTMLTextAreaElement).value = message;
  (document.getElementById('cf-company') as HTMLInputElement).value = company;
}
const submit = () => document.getElementById('contact-form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
const status = () => document.getElementById('form-status')!.textContent ?? '';

describe('contact form (DOM)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows accessible inline errors and focuses the first invalid field', () => {
    mountHome(true);
    initContact();
    fill('', 'bad', 'hi');
    submit();
    expect(document.getElementById('cf-name')!.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById('cf-email-error')!.textContent).toMatch(/valid email/);
    expect(document.activeElement?.id).toBe('cf-name');
    expect(status()).toMatch(/fix the highlighted/);
  });

  it('POSTs JSON to the provider when configured', async () => {
    mountHome(true);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    initContact();
    fill('Ada', 'ada@example.com', 'A sufficiently long message.');
    submit();
    await vi.waitFor(() => expect(status()).toMatch(/on its way/));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.web3forms.com/submit');
    expect(JSON.parse(String(init.body))).toMatchObject({ name: 'Ada', email: 'ada@example.com', access_key: 'test-key-123' });
  });

  it('offers a mailto link when the provider fails', async () => {
    mountHome(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    initContact();
    fill('Ada', 'ada@example.com', 'A sufficiently long message.');
    submit();
    await vi.waitFor(() => expect(status()).toMatch(/could not be sent/));
    expect(document.querySelector('#form-status a')!.getAttribute('href')).toMatch(/^mailto:arunchauhan\.2404@gmail\.com\?subject=/);
  });

  it('silently drops honeypot submissions without calling fetch', () => {
    mountHome(true);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    initContact();
    fill('Bot', 'bot@example.com', 'Buy cheap things now!!!', 'Spam LLC');
    submit();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(status()).toMatch(/on its way/);
  });

  it('falls back to mailto when no provider is configured', () => {
    mountHome(false);
    const navigate = vi.fn();
    initContact(navigate);
    fill('Ada', 'ada@example.com', 'A sufficiently long message.');
    submit();
    expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/^mailto:arunchauhan\.2404@gmail\.com\?subject=Portfolio%20enquiry/));
  });
});

describe('detectCapabilities', () => {
  let getContext: typeof HTMLCanvasElement.prototype.getContext;
  const mm = (reduce: boolean) => (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }) as MediaQueryList;
  beforeEach(() => {
    getContext = HTMLCanvasElement.prototype.getContext;
  });
  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = getContext;
    vi.unstubAllGlobals();
  });
  const fakeGL = (renderer: string) =>
    (() => ({
      RENDERER: 1,
      getParameter: () => renderer,
      getExtension: (n: string) => (n === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 2 } : { loseContext() {} }),
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  it('falls back when WebGL is unavailable', () => {
    vi.stubGlobal('matchMedia', mm(false));
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof getContext;
    expect(detectCapabilities('')).toMatchObject({ mode: 'fallback', reason: 'WebGL unavailable' });
  });

  it('keeps software renderers immersive on the low quality tier', () => {
    vi.stubGlobal('matchMedia', mm(false));
    HTMLCanvasElement.prototype.getContext = fakeGL('Google SwiftShader');
    expect(detectCapabilities('')).toMatchObject({ mode: 'full', quality: 'low', softwareRenderer: true });
  });

  it('uses the full scene on capable GPUs and a still frame under reduced motion', () => {
    HTMLCanvasElement.prototype.getContext = fakeGL('ANGLE (NVIDIA GeForce RTX)');
    vi.stubGlobal('matchMedia', mm(false));
    expect(detectCapabilities('').mode).toBe('full');
    vi.stubGlobal('matchMedia', mm(true));
    expect(detectCapabilities('').mode).toBe('static3d');
  });

  it('honours ?scene= overrides', () => {
    vi.stubGlobal('matchMedia', mm(false));
    HTMLCanvasElement.prototype.getContext = fakeGL('Google SwiftShader');
    expect(detectCapabilities('?scene=full').mode).toBe('full');
    expect(detectCapabilities('?scene=off').mode).toBe('fallback');
    expect(detectCapabilities('?scene=static').mode).toBe('static3d');
  });
});
