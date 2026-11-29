import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  HalfFloatType,
  Matrix4,
  NearestFilter,
  Points,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { GPUComputationRenderer } from 'three/examples/jsm/misc/GPUComputationRenderer.js';
import velocityFrag from '../shaders/sim/velocity.glsl?raw';
import positionFrag from '../shaders/sim/position.glsl?raw';
import particlesVert from '../shaders/particles.vert.glsl?raw';
import particlesFrag from '../shaders/particles.frag.glsl?raw';

/** Tweakables — see README "Where to tweak". */
export const SNOW = {
  size: 128, // simulation texture size → 128² = 16,384 particles
  radius: 0.28, // cursor influence radius (NDC-height units)
  strength: 3.2, // cursor push strength
  spriteSize: 2.2,
};

/**
 * GPGPU snow: positions and velocities live in float render targets and are advanced entirely on the
 * GPU (ping-pong via GPUComputationRenderer), so the main thread — and the cursor — never stall.
 * Particles can morph into a target shape (setTargets) — used for the wolf constellation.
 */
export function createGpgpuSnow({ renderer, box, pixelRatio }) {
  const N = SNOW.size;
  const count = N * N;
  const gpu = new GPUComputationRenderer(N, N, renderer);
  // Half floats: enough precision for a few-metre volume, half the bandwidth, and wider device support.
  gpu.setDataType(HalfFloatType);

  const pos0 = gpu.createTexture();
  const vel0 = gpu.createTexture();
  const p = pos0.image.data;
  for (let i = 0; i < count; i++) {
    p[i * 4] = box.min.x + Math.random() * (box.max.x - box.min.x);
    p[i * 4 + 1] = box.min.y + Math.random() * (box.max.y - box.min.y);
    p[i * 4 + 2] = box.min.z + Math.random() * (box.max.z - box.min.z);
    p[i * 4 + 3] = Math.random(); // seed
  }

  const velVar = gpu.addVariable('textureVelocity', velocityFrag, vel0);
  const posVar = gpu.addVariable('texturePosition', positionFrag, pos0);
  gpu.setVariableDependencies(velVar, [velVar, posVar]);
  gpu.setVariableDependencies(posVar, [velVar, posVar]);

  // Targets: start as the initial positions so a morph before targets arrive is harmless.
  const targetData = new Float32Array(count * 4);
  targetData.set(p);
  const target = new DataTexture(targetData, N, N, RGBAFormat, FloatType);
  target.minFilter = target.magFilter = NearestFilter;
  target.needsUpdate = true;

  const viewProj = new Matrix4();
  const vu = velVar.material.uniforms;
  Object.assign(vu, {
    uTime: { value: 0 },
    uDelta: { value: 0 },
    uMorph: { value: 0 },
    tTarget: { value: target },
    uViewProj: { value: viewProj },
    uPointer: { value: new Vector2() },
    uPointerVel: { value: new Vector2() },
    uPointerActive: { value: 0 },
    uAspect: { value: 1 },
    uRadius: { value: SNOW.radius },
    uStrength: { value: SNOW.strength },
  });
  const pu = posVar.material.uniforms;
  Object.assign(pu, {
    uDelta: { value: 0 },
    uMorph: { value: 0 },
    uBoxMin: { value: box.min.clone() },
    uBoxMax: { value: box.max.clone() },
  });

  const err = gpu.init();
  if (err) throw new Error(`GPGPU init failed: ${err}`);

  // --- Render: one point per texel ------------------------------------------------------------
  const geo = new BufferGeometry();
  const refs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    refs[i * 2] = ((i % N) + 0.5) / N;
    refs[i * 2 + 1] = (Math.floor(i / N) + 0.5) / N;
  }
  geo.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)); // unused, sets draw count
  geo.setAttribute('aRef', new BufferAttribute(refs, 2));
  const mat = new ShaderMaterial({
    vertexShader: particlesVert,
    fragmentShader: particlesFrag,
    uniforms: {
      tPosition: { value: null },
      tVelocity: { value: null },
      uPixelRatio: { value: pixelRatio },
      uSize: { value: SNOW.spriteSize },
      uMorph: { value: 0 },
      uColorSlow: { value: new Color(0xeaf4ff) },
      uColorFast: { value: new Color(0x7fe3ff) },
      uOpacity: { value: 0.9 },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;

  return {
    points,
    /** @param {{camera, pointer, aspect, morph, active}} s */
    update(dt, t, s) {
      const d = Math.min(dt, 1 / 30); // never integrate a huge step after a stall
      viewProj.multiplyMatrices(s.camera.projectionMatrix, s.camera.matrixWorldInverse);
      vu.uTime.value = t;
      vu.uDelta.value = d;
      vu.uMorph.value = s.morph;
      vu.uPointer.value.copy(s.pointer);
      vu.uPointerVel.value.copy(s.pointerVel);
      vu.uPointerActive.value = s.active;
      vu.uAspect.value = s.aspect;
      pu.uDelta.value = d;
      pu.uMorph.value = s.morph;
      gpu.compute();
      mat.uniforms.tPosition.value = gpu.getCurrentRenderTarget(posVar).texture;
      mat.uniforms.tVelocity.value = gpu.getCurrentRenderTarget(velVar).texture;
      mat.uniforms.uMorph.value = s.morph;
    },
    /** World-space targets, xyz per particle (Float32Array of length count*3). */
    setTargets(xyz) {
      for (let i = 0; i < count; i++) {
        targetData[i * 4] = xyz[i * 3];
        targetData[i * 4 + 1] = xyz[i * 3 + 1];
        targetData[i * 4 + 2] = xyz[i * 3 + 2];
      }
      target.needsUpdate = true;
    },
    setPixelRatio(dpr) {
      mat.uniforms.uPixelRatio.value = dpr;
    },
    /** Resize the wrap-around snow volume (called on viewport resize). */
    setBox(min, max) {
      pu.uBoxMin.value.copy(min);
      pu.uBoxMax.value.copy(max);
    },
    count,
    dispose() {
      gpu.dispose();
      geo.dispose();
      mat.dispose();
      target.dispose();
    },
  };
}

/**
 * Samples `count` points on the wolf. A pixel belongs to the wolf when it is in the foreground (depth map)
 * AND looks like white fur in the photo (bright, low saturation) — so the outline follows the real animal
 * even when the depth map is only approximate. ~55% of points go on the silhouette edge (mask boundary)
 * so the outline reads clearly; the rest fill the body. Returns plane-local positions (x, y in plane
 * units, z = depth 0..1) — resolution-independent. Runs once at load (192×128 grid, a few ms).
 */
export function sampleSilhouette(depthSource, count, { aspect, subject, photo = null, threshold = 0.5 }) {
  const W = 192;
  const H = Math.round(W / aspect);
  const read = (src) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0, W, H);
    return ctx.getImageData(0, 0, W, H).data;
  };
  const dpx = read(depthSource);
  const ipx = photo ? read(photo) : null;
  const depthAt = (x, y) => dpx[(y * W + x) * 4] / 255;

  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    if (v < subject.v0 || v > subject.v1) continue;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      if (u < subject.u0 || u > subject.u1) continue;
      if (depthAt(x, y) < threshold) continue;
      if (ipx) {
        const i = (y * W + x) * 4;
        const r = ipx[i] / 255;
        const g = ipx[i + 1] / 255;
        const b = ipx[i + 2] / 255;
        const max = Math.max(r, g, b);
        const sat = max > 0 ? (max - Math.min(r, g, b)) / max : 0;
        if (max < 0.55 || sat > 0.32) continue; // not white fur
      }
      mask[y * W + x] = 1;
    }
  }
  const body = [];
  const edge = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!mask[y * W + x]) continue;
      body.push(x, y);
      if (!mask[y * W + x - 1] || !mask[y * W + x + 1] || !mask[(y - 1) * W + x] || !mask[(y + 1) * W + x]) edge.push(x, y);
    }
  }
  const out = new Float32Array(count * 3);
  if (!body.length) return out;
  for (let i = 0; i < count; i++) {
    const pool = edge.length && Math.random() < 0.55 ? edge : body;
    const k = Math.floor(Math.random() * (pool.length / 2)) * 2;
    const x = pool[k] + Math.random() - 0.5;
    const y = pool[k + 1] + Math.random() - 0.5;
    out[i * 3] = (x / W - 0.5) * aspect;
    out[i * 3 + 1] = 0.5 - y / H;
    out[i * 3 + 2] = depthAt(Math.round(Math.min(W - 1, Math.max(0, x))), Math.round(Math.min(H - 1, Math.max(0, y))));
  }
  return out;
}
