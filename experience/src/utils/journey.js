/**
 * Scroll-journey choreography (pure functions — easy to tweak and test).
 * p = 0..1 progress through the three pinned beats:
 *   0.00–0.33  beat 1  hero (wide shot, free snow)
 *   0.33–0.66  beat 2  camera glides in to the wolf's eyes
 *   0.66–1.00  beat 3  photo dims, snow gathers into a glowing wolf constellation, then everything
 *              frosts over (with a chromatic transition) as the content arrives
 */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Gaussian bump centred on c with half-width w (peaks at 1). */
export const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

/** Path parameter with "linger": the camera rests during each beat and travels between them. */
export function pathT(p) {
  const x = clamp(p) * 3;
  const seg = Math.min(Math.floor(x), 2);
  return (seg + smooth(0.2, 0.8, x - seg)) / 3;
}

export function journeyState(p) {
  const shift = bump(p, 1 / 3, 0.04) * 0.3 + bump(p, 2 / 3, 0.04) * 0.3 + bump(p, 0.95, 0.025);
  return {
    t: pathT(p),
    morph: smooth(0.6, 0.72, p) * (1 - smooth(0.9, 0.97, p)),
    dim: smooth(0.56, 0.7, p) * 0.88,
    frost: smooth(0.9, 1, p),
    shift: shift < 0.02 ? 0 : Math.min(1, shift),
  };
}

/** Opacity of each beat's text for progress p (cross-fades between beats). */
export function beatOpacity(p) {
  return [1 - smooth(0.2, 0.28, p), smooth(0.38, 0.46, p) * (1 - smooth(0.56, 0.62, p)), smooth(0.72, 0.8, p) * (1 - smooth(0.88, 0.94, p))];
}
