/**
 * Auto quality scaler: keeps the frame rate smooth on any device by adjusting render resolution.
 *  - FPS is sampled every `windowSec` seconds.
 *  - Only after `patience` consecutive slow windows (< lowFps) does it step the DPR down; it steps back
 *    up after `patience` consecutive comfortable windows (> highFps).
 *  - Changes are rate-limited (`minIntervalSec`): resizing the drawing buffer is a GPU reallocation, so
 *    it must be rare — frequent changes would themselves cause the hitches we are trying to avoid.
 * HTML text is unaffected — only the WebGL canvas resolution changes.
 */
export function createQualityScaler(
  gl,
  loop,
  { maxDpr = 1.25, minDpr = 0.6, step = 0.15, lowFps = 50, highFps = 58, windowSec = 1, patience = 2, minIntervalSec = 4 } = {},
) {
  let target = Math.min(gl.size.dpr, maxDpr);
  let t = 0;
  let sinceChange = 0;
  let slow = 0;
  let fast = 0;
  let warmup = 2.5; // ignore shader warm-up and image decode
  gl.setDpr(target);

  return {
    update(dt) {
      if (warmup > 0) {
        warmup -= dt;
        return;
      }
      t += dt;
      sinceChange += dt;
      if (t < windowSec) return;
      t = 0;
      const fps = loop.stats.fps;
      slow = fps < lowFps ? slow + 1 : 0;
      fast = fps > highFps ? fast + 1 : 0;
      if (sinceChange < minIntervalSec) return;
      let next = target;
      if (slow >= patience && target > minDpr) next = Math.max(minDpr, target - step);
      else if (fast >= patience * 2 && target < maxDpr) next = Math.min(maxDpr, target + step / 2);
      if (next !== target) {
        target = next;
        gl.setDpr(target);
        sinceChange = 0;
        slow = fast = 0;
      }
    },
    get dpr() {
      return gl.size.dpr;
    },
  };
}
