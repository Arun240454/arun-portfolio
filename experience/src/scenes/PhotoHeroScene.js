import {
  CatmullRomCurve3,
  Color,
  LinearFilter,
  Mesh,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import photoVert from '../shaders/photo.vert.glsl?raw';
import photoFrag from '../shaders/photo.frag.glsl?raw';
import backdropVert from '../shaders/backdrop.vert.glsl?raw';
import backdropFrag from '../shaders/backdrop.frag.glsl?raw';
import { createGpgpuSnow, sampleSilhouette } from './GpgpuSnow.js';
import { journeyState } from '../utils/journey.js';
import { createFallbackDepth } from '../utils/fallbackDepth.js';
import { createNoiseTexture } from '../utils/noiseTexture.js';
import { damp } from '../utils/math.js';

// Assets are discovered at build time: drop wolf-depth.png next to wolf.jpg and it is used automatically.
const images = import.meta.glob('../assets/hero/wolf.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' });
const depths = import.meta.glob('../assets/hero/wolf-depth.png', { eager: true, query: '?url', import: 'default' });
export const heroAssets = {
  image: Object.values(images)[0],
  depth: Object.values(depths)[0] ?? null,
};

/** Tweakables for the 2.5D hero. */
export const HERO = {
  aspect: 1536 / 1024, // source image aspect
  depthScale: 0.55, // relief between far and near (world units); higher = stronger 3D, more edge stretch
  cameraZ: 4,
  fov: 30,
  overscan: 1.02, // when the photo covers the screen, draw it a touch larger (the backdrop hides any edge anyway)
  /**
   * The part of the image that must ALWAYS be fully visible (UV, top-left origin): the whole wolf from
   * ear tips to paws and tail tip to chest. Framing fits this box first, then fills the screen if it can.
   */
  subject: { u0: 0.055, u1: 0.765, v0: 0.05, v1: 0.885 },
  margin: 0.035, // breathing room around the subject, as a fraction of the screen
  parallax: 0.16, // camera travel at the screen edge
  mist: 0.9,
  wind: 0.0016,
};

/**
 * Responsive framing (pure, unit-friendly). Given the screen aspect and the visible height at the
 * photo plane, returns the plane scale (= its height in world units) and offset so that:
 *  1. the subject box (whole wolf) is always fully visible with a margin, and centred;
 *  2. if the photo can ALSO cover the whole screen at that size, it does (no empty space);
 *  3. when it covers, the offset is clamped so the photo's edges never come into view.
 */
export function frameSubject(screenAspect, visibleH, h = HERO) {
  const visibleW = visibleH * screenAspect;
  const { u0, u1, v0, v1 } = h.subject;
  const boxW = (u1 - u0) * h.aspect; // subject size in units of plane height
  const boxH = v1 - v0;
  const usable = 1 - 2 * h.margin;
  const fitScale = Math.min((visibleW * usable) / boxW, (visibleH * usable) / boxH);
  const coverScale = Math.max(visibleW / h.aspect, visibleH) * h.overscan;
  const scale = Math.min(fitScale, coverScale);
  const covers = scale >= coverScale - 1e-9;

  // Centre the subject on screen...
  let x = -((u0 + u1) / 2 - 0.5) * h.aspect * scale;
  let y = ((v0 + v1) / 2 - 0.5) * scale;
  // ...but never slide a covering photo far enough to expose its edges.
  const slackX = Math.max(0, (h.aspect * scale - visibleW) / 2);
  const slackY = Math.max(0, (scale - visibleH) / 2);
  x = Math.min(slackX, Math.max(-slackX, x));
  y = Math.min(slackY, Math.max(-slackY, y));
  return { scale, x, y, covers };
}

export async function createPhotoHeroScene({ gl, pointer, onProgress = () => {}, reducedMotion = false }) {
  const { renderer } = gl;
  // The photo is already graded: show it faithfully (no ACES re-tone-mapping).
  renderer.toneMapping = NoToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new Scene();
  scene.background = new Color(0x0b1730);
  const camera = new PerspectiveCamera(HERO.fov, 1, 0.05, 50);
  camera.position.set(0, 0, HERO.cameraZ);

  const loader = new TextureLoader();
  const image = await loader.loadAsync(heroAssets.image);
  image.colorSpace = SRGBColorSpace;
  // Low anisotropy: the photo faces the camera; 16x filtering would only cost fill-rate on steep relief slopes.
  image.anisotropy = 2;
  onProgress(0.5);
  let depth;
  if (heroAssets.depth) {
    depth = await loader.loadAsync(heroAssets.depth);
    depth.minFilter = depth.magFilter = LinearFilter;
    depth.generateMipmaps = false;
  } else {
    depth = createFallbackDepth();
  }
  onProgress(0.8);

  // Dense plane so the depth relief is smooth (~300×200 quads).
  const geo = new PlaneGeometry(HERO.aspect, 1, 300, 200);
  const uniforms = {
    uImage: { value: image },
    uDepth: { value: depth },
    // The hand-made fallback depth is only approximate, so use gentler relief until a real depth map exists.
    uDepthScale: { value: heroAssets.depth ? HERO.depthScale : HERO.depthScale * 0.45 },
    uMouse: { value: pointer.world },
    uHover: { value: 0 },
    uTime: { value: 0 },
    uMist: { value: HERO.mist },
    uMistColor: { value: new Color(0xdbe8f7) },
    uWind: { value: HERO.wind },
    uFrost: { value: 0 },
    uResolution: { value: new Vector2(1, 1) },
    uGrain: { value: 0.03 },
    uDim: { value: 0 },
    uShift: { value: 0 },
  };
  uniforms.uNoise = { value: createNoiseTexture() };
  const photo = new Mesh(
    geo,
    new ShaderMaterial({ vertexShader: photoVert, fragmentShader: photoFrag, uniforms }),
  );
  // Opaque and drawn first: it fills the depth buffer, so the backdrop behind it is skipped by the depth test.
  photo.renderOrder = 0;
  // Sit the far plane slightly behind z = 0 so the relief is centred on the focus distance.
  photo.position.z = -uniforms.uDepthScale.value * 0.5;
  scene.add(photo);

  // Backdrop: a big plane right behind the photo that continues the image beyond its edges,
  // aligned with it (see backdrop.frag.glsl). Always on, so parallax can never reveal an edge.
  const photoCenter = new Vector2();
  const photoSize = new Vector2();
  const backdropMat = new ShaderMaterial({
    vertexShader: backdropVert,
    fragmentShader: backdropFrag,
    uniforms: { uImage: { value: image }, uFrost: uniforms.uFrost, uDim: uniforms.uDim, uResolution: uniforms.uResolution, uMistColor: uniforms.uMistColor, uPhotoCenter: { value: photoCenter }, uPhotoSize: { value: photoSize } },
    depthWrite: false,
  });
  const backdrop = new Mesh(new PlaneGeometry(40, 40), backdropMat);
  backdrop.position.z = photo.position.z - 0.002;
  backdrop.renderOrder = 1; // after the photo → only pixels the photo does NOT cover are shaded
  scene.add(backdrop);

  // GPGPU snow (16k particles simulated on the GPU) — or none at all with reduced motion.
  const snow = reducedMotion ? null : createGpgpuSnow({ renderer, box: { min: new Vector3(-2, -1.5, -0.4), max: new Vector3(2, 1.5, 1.6) }, pixelRatio: gl.size.dpr });
  if (snow) scene.add(snow.points);
  // Wolf constellation targets: sampled once from the depth map (plane-local), mapped to world on resize.
  const silhouette = snow ? sampleSilhouette(depth.image, snow.count, { aspect: HERO.aspect, subject: HERO.subject, photo: image.image }) : null;
  const targetsWorld = silhouette ? new Float32Array(silhouette.length) : null;
  const tmp = new Vector3();

  // Camera journey: CatmullRom paths for position and look-at target, rebuilt on resize.
  let posPath = null;
  let lookPath = null;
  const EYES = { u: 0.637, v: 0.256 }; // between the wolf's eyes in the source image
  const local = (u, v) => new Vector3((u - 0.5) * HERO.aspect, 0.5 - v, 0);

  let lastW = 0;
  let lastH = 0;
  function resize({ width, height, dpr }) {
    // Resolution-only change (auto quality): just update DPR-dependent uniforms — no CPU-heavy rebuilds,
    // so adapting quality can never stall the main thread (or the cursor).
    uniforms.uResolution.value.set(width * dpr, height * dpr);
    snow?.setPixelRatio(dpr);
    if (width === lastW && height === lastH) return;
    lastW = width;
    lastH = height;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * HERO.cameraZ;
    const fit = frameSubject(camera.aspect, visibleH);
    photo.scale.set(fit.scale, fit.scale, 1);
    photo.position.x = fit.x;
    photo.position.y = fit.y;
    photo.updateMatrixWorld();
    photoCenter.set(fit.x, fit.y);
    photoSize.set(HERO.aspect * fit.scale, fit.scale);

    const relief = uniforms.uDepthScale.value;
    const eye = photo.localToWorld(local(EYES.u, EYES.v));
    eye.z = photo.position.z + 0.84 * relief;
    const sub = HERO.subject;
    const centre = photo.localToWorld(local((sub.u0 + sub.u1) / 2, (sub.v0 + sub.v1) / 2));
    centre.z = 0;
    const Z = HERO.cameraZ;
    posPath = new CatmullRomCurve3(
      [new Vector3(0, 0, Z), new Vector3(eye.x * 0.85, eye.y * 0.9, Z * 0.62), new Vector3(centre.x - 0.1, centre.y + 0.05, Z * 0.97), new Vector3(0, 0.08, Z - 0.55)],
      false,
      'centripetal',
    );
    lookPath = new CatmullRomCurve3([new Vector3(0, 0, 0), eye, centre, new Vector3(0, 0, 0)], false, 'centripetal');

    if (snow) {
      const halfW = (visibleH * camera.aspect) / 2;
      snow.setBox(new Vector3(-halfW * 1.15, -visibleH * 0.6, -0.4), new Vector3(halfW * 1.15, visibleH * 0.6, 1.6));
      for (let i = 0; i < silhouette.length; i += 3) {
        tmp.set(silhouette[i], silhouette[i + 1], 0);
        photo.localToWorld(tmp);
        targetsWorld[i] = tmp.x;
        targetsWorld[i + 1] = tmp.y;
        targetsWorld[i + 2] = photo.position.z + silhouette[i + 2] * relief + 0.04;
      }
      snow.setTargets(targetsWorld);
    }
  }

  let progress = 0; // journey progress 0..1 (eased)
  let progressTarget = 0;
  let frost = 0;
  /** Journey progress from the page (0 = hero, 1 = journey finished → content). */
  const setJourney = (p) => {
    progressTarget = Math.min(1, Math.max(0, p));
  };
  const camPos = new Vector3(0, 0, HERO.cameraZ);
  const camLook = new Vector3();
  const goalPos = new Vector3();
  const goalLook = new Vector3();

  function update(dt, elapsed) {
    pointer.projectToPlane(camera); // world point on z = 0 (used by the photo hover bulge)
    uniforms.uTime.value = elapsed;
    const active = damp(uniforms.uHover.value, pointer.active ? 1 : 0, 0.08, dt);
    uniforms.uHover.value = active;

    // Lenis already smooths scrolling; a light extra ease keeps the camera silky on wheel ticks.
    progress = damp(progress, progressTarget, 0.18, dt);
    const s = journeyState(progress);
    frost = s.frost;
    uniforms.uFrost.value = s.frost;
    uniforms.uDim.value = reducedMotion ? 0 : s.dim;
    uniforms.uShift.value = reducedMotion ? 0 : s.shift;

    if (posPath) {
      // Reduced motion: no camera travel — only the frost changes.
      posPath.getPoint(reducedMotion ? (progress > 0.9 ? 1 : 0) : s.t, goalPos);
      lookPath.getPoint(reducedMotion ? (progress > 0.9 ? 1 : 0) : s.t, goalLook);
      // Parallax on top of the path (weighty, lerped pointer), reduced when zoomed in close.
      const zoom = 1 - Math.min(1, (HERO.cameraZ - goalPos.z) / (HERO.cameraZ * 0.4));
      const par = reducedMotion ? 0 : HERO.parallax * (0.4 + 0.6 * zoom);
      goalPos.x += pointer.ndc.x * par;
      goalPos.y += pointer.ndc.y * par * 0.6;
      const k = Math.min(1, dt * 8);
      camPos.lerp(goalPos, k);
      camLook.lerp(goalLook, k);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      camera.updateMatrixWorld();
    }

    // Particles use the FAST pointer channel so they respond under the cursor with no perceptible lag.
    snow?.update(dt, elapsed, { camera, pointer: pointer.fast, pointerVel: pointer.fastVelocity, active, aspect: camera.aspect, morph: s.morph });
  }

  const focusDistance = () => HERO.cameraZ;

  function dispose() {
    geo.dispose();
    photo.material.dispose();
    image.dispose();
    uniforms.uNoise.value.dispose();
    backdrop.geometry.dispose();
    backdropMat.dispose();
    depth.dispose();
    snow?.dispose();
  }

  onProgress(1);
  return { scene, camera, resize, update, dispose, focusDistance, setJourney, frost: () => frost, snow, usingFallbackDepth: !heroAssets.depth };
}
