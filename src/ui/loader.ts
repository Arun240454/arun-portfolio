/**
 * Loading screen with real progress. Always dismisses — on completion, failure, or a time cap.
 * Desktop: full-screen overlay while the 3D scene loads. Deferred (mobile) loads use a small,
 * non-blocking progress pill instead, so content is never hidden behind a loader.
 */
export interface Loader {
  set(fraction: number): void;
  done(): void;
  /** Switch to the non-blocking pill; the cap timer starts on the first progress update. */
  mini(): void;
}

export function createLoader(maxWaitMs = 4500): Loader {
  const el = document.getElementById('loader');
  const pct = document.getElementById('loader-pct');
  const fill = document.getElementById('loader-fill');
  let finished = false;
  let shown = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    timer ??= setTimeout(done, maxWaitMs);
  };
  const set = (f: number) => {
    arm();
    el?.classList.add('is-active');
    const v = Math.round(Math.min(1, Math.max(0, f)) * 100);
    if (v < shown || finished) return;
    shown = v;
    el?.setAttribute('aria-valuenow', String(v));
    if (pct) pct.textContent = `${v}%`;
    fill?.style.setProperty('--progress', String(v / 100));
  };
  function done() {
    if (finished) return;
    set(1);
    finished = true;
    clearTimeout(timer);
    el?.classList.add('is-done');
    el?.setAttribute('aria-hidden', 'true');
    setTimeout(() => el?.remove(), 700);
  }
  arm();
  return {
    set,
    done,
    mini() {
      clearTimeout(timer);
      timer = undefined;
      el?.classList.add('loader--mini');
    },
  };
}
