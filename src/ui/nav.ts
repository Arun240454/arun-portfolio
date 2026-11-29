import { activeSectionIndex } from '../lib/scrollMath';

/** Chapter navigation: full-screen menu on small screens (disclosure pattern) + active-chapter highlight. */
export function initNav(): { update: () => void } {
  const html = document.documentElement;
  const toggle = document.querySelector<HTMLButtonElement>('.nav__toggle');
  const menu = document.getElementById('nav-menu');
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.nav__link'));

  const setOpen = (open: boolean) => {
    toggle?.setAttribute('aria-expanded', String(open));
    html.classList.toggle('menu-open', open);
  };
  toggle?.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  menu?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', (e) => {
    const t = e.target as Node;
    if (html.classList.contains('menu-open') && !menu?.contains(t) && !toggle?.contains(t)) setOpen(false);
  });
  matchMedia('(min-width: 900px)').addEventListener('change', () => setOpen(false));

  const sections = links.map((l) => document.getElementById(l.dataset.nav ?? '')).filter((s): s is HTMLElement => s !== null);
  let tops: number[] = [];
  const measure = () => {
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
  };
  let current = -2;
  const update = () => {
    const i = activeSectionIndex(tops, scrollY, innerHeight, 0.5);
    if (i === current) return;
    current = i;
    links.forEach((l, j) => {
      if (j === i) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    });
  };
  const onScroll = () => {
    html.classList.toggle('is-scrolled', scrollY > 8);
    update();
  };
  measure();
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });
  new ResizeObserver(() => {
    measure();
    update();
  }).observe(document.body);
  return { update };
}
