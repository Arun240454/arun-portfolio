import { KEYS, readPref, writePref } from './storage';

export type Theme = 'dark' | 'light';

export function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/** Dark ("arctic night") is the default; the toggle switches to "daylight" and remembers it. */
export function initTheme(onChange?: (t: Theme) => void): void {
  const btn = document.getElementById('theme-toggle');
  const stored = readPref(KEYS.theme);
  if (stored === 'light' || stored === 'dark') document.documentElement.setAttribute('data-theme', stored);
  const sync = () => {
    const t = currentTheme();
    btn?.setAttribute('aria-pressed', String(t === 'light'));
    btn?.setAttribute('title', t === 'light' ? 'Switch to arctic night theme' : 'Switch to daylight theme');
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', t === 'light' ? '#dce9f5' : '#060b1a');
  };
  sync();
  btn?.addEventListener('click', () => {
    const next: Theme = currentTheme() === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    writePref(KEYS.theme, next);
    sync();
    onChange?.(next);
  });
}
