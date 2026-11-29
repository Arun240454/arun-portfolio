import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

export interface MotionHandle {
  scrollTo(target: HTMLElement | number): void;
  stop(): void;
  start(): void;
}

/** Lenis inertial scrolling driven by GSAP's ticker; ScrollTrigger keeps HUD + camera in sync. */
export function initMotion(onScroll: () => void): MotionHandle {
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: onScroll, onRefresh: onScroll });

  const scrollTo = (target: HTMLElement | number) => lenis.scrollTo(target, { offset: 0, duration: 1.6 });

  // In-page anchors: glide there, then move focus for keyboard and screen-reader users.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href')!.slice(1);
    const el = id === 'top' ? document.body : document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    if (id === 'top' || id === 'hero') scrollTo(0);
    else scrollTo(el);
    history.pushState(null, '', `#${id}`);
    const focusEl = id === 'top' ? document.getElementById('main') : el;
    if (focusEl) {
      if (!focusEl.hasAttribute('tabindex')) focusEl.setAttribute('tabindex', '-1');
      focusEl.focus({ preventScroll: true });
    }
  });

  addEventListener('load', () => ScrollTrigger.refresh());
  return { scrollTo, stop: () => lenis.stop(), start: () => lenis.start() };
}
