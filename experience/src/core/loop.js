import { Timer } from 'three';

/**
 * The single requestAnimationFrame loop.
 * - Clock-based delta time (three's Timer — the non-deprecated successor to THREE.Clock)
 * - dt is clamped to 0.1 s so a long stall never teleports the simulation
 * - Pauses while the tab is hidden and resumes without a delta spike
 * Subscribers: add((dt, elapsed) => …) — called in registration order every frame.
 */
export function createLoop() {
  const timer = new Timer();
  const subscribers = [];
  const stats = { fps: 0, dt: 0, frames: 0, running: false };
  let raf = 0;
  let elapsed = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    elapsed += dt;
    stats.dt = dt;
    stats.frames++;
    // Rolling FPS estimate, refreshed twice a second.
    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.5) {
      stats.fps = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }
    for (const fn of subscribers) fn(dt, elapsed);
  }

  function start() {
    if (stats.running) return;
    stats.running = true;
    timer.reset?.();
    timer.update(performance.now());
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    stats.running = false;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);

  return {
    stats,
    add(fn) {
      subscribers.push(fn);
      return () => subscribers.splice(subscribers.indexOf(fn), 1);
    },
    start,
    stop,
    dispose() {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      subscribers.length = 0;
      timer.dispose();
    },
  };
}
