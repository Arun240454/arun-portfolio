/**
 * Frame-rate–independent smoothing.
 *
 * A classic per-frame lerp `x += (target - x) * k` behaves differently at 30, 60 and 144 fps.
 * Expressing k as "fraction covered per 60 Hz frame" and converting with
 *   alpha = 1 - (1 - k)^(dt * 60)
 * gives the same feel at any refresh rate (k = 0.08 → the weighty, slightly lagging cursor).
 */
export function dampFactor(k, dt) {
  return 1 - Math.pow(1 - k, dt * 60);
}

export function damp(current, target, k, dt) {
  return current + (target - current) * dampFactor(k, dt);
}

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
