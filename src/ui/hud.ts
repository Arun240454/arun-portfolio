import { scrambleFrame } from '../lib/scramble';
import { activeSectionIndex, scrollProgress, sectionCursor } from '../lib/scrollMath';

export interface Hud {
  /** Continuous shot cursor (0 = first shot) for the camera. */
  cursor(): number;
  /** Ordered shot ids, one per step. */
  shots(): string[];
  update(): void;
  measure(): void;
}

const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Splits a heading into an accessible copy (read by screen readers) and an aria-hidden scramble layer. */
export function prepareScramble(el: HTMLElement): void {
  if (el.dataset.scrambleReady) return;
  const text = el.textContent?.trim() ?? '';
  el.dataset.scrambleReady = '1';
  el.dataset.text = text;
  el.textContent = '';
  const sr = document.createElement('span');
  sr.className = 'visually-hidden';
  sr.textContent = text;
  const vis = document.createElement('span');
  vis.className = 'scramble';
  vis.setAttribute('aria-hidden', 'true');
  vis.textContent = text;
  el.append(sr, vis);
}

export function runScramble(el: HTMLElement, duration = 900): void {
  const vis = el.querySelector<HTMLElement>('.scramble');
  const text = el.dataset.text ?? '';
  if (!vis) return;
  if (prefersReduced()) {
    vis.textContent = text;
    return;
  }
  const start = performance.now();
  let last = 0;
  const tick = (now: number) => {
    const p = (now - start) / duration;
    if (now - last > 40 || p >= 1) {
      vis.textContent = scrambleFrame(text, p);
      last = now;
    }
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function initHud(onStepChange?: (index: number, shot: string) => void): Hud {
  const steps = Array.from(document.querySelectorAll<HTMLElement>('.step[data-shot]'));
  const shots = steps.map((s) => s.dataset.shot ?? 'hero');
  const indexEl = document.getElementById('hud-index');
  const labelEl = document.getElementById('hud-label');
  const progressEl = document.getElementById('hud-progress');
  const pctEl = document.getElementById('hud-pct');
  const tempEl = document.getElementById('hud-temp');
  const navLabels = new Map(
    Array.from(document.querySelectorAll<HTMLAnchorElement>('.nav__link')).map((a, i) => [
      a.dataset.nav ?? '',
      { idx: String(i + 1).padStart(2, '0'), label: a.querySelector('.nav__label')?.textContent ?? '' },
    ]),
  );
  document.querySelectorAll<HTMLElement>('[data-scramble]').forEach(prepareScramble);

  let tops: number[] = [];
  const measure = () => {
    tops = steps.map((s) => s.getBoundingClientRect().top + scrollY);
  };
  let active = -1;
  let cursor = 0;

  const update = () => {
    const vh = innerHeight;
    cursor = sectionCursor(tops, scrollY + vh * 0.3);
    const i = Math.max(0, activeSectionIndex(tops, scrollY, vh, 0.55));
    const p = scrollProgress(scrollY, document.documentElement.scrollHeight, vh);
    progressEl?.style.setProperty('--p', p.toFixed(4));
    if (pctEl) pctEl.textContent = String(Math.round(p * 100)).padStart(3, '0');
    if (tempEl) tempEl.textContent = `−${(18 + p * 24).toFixed(0)}°C`;
    if (i === active) return;
    const prev = active;
    active = i;
    steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
    const step = steps[i];
    if (!step) return;
    const chapter = step.closest<HTMLElement>('.chapter');
    const meta = navLabels.get(chapter?.id ?? '');
    if (indexEl) indexEl.textContent = meta?.idx ?? '00';
    if (labelEl) labelEl.textContent = meta?.label ?? 'Intro';
    step.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el) => runScramble(el));
    if (prev !== -1) onStepChange?.(i, shots[i] ?? '');
  };

  measure();
  update();
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => {
    measure();
    update();
  });
  new ResizeObserver(() => {
    measure();
    update();
  }).observe(document.body);
  document.fonts?.ready.then(() => {
    measure();
    update();
  });

  return { cursor: () => cursor, shots: () => shots, update, measure };
}
