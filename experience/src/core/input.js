import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { dampFactor } from '../utils/math.js';

/** Tweakables — see README "Where to tweak". */
export const POINTER_CONFIG = {
  /** Fraction of the remaining distance covered per 60 Hz frame. Lower = heavier, laggier cursor. */
  smoothing: 0.08,
  /** Smoothing for the velocity signal (higher = more responsive, noisier). */
  velocitySmoothing: 0.2,
  /** Smoothing for the FAST channel used by direct interactions (particles under the cursor): near-instant. */
  fastSmoothing: 0.45,
};

/**
 * The pointer system — the core of every hover effect.
 *
 * Exposes ONE object:
 *   pointer.ndc       Vector2  lerped normalized device coords (-1..1, +y up)
 *   pointer.world     Vector3  world-space interaction point (plane fallback here; BVH raycast in stage b)
 *   pointer.velocity  Vector2  smoothed NDC delta per 60 Hz frame
 *   pointer.active    boolean  mouse inside the window, or a finger currently down
 * plus internals: raw (unsmoothed target), type ('mouse' | 'touch' | 'pen'), hover (false on touch).
 *
 * Mouse: tracks hover. Touch: only the drag position counts (no hover state), active while pressed.
 */
export function createPointer(target = window) {
  const pointer = {
    ndc: new Vector2(),
    world: new Vector3(),
    velocity: new Vector2(),
    active: false,
    hover: false,
    raw: new Vector2(),
    /** Lightly smoothed pointer for interactions that must feel instant (no perceptible lag). */
    fast: new Vector2(),
    fastVelocity: new Vector2(),
    type: 'mouse',
    /** Called every frame by the loop. */
    update,
    /** Projects ndc onto a world plane (fallback when nothing is hit). Returns true on hit. */
    projectToPlane,
    dispose,
  };

  const prev = new Vector2();
  const prevFast = new Vector2();
  const fastDelta = new Vector2();
  const frameDelta = new Vector2();
  const raycaster = new Raycaster();
  let initialised = false;

  const toNdc = (x, y) => pointer.raw.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);

  function onMove(e) {
    pointer.type = e.pointerType || 'mouse';
    if (pointer.type === 'touch' && !pointer.active) return; // touch: drag only
    toNdc(e.clientX, e.clientY);
    if (pointer.type !== 'touch') {
      pointer.active = true;
      pointer.hover = true;
    }
    if (!initialised) {
      // Snap on first contact so the cursor doesn't fly in from the centre.
      pointer.ndc.copy(pointer.raw);
      pointer.fast.copy(pointer.raw);
      prevFast.copy(pointer.raw);
      prev.copy(pointer.raw);
      initialised = true;
    }
  }

  function onDown(e) {
    pointer.type = e.pointerType || 'mouse';
    toNdc(e.clientX, e.clientY);
    pointer.active = true;
    pointer.hover = pointer.type !== 'touch';
    if (pointer.type === 'touch') {
      // A new touch starts where the finger lands.
      pointer.ndc.copy(pointer.raw);
      pointer.fast.copy(pointer.raw);
      prevFast.copy(pointer.raw);
      prev.copy(pointer.raw);
      initialised = true;
    }
  }

  function onUp(e) {
    if ((e.pointerType || pointer.type) === 'touch') {
      pointer.active = false;
      pointer.hover = false;
    }
  }

  function onLeave(e) {
    // Fired when the mouse leaves the window (relatedTarget null) — not when moving between elements.
    if (!e.relatedTarget && pointer.type !== 'touch') {
      pointer.active = false;
      pointer.hover = false;
    }
  }

  function onBlur() {
    pointer.active = false;
    pointer.hover = false;
  }

  target.addEventListener('pointermove', onMove, { passive: true });
  target.addEventListener('pointerdown', onDown, { passive: true });
  target.addEventListener('pointerup', onUp, { passive: true });
  target.addEventListener('pointercancel', onUp, { passive: true });
  document.addEventListener('pointerout', onLeave, { passive: true });
  window.addEventListener('blur', onBlur);

  function update(dt) {
    // 1) Weighty position: frame-rate–independent lerp toward the raw pointer.
    const a = dampFactor(POINTER_CONFIG.smoothing, dt);
    pointer.ndc.x += (pointer.raw.x - pointer.ndc.x) * a;
    pointer.ndc.y += (pointer.raw.y - pointer.ndc.y) * a;

    // 2) Velocity = delta between frames, normalised to a 60 Hz frame, then smoothed.
    frameDelta.subVectors(pointer.ndc, prev).multiplyScalar(dt > 0 ? 1 / (dt * 60) : 0);
    prev.copy(pointer.ndc);
    const v = dampFactor(POINTER_CONFIG.velocitySmoothing, dt);
    pointer.velocity.x += (frameDelta.x - pointer.velocity.x) * v;
    pointer.velocity.y += (frameDelta.y - pointer.velocity.y) * v;

    // 3) Fast channel: same idea with a much higher factor, so direct interactions track the cursor.
    const af = dampFactor(POINTER_CONFIG.fastSmoothing, dt);
    pointer.fast.x += (pointer.raw.x - pointer.fast.x) * af;
    pointer.fast.y += (pointer.raw.y - pointer.fast.y) * af;
    fastDelta.subVectors(pointer.fast, prevFast).multiplyScalar(dt > 0 ? 1 / (dt * 60) : 0);
    prevFast.copy(pointer.fast);
    pointer.fastVelocity.x += (fastDelta.x - pointer.fastVelocity.x) * v;
    pointer.fastVelocity.y += (fastDelta.y - pointer.fastVelocity.y) * v;
  }

  const planeHit = new Vector3();
  function projectToPlane(camera, plane = new Plane(new Vector3(0, 0, 1), 0)) {
    raycaster.setFromCamera(pointer.ndc, camera);
    const hit = raycaster.ray.intersectPlane(plane, planeHit);
    if (hit) pointer.world.copy(hit);
    return !!hit;
  }

  function dispose() {
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerdown', onDown);
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', onUp);
    document.removeEventListener('pointerout', onLeave);
    window.removeEventListener('blur', onBlur);
  }

  return pointer;
}
