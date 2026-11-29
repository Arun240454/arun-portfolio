import { ACESFilmicToneMapping, SRGBColorSpace, WebGLRenderer } from 'three';

export const MAX_DPR = 2;

/**
 * One shared WebGLRenderer for the whole experience.
 * - DPR capped at 2 (retina is sharp enough; 3x phones would triple fill-rate cost)
 * - Resize handled here; scenes/cameras subscribe via onResize()
 */
export function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x03060f, 1);

  const listeners = new Set();
  const size = { width: 1, height: 1, dpr: 1 };

  function resize() {
    size.width = window.innerWidth;
    size.height = window.innerHeight;
    size.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    renderer.setPixelRatio(size.dpr);
    renderer.setSize(size.width, size.height, false);
    listeners.forEach((fn) => fn(size));
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    renderer,
    size,
    /** Subscribe to size changes; called immediately with the current size. */
    onResize(fn) {
      listeners.add(fn);
      fn(size);
      return () => listeners.delete(fn);
    },
    /** Lower/raise the DPR at runtime (used by the auto quality scaler in stage f). */
    setDpr(dpr) {
      size.dpr = Math.min(dpr, MAX_DPR);
      renderer.setPixelRatio(size.dpr);
      renderer.setSize(size.width, size.height, false);
      listeners.forEach((fn) => fn(size));
    },
    dispose() {
      window.removeEventListener('resize', resize);
      listeners.clear();
      renderer.dispose();
    },
  };
}
