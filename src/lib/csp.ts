/**
 * Single source of truth for the Content-Security-Policy.
 * - Injected as a <meta> tag at build time (covers GitHub Pages, which cannot set headers).
 * - Mirrored in public/staticwebapp.config.json as a real header (a unit test keeps them in sync).
 * 'wasm-unsafe-eval' is required only for the Draco WebAssembly decoder; no inline scripts or eval.
 */
export const FORM_ORIGINS = ['https://api.web3forms.com', 'https://formspree.io'] as const;

export const CSP_DIRECTIVES: Record<string, string> = {
  'default-src': "'self'",
  'script-src': "'self' 'wasm-unsafe-eval'",
  'style-src': "'self'",
  'img-src': "'self' data: blob:",
  'font-src': "'self'",
  'connect-src': `'self' ${FORM_ORIGINS.join(' ')}`,
  'worker-src': "'self' blob:",
  'media-src': "'self'",
  'manifest-src': "'self'",
  'frame-src': "'none'",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': `'self' ${FORM_ORIGINS.join(' ')} mailto:`,
};

/** Directives that are only valid when delivered as an HTTP header (ignored in <meta>). */
export const HEADER_ONLY_DIRECTIVES: Record<string, string> = {
  'frame-ancestors': "'none'",
  'upgrade-insecure-requests': '',
};

const serialize = (d: Record<string, string>) =>
  Object.entries(d)
    .map(([k, v]) => (v ? `${k} ${v}` : k))
    .join('; ');

export const cspMeta = (): string => serialize(CSP_DIRECTIVES);
export const cspHeader = (): string => serialize({ ...CSP_DIRECTIVES, ...HEADER_ONLY_DIRECTIVES });
