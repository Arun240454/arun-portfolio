/** Pure math helpers for scroll-driven camera motion. No DOM, no three.js — fully unit-testable. */

export type Vec3 = readonly [number, number, number];

export interface CameraKeyframe {
  id: string;
  position: Vec3;
  target: Vec3;
}

export const clamp = (v: number, min = 0, max = 1): number => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (t: number): number => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const lerpVec3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Fraction (0..1) of the document scrolled. Safe when content is shorter than the viewport. */
export function scrollProgress(scrollY: number, docHeight: number, viewportHeight: number): number {
  const max = docHeight - viewportHeight;
  if (max <= 0) return 0;
  return clamp(scrollY / max);
}

/**
 * Given the top offsets of each section and the current scroll position, returns a continuous
 * "section index" — e.g. 2.4 means 40% of the way from section 2 to section 3.
 */
export function sectionCursor(sectionTops: readonly number[], scrollY: number): number {
  const n = sectionTops.length;
  if (n === 0) return 0;
  const first = sectionTops[0] ?? 0;
  if (scrollY <= first) return 0;
  for (let i = 0; i < n - 1; i++) {
    const a = sectionTops[i] ?? 0;
    const b = sectionTops[i + 1] ?? a;
    if (scrollY < b) return i + (b > a ? (scrollY - a) / (b - a) : 0);
  }
  return n - 1;
}

/** Interpolates camera position and look-at target along keyframes using a continuous cursor. */
export function cameraAt(keyframes: readonly CameraKeyframe[], cursor: number): { position: Vec3; target: Vec3 } {
  if (keyframes.length === 0) return { position: [0, 0, 5], target: [0, 0, 0] };
  const max = keyframes.length - 1;
  const c = clamp(cursor, 0, max);
  const i = Math.min(Math.floor(c), max - 1 < 0 ? 0 : max - 1);
  const a = keyframes[i]!;
  const b = keyframes[Math.min(i + 1, max)]!;
  const t = smoothstep(c - i);
  return { position: lerpVec3(a.position, b.position, t), target: lerpVec3(a.target, b.target, t) };
}

/**
 * Index of the section that should be highlighted in the nav. A section becomes active once its
 * top passes `activationRatio` of the viewport height.
 */
export function activeSectionIndex(
  sectionTops: readonly number[],
  scrollY: number,
  viewportHeight: number,
  activationRatio = 0.35,
): number {
  const line = scrollY + viewportHeight * activationRatio;
  let active = -1;
  sectionTops.forEach((top, i) => {
    if (top <= line) active = i;
  });
  return active;
}

/** Mouse position (px) to normalized parallax offset in [-1, 1], with a dead-zone-free linear map. */
export function parallaxOffset(clientX: number, clientY: number, width: number, height: number): { x: number; y: number } {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 };
  return { x: clamp((clientX / width) * 2 - 1, -1, 1), y: clamp((clientY / height) * 2 - 1, -1, 1) };
}

/** Caps devicePixelRatio for performance: lower cap on small/mobile screens. */
export function cappedPixelRatio(dpr: number, viewportWidth: number): number {
  const cap = viewportWidth < 768 ? 1.5 : 2;
  return clamp(dpr || 1, 1, cap);
}

/** Uniform Catmull-Rom interpolation through `points` for t in [0, 1] (passes through every point). */
export function catmullRom(points: readonly Vec3[], t: number): Vec3 {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return points[0]!;
  const f = clamp(t) * (n - 1);
  const i = Math.min(Math.floor(f), n - 2);
  const u = f - i;
  const p0 = points[Math.max(0, i - 1)]!;
  const p1 = points[i]!;
  const p2 = points[i + 1]!;
  const p3 = points[Math.min(n - 1, i + 2)]!;
  const u2 = u * u;
  const u3 = u2 * u;
  const out = [0, 0, 0].map((_, k) => {
    const a = p0[k]!;
    const b = p1[k]!;
    const c = p2[k]!;
    const d = p3[k]!;
    return 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
  });
  return [out[0]!, out[1]!, out[2]!];
}

/**
 * Cinematic camera: glides along a Catmull-Rom spline through every shot. Each segment is eased so the
 * camera lingers on a shot (where the text is) and travels between shots.
 */
export function cameraOnSpline(keyframes: readonly CameraKeyframe[], cursor: number, linger = 0.35): { position: Vec3; target: Vec3 } {
  const n = keyframes.length;
  if (n === 0) return { position: [0, 0, 5], target: [0, 0, 0] };
  if (n === 1) return { position: keyframes[0]!.position, target: keyframes[0]!.target };
  const c = clamp(cursor, 0, n - 1);
  const i = Math.min(Math.floor(c), n - 2);
  const local = c - i;
  // Hold near each end of the segment, move through the middle.
  const half = linger / 2;
  const eased = smoothstep(clamp((local - half) / Math.max(1e-6, 1 - linger)));
  const t = (i + eased) / (n - 1);
  return {
    position: catmullRom(
      keyframes.map((k) => k.position),
      t,
    ),
    target: catmullRom(
      keyframes.map((k) => k.target),
      t,
    ),
  };
}
