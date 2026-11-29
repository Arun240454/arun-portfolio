/**
 * Custom cursor (fine pointers only): a dot that tracks exactly and a ring that trails behind,
 * growing over interactive elements and 3D objects. Native cursor stays available for text fields.
 */
export interface CursorHandle {
  setLabel(label: string | null): void;
}

const INTERACTIVE = 'a, button, [role="button"], label, summary, .star__btn';

export function initCursor(onMove?: (x: number, y: number) => void): CursorHandle | null {
  const el = document.getElementById('cursor');
  const labelEl = document.getElementById('cursor-label');
  if (!el || !matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  document.documentElement.classList.add('has-cursor');
  const ring = el.querySelector<HTMLElement>('.cursor__ring')!;
  const dot = el.querySelector<HTMLElement>('.cursor__dot')!;
  let x = innerWidth / 2;
  let y = innerHeight / 2;
  let rx = x;
  let ry = y;
  let visible = false;
  let label: string | null = null;

  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      if (!visible) {
        visible = true;
        el.classList.add('is-visible');
        rx = x;
        ry = y;
      }
      const t = e.target as Element | null;
      el.classList.toggle('is-hover', !!t?.closest(INTERACTIVE) || !!label);
      el.classList.toggle('is-text', !!t?.closest('input, textarea'));
      onMove?.(x, y);
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => {
    visible = false;
    el.classList.remove('is-visible');
  });
  addEventListener('pointerdown', () => el.classList.add('is-down'));
  addEventListener('pointerup', () => el.classList.remove('is-down'));

  const loop = () => {
    rx += (x - rx) * 0.18;
    ry += (y - ry) * 0.18;
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    if (labelEl) labelEl.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return {
    setLabel(next) {
      if (next === label) return;
      label = next;
      if (labelEl) labelEl.textContent = next ?? '';
      el.classList.toggle('has-label', !!next);
      el.classList.toggle('is-hover', !!next);
    },
  };
}
