/** localStorage wrappers that never throw (private mode, blocked storage, sandboxed iframes). */
export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore — preference just won't persist */
  }
}

export const KEYS = { theme: 'sw-theme', sound: 'sw-sound' } as const;
