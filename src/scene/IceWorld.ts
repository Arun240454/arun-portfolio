import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  EdgesGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Timer,
  TorusGeometry,
  TorusKnotGeometry,
  BoxGeometry,
  CircleGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { cameraOnSpline, cappedPixelRatio, type CameraKeyframe, clamp, lerp } from '../lib/scrollMath';
import type { Quality } from './capabilities';
import { BLOCK_POSITIONS, keyframeFor, MEDALLION_CENTER, PILLAR_POSITIONS } from './keyframes';
import { auroraFragment, auroraVertex, mistFragment, mistVertex, snowFragment, snowVertex } from './shaders';

export interface WorldOptions {
  animated: boolean;
  quality: Quality;
  base: string;
  shotIds: string[];
  theme: 'dark' | 'light';
  medallions: number;
  onProgress?: (fraction: number) => void;
}

export interface WorldHandle {
  setCursor(cursor: number): void;
  setParallax(x: number, y: number): void;
  setTheme(theme: 'dark' | 'light'): void;
  setPaused(paused: boolean): void;
  /** Returns the shot id of the 3D object under the pointer (e.g. "proj-2"), or null. */
  pick(clientX: number, clientY: number): string | null;
  dispose(): void;
  readonly canvas: HTMLCanvasElement;
}

const THEMES = {
  dark: { bg: 0x03060f, fog: 0x050b1c, fogDensity: 0.028, exposure: 1.0, aurora: 0.7, hemi: 0.35, stars: 0.9, floor: 0x081428 },
  light: { bg: 0xb9cfe6, fog: 0xc7d9ec, fogDensity: 0.02, exposure: 1.15, aurora: 0.25, hemi: 1.2, stars: 0, floor: 0x9fb9d6 },
} as const;

const QUALITY = {
  high: { maxDpr: 1.75, snow: 3200, shards: 150, stars: 900, bloom: true, transmission: true, antialias: true },
  medium: { maxDpr: 1.5, snow: 1500, shards: 80, stars: 500, bloom: true, transmission: true, antialias: false },
  low: { maxDpr: 1, snow: 600, shards: 40, stars: 300, bloom: false, transmission: false, antialias: false },
} as const;

function yieldToMain(): Promise<void> {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) return s.yield();
  return new Promise((r) => setTimeout(r, 0));
}

/** Deterministic PRNG so the world layout is the same on every visit. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Procedural frost normal map: fine random facets that catch light like rime ice. */
function frostTexture(): DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const r = rng(7);
  for (let i = 0; i < size * size; i++) {
    const nx = (r() - 0.5) * 0.9;
    const ny = (r() - 0.5) * 0.9;
    data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Night-sky environment for reflections/refraction: gradient dome + aurora-coloured light strips. */
function buildEnvironment(renderer: WebGLRenderer) {
  const env = new Scene();
  const dome = new Mesh(
    new SphereGeometry(50, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.02,0.05,0.12), vec3(0.10,0.22,0.42), smoothstep(-0.2,0.6,h)); c += vec3(0.25,0.75,0.95) * exp(-abs(h-0.05)*18.0) * 0.3; gl_FragColor = vec4(c,1.0); }',
    }),
  );
  env.add(dome);
  const strip = (hex: number, k: number, pos: [number, number, number], w: number, h: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k), side: 2 }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  strip(0x48ffb6, 1.6, [0, 26, -30], 60, 6);
  strip(0x66e3ff, 1.4, [-25, 18, -20], 30, 4);
  strip(0xffffff, 2.6, [10, 30, 25], 18, 12);
  strip(0xb29cff, 1.2, [30, 6, 5], 20, 3);
  const pm = new PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.035);
  pm.dispose();
  env.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as Material).dispose();
    }
  });
  return rt.texture;
}

function iceMaterial(
  q: Quality,
  opts: { thickness?: number; tint?: number; frost?: DataTexture | null; roughness?: number; glow?: number } = {},
) {
  const frost = opts.frost ?? null;
  if (!QUALITY[q].transmission) {
    return new MeshPhysicalMaterial({
      color: opts.tint ?? 0xcfeaff,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 1.6,
      clearcoat: 1,
      flatShading: true,
      ...(frost ? { normalMap: frost, normalScale: new Vector2(0.15, 0.15) } : {}),
    });
  }
  return new MeshPhysicalMaterial({
    color: opts.tint ?? 0xeaf8ff,
    transmission: 1,
    thickness: opts.thickness ?? 1,
    roughness: opts.roughness ?? 0.015,
    ior: 1.31,
    emissive: new Color(opts.glow ?? 0x0a2238),
    emissiveIntensity: 1,
    attenuationColor: new Color(0x7fd6ff),
    attenuationDistance: 2.4,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    specularIntensity: 1,
    envMapIntensity: 1.4,
    flatShading: true,
  });
}

const glow = (hex: number, intensity = 2.4) =>
  new MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity, roughness: 0.3, metalness: 0, flatShading: true });

function buildAurora() {
  const mat = new ShaderMaterial({
    vertexShader: auroraVertex,
    fragmentShader: auroraFragment,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uColorA: { value: new Color(0x2bffa8) },
      uColorB: { value: new Color(0x33d6ff) },
      uColorC: { value: new Color(0x8f6bff) },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
  });
  const mesh = new Mesh(new PlaneGeometry(260, 70), mat);
  mesh.position.set(0, 30, -105);
  mesh.rotation.x = 0.18;
  return mesh;
}

function buildStars(count: number) {
  const r = rng(11);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = r() * Math.PI * 2;
    const phi = Math.acos(1 - (r() * 0.5 + 0.03));
    positions.set([150 * Math.sin(phi) * Math.cos(theta), 150 * Math.cos(phi) - 15, 150 * Math.sin(phi) * Math.sin(theta) - 20], i * 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  return new Points(
    geo,
    new PointsMaterial({ color: 0xe6f3ff, size: 0.6, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 }),
  );
}

function buildSnow(count: number, pixelRatio: number) {
  const r = rng(5);
  const box = new Vector3(60, 24, 60);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([(r() - 0.5) * box.x + 6, r() * box.y, (r() - 0.5) * box.z - 8], i * 3);
    seeds[i] = r();
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  const mat = new ShaderMaterial({
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio }, uBox: { value: box }, uColor: { value: new Color(0xeaf4ff) } },
    transparent: true,
    depthWrite: false,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

function buildMist(origin: Vector3, forward: Vector3, pixelRatio: number) {
  const r = rng(3);
  const count = 36;
  const positions = new Float32Array(count * 3);
  const dirs = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([origin.x, origin.y, origin.z], i * 3);
    const d = forward
      .clone()
      .multiplyScalar(0.7 + r() * 0.5)
      .add(new Vector3((r() - 0.5) * 0.5, (r() - 0.3) * 0.35, (r() - 0.5) * 0.5));
    dirs.set([d.x, d.y, d.z], i * 3);
    seeds[i] = r();
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('aDir', new BufferAttribute(dirs, 3));
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  const mat = new ShaderMaterial({
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
    transparent: true,
    depthWrite: false,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/** Ice cliffs and peaks ringing the world. */
function buildCliffs(q: Quality) {
  const g = new Group();
  const r = rng(21);
  const rock = new MeshStandardMaterial({ color: 0x1a2c52, roughness: 0.55, metalness: 0.1, flatShading: true, envMapIntensity: 0.8 });
  const cap = new MeshPhysicalMaterial({ color: 0xdff1ff, roughness: 0.25, clearcoat: 1, flatShading: true, envMapIntensity: 1.2 });
  const count = q === 'low' ? 14 : 22;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.2;
    const dist = 55 + r() * 25;
    const h = 10 + r() * 18;
    const rad = 6 + r() * 7;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist - 15;
    const peak = new Mesh(new ConeGeometry(rad, h, 5 + Math.floor(r() * 3), 1), rock);
    peak.position.set(x, h / 2 - 3, z);
    peak.rotation.y = r() * Math.PI;
    const top = new Mesh(new ConeGeometry(rad * 0.42, h * 0.42, peak.geometry.parameters.radialSegments, 1), cap);
    top.position.set(x, h - 3 - h * 0.21 + 0.02, z);
    top.rotation.y = peak.rotation.y;
    g.add(peak, top);
  }
  return g;
}

/** Scattered ice crystals (one instanced draw call). */
function buildShards(count: number, env: { blocked: Vec2Like[] }) {
  const geo = new OctahedronGeometry(1, 0);
  const mat = new MeshPhysicalMaterial({
    color: 0xbfe6ff,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    envMapIntensity: 1.8,
    flatShading: true,
    emissive: 0x0b3a5c,
    emissiveIntensity: 0.6,
  });
  const mesh = new InstancedMesh(geo, mat, count);
  const r = rng(33);
  const m = new Matrix4();
  const q = new Quaternion();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 20) {
    const a = r() * Math.PI * 2;
    const d = 5 + Math.pow(r(), 0.7) * 38;
    const x = Math.cos(a) * d + 4;
    const z = Math.sin(a) * d - 10;
    if (env.blocked.some((b) => Math.hypot(b.x - x, b.z - z) < b.r)) continue;
    const s = 0.15 + r() * 0.55;
    q.setFromAxisAngle(new Vector3(r() - 0.5, 1, r() - 0.5).normalize(), r() * Math.PI);
    m.compose(new Vector3(x, s * 1.2 - 0.1, z), q, new Vector3(s * 0.45, s * (1.6 + r() * 1.8), s * 0.45));
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
interface Vec2Like {
  x: number;
  z: number;
  r: number;
}

/** Glowing artifacts frozen inside each project's ice block. */
function buildArtifact(i: number): Mesh | Group {
  const colors = [0x48ffb6, 0x66e3ff, 0xb29cff, 0x7dfff0];
  const mat = glow(colors[i % colors.length]!, 2.2);
  switch (i % 4) {
    case 0:
      return new Mesh(new IcosahedronGeometry(0.55, 1), mat); // AI "mind"
    case 1:
      return new Mesh(new TorusKnotGeometry(0.4, 0.11, 90, 8), mat); // automation engine
    case 2: {
      const g = new Group(); // dashboard bars
      [0.5, 0.9, 0.65, 1.15].forEach((h, k) => {
        const bar = new Mesh(new BoxGeometry(0.22, h, 0.22), mat);
        bar.position.set(-0.42 + k * 0.28, h / 2 - 0.55, 0);
        g.add(bar);
      });
      return g;
    }
    default: {
      const g = new Group(); // search lens
      const ring = new Mesh(new TorusGeometry(0.38, 0.08, 10, 32), mat);
      ring.position.set(-0.1, 0.15, 0);
      const handle = new Mesh(new CylinderGeometry(0.07, 0.07, 0.6, 8), mat);
      handle.position.set(0.32, -0.32, 0);
      handle.rotation.z = Math.PI / 4;
      g.add(ring, handle);
      return g;
    }
  }
}

const VignetteGrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.55 }, uGrain: { value: 0.045 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uGrain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = distance(vUv, vec2(0.5));
      c.rgb *= mix(1.0, smoothstep(0.9, 0.25, d), uVignette);
      c.rgb += (h(vUv * 1000.0 + fract(uTime * 7.0)) - 0.5) * uGrain;
      gl_FragColor = c; }`,
};

export async function createIceWorld(container: HTMLElement, opts: WorldOptions): Promise<WorldHandle> {
  const Q = QUALITY[opts.quality];
  const progress = (f: number) => opts.onProgress?.(clamp(f));
  const narrowQuery = matchMedia('(max-width: 767px), (max-aspect-ratio: 4/5)');
  const dpr = () => Math.min(Q.maxDpr, cappedPixelRatio(devicePixelRatio, innerWidth));

  const renderer = new WebGLRenderer({ antialias: Q.antialias, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr());
  renderer.setSize(container.clientWidth || innerWidth, container.clientHeight || innerHeight, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'scene__canvas';
  const frameCanvas = canvas as HTMLCanvasElement & { frames?: number };

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 500);
  scene.environment = buildEnvironment(renderer);
  progress(0.1);
  await yieldToMain();

  const hemi = new HemisphereLight(0x8fb8ff, 0x0a1430, 0.35);
  const moon = new DirectionalLight(0xd6e8ff, 1.6);
  moon.position.set(-6, 10, 6);
  const rim = new DirectionalLight(0x48ffb6, 2.4);
  rim.position.set(2, 4, -8);
  const key = new DirectionalLight(0xbfe4ff, 1.0);
  key.position.set(6, 4, 8);
  scene.add(hemi, moon, rim, key);

  const frost = frostTexture();
  const floorMat = new MeshPhysicalMaterial({
    color: THEMES.dark.floor,
    roughness: 0.8,
    metalness: 0,
    specularIntensity: 0.12,
    clearcoat: 0,
    envMapIntensity: 0.2,
    normalMap: frost,
    normalScale: new Vector2(0.06, 0.06),
  });
  frost.repeat.set(40, 40);
  const floor = new Mesh(new CircleGeometry(140, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.5;

  const blockFrost = frostTexture();
  // Frosted (not mirror-smooth) plinth: a glossy flat top would reflect the rim light straight into the lens.
  const plinth = new Mesh(
    new CylinderGeometry(1.7, 2.0, 0.5, 6),
    new MeshPhysicalMaterial({
      color: 0x58789c,
      roughness: 0.6,
      metalness: 0,
      specularIntensity: 0.3,
      envMapIntensity: 0.45,
      flatShading: true,
      normalMap: blockFrost,
      normalScale: new Vector2(0.3, 0.3),
    }),
  );
  plinth.position.y = -0.25;

  const aurora = buildAurora();
  const stars = buildStars(Q.stars);
  scene.add(floor, plinth, aurora, stars, buildCliffs(opts.quality));
  await yieldToMain();

  // Experience pillars.
  const pillarGlows: MeshStandardMaterial[] = [];
  const spinners: Object3D[] = [];
  PILLAR_POSITIONS.forEach(([x, , z], i) => {
    const h = 4.4 - i * 0.35;
    const pillar = new Mesh(
      new CylinderGeometry(0.5, 0.72, h, 6),
      iceMaterial(opts.quality, { thickness: 0.8, frost: blockFrost, tint: 0xdff3ff, glow: 0x103a5e }),
    );
    pillar.position.set(x, h / 2 - 0.5, z);
    const gm = glow(0x66e3ff, 1.2);
    pillarGlows.push(gm);
    const crystal = new Mesh(new OctahedronGeometry(0.32, 0), gm);
    crystal.position.set(x, h - 0.5 + 0.7, z);
    const ring = new Mesh(new TorusGeometry(0.62, 0.025, 6, 48), gm);
    ring.position.copy(crystal.position);
    ring.rotation.x = Math.PI / 2;
    spinners.push(crystal, ring);
    scene.add(pillar, crystal, ring);
  });
  await yieldToMain();

  // Project ice blocks with frozen artifacts.
  const blocks: Mesh[] = [];
  const artifacts: (Mesh | Group)[] = [];
  BLOCK_POSITIONS.forEach(([x, y, z], i) => {
    const block = new Mesh(
      new RoundedBoxGeometry(2.2, 2.2, 2.2, 3, 0.16),
      iceMaterial(opts.quality, { thickness: 2.2, frost: blockFrost, glow: 0x0c2a44 }),
    );
    block.position.set(x, y, z);
    block.rotation.y = -0.35 + i * 0.12;
    block.userData.shot = `proj-${i}`;
    const art = buildArtifact(i);
    art.position.copy(block.position);
    blocks.push(block);
    artifacts.push(art);
    scene.add(art, block);
  });

  // Certification medallions orbiting above the wolf.
  const medallions = new Group();
  medallions.position.set(...MEDALLION_CENTER);
  medallions.scale.setScalar(0.001);
  medallions.visible = false;
  const medalGlows: MeshStandardMaterial[] = [];
  for (let i = 0; i < opts.medallions; i++) {
    const a = (i / opts.medallions) * Math.PI * 2;
    const m = new Group();
    const plate = new Mesh(new CylinderGeometry(0.62, 0.62, 0.12, 6), iceMaterial(opts.quality, { thickness: 0.2 }));
    plate.rotation.x = Math.PI / 2;
    const gm = glow(i % 2 ? 0xb29cff : 0x48ffb6, 1.4);
    medalGlows.push(gm);
    const core = new Mesh(new TorusGeometry(0.34, 0.035, 6, 6), gm);
    m.add(plate, core);
    m.position.set(Math.cos(a) * 3, Math.sin(a * 2) * 0.3, Math.sin(a) * 3);
    m.lookAt(0, m.position.y, 0);
    medallions.add(m);
  }
  scene.add(medallions);

  const blocked: Vec2Like[] = [
    { x: 0, z: 0, r: 4 },
    ...PILLAR_POSITIONS.map(([x, , z]) => ({ x, z, r: 2.5 })),
    ...BLOCK_POSITIONS.map(([x, , z]) => ({ x, z, r: 3 })),
    ...opts.shotIds
      .flatMap((id) => [false, true].map((n) => keyframeFor(id, n)))
      .map((k) => ({ x: k.position[0], z: k.position[2], r: 4 })),
  ];
  scene.add(buildShards(Q.shards, { blocked }));
  await yieldToMain();

  const snow = opts.animated ? buildSnow(Q.snow, dpr()) : null;
  if (snow) scene.add(snow);
  progress(0.3);

  // --- Crystal wolf --------------------------------------------------------------------------
  const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  let head: Object3D | null = null;
  let tail: Object3D | null = null;
  let body: Object3D | null = null;
  let mist: Points<BufferGeometry, ShaderMaterial> | null = null;
  const edgeMat = new LineBasicMaterial({
    color: 0x8ff3ff,
    transparent: true,
    opacity: 0.5,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  try {
    const gltf = await loader.loadAsync(`${opts.base}models/snow-wolf.glb`, (e) => {
      if (e.total) progress(0.3 + 0.45 * (e.loaded / e.total));
    });
    const wolf = gltf.scene;
    const crystal = iceMaterial(opts.quality, { thickness: 0.9, tint: 0xf2fbff, glow: 0x123456 });
    const crystalDark = iceMaterial(opts.quality, { thickness: 0.9, tint: 0xbfe3ff, glow: 0x0e2c4a });
    const eye = new MeshStandardMaterial({ color: 0xb5fbff, emissive: 0x6ff6ff, emissiveIntensity: 4 });
    const nose = new MeshStandardMaterial({ color: 0x0d1626, roughness: 0.2, metalness: 0.3 });
    wolf.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const name = (o.material as { name?: string }).name ?? '';
      o.material = name === 'Eyes' ? eye : name === 'Nose' ? nose : name === 'FurDark' ? crystalDark : crystal;
      if (name !== 'Eyes' && name !== 'Nose') o.add(new LineSegments(new EdgesGeometry(o.geometry, 18), edgeMat));
    });
    head = wolf.getObjectByName('Head') ?? null;
    tail = wolf.getObjectByName('Tail') ?? null;
    body = wolf.getObjectByName('Body') ?? null;
    wolf.rotation.y = -0.5;
    wolf.scale.setScalar(1.15);
    scene.add(wolf);
    wolf.updateMatrixWorld(true);
    const snout = wolf.getObjectByName('Snout');
    if (snout && opts.animated) {
      const origin = snout.getWorldPosition(new Vector3());
      const forward = new Vector3(1, -0.05, 0).applyQuaternion(snout.getWorldQuaternion(new Quaternion())).normalize();
      mist = buildMist(origin, forward, dpr());
      scene.add(mist);
    }
  } catch (err) {
    console.warn('[scene] wolf model failed to load; continuing without it', err);
  } finally {
    draco.dispose();
  }
  progress(0.8);

  // --- Post-processing ------------------------------------------------------------------------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = Q.bloom ? new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.5, 0.86) : null;
  if (bloom) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grain = new ShaderPass(VignetteGrainShader);
  composer.addPass(grain);

  // --- Theme ----------------------------------------------------------------------------------
  const fog = new FogExp2(THEMES.dark.fog, THEMES.dark.fogDensity);
  scene.fog = fog;
  let auroraBase = 1;
  function applyTheme(theme: 'dark' | 'light') {
    const t = THEMES[theme];
    scene.background = new Color(t.bg);
    fog.color.setHex(t.fog);
    fog.density = t.fogDensity;
    renderer.toneMappingExposure = t.exposure;
    auroraBase = t.aurora;
    hemi.intensity = t.hemi;
    floorMat.color.setHex(t.floor);
    (stars.material as PointsMaterial).opacity = t.stars;
    edgeMat.opacity = theme === 'dark' ? 0.5 : 0.25;
  }
  applyTheme(opts.theme);

  // --- Camera ---------------------------------------------------------------------------------
  let keyframes: CameraKeyframe[] = [];
  const rebuild = () => {
    keyframes = opts.shotIds.map((id) => keyframeFor(id, narrowQuery.matches));
  };
  rebuild();
  let cursor = 0;
  const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  const camPos = new Vector3();
  const camTarget = new Vector3();
  const goalPos = new Vector3();
  const goalTarget = new Vector3();
  const right = new Vector3();
  const up = new Vector3(0, 1, 0);

  function goal() {
    const c = opts.animated ? cursor : Math.round(cursor); // reduced motion: hard cuts between shots
    const g = cameraOnSpline(keyframes, c);
    goalPos.set(...g.position);
    goalTarget.set(...g.target);
  }

  function updateCamera(dt: number, snap: boolean) {
    goal();
    if (opts.animated) {
      parallax.x = lerp(parallax.x, parallax.tx, Math.min(1, dt * 2.5));
      parallax.y = lerp(parallax.y, parallax.ty, Math.min(1, dt * 2.5));
      right.subVectors(goalTarget, goalPos).cross(up).normalize();
      goalPos.addScaledVector(right, parallax.x * 0.35).addScaledVector(up, -parallax.y * 0.2);
    }
    const k = snap ? 1 : Math.min(1, dt * 3.2);
    camPos.lerp(goalPos, k);
    camTarget.lerp(goalTarget, k);
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
  }

  /** Brighten whatever the current shot is about. */
  function updateFocus(dt: number, snap: boolean) {
    const shot = opts.shotIds[Math.round(cursor)] ?? '';
    const k = snap ? 1 : Math.min(1, dt * 4);
    pillarGlows.forEach((m, i) => (m.emissiveIntensity = lerp(m.emissiveIntensity, shot === `exp-${i}` ? 4 : 1.1, k)));
    artifacts.forEach((a, i) => {
      a.traverse((o) => {
        if (o instanceof Mesh) {
          const m = o.material as MeshStandardMaterial;
          m.emissiveIntensity = lerp(m.emissiveIntensity, shot === `proj-${i}` || hovered === `proj-${i}` ? 4.2 : 1.6, k);
        }
      });
    });
    medalGlows.forEach((m) => (m.emissiveIntensity = lerp(m.emissiveIntensity, shot === 'certs' ? 3 : 1.2, k)));
    const ms = lerp(medallions.scale.x, shot === 'certs' ? 1 : 0.001, snap ? 1 : Math.min(1, dt * 2.5));
    medallions.scale.setScalar(ms);
    medallions.visible = ms > 0.01;
    const finale = shot === 'contact' ? 1.3 : 1;
    const u = aurora.material.uniforms.uIntensity!;
    u.value = lerp(u.value as number, auroraBase * finale, k * 0.5);
  }

  function resize() {
    const w = container.clientWidth || innerWidth;
    const h = container.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr());
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr());
    composer.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 55 : 40;
    camera.updateProjectionMatrix();
    if (snow) snow.material.uniforms.uPixelRatio!.value = dpr();
    if (mist) mist.material.uniforms.uPixelRatio!.value = dpr();
    rebuild();
    if (!opts.animated) renderStill();
  }

  const timer = new Timer();
  let elapsed = 0;
  let raf = 0;
  let paused = false;
  let hovered: string | null = null;

  function animate(t: number, dt: number) {
    aurora.material.uniforms.uTime!.value = t;
    if (snow) snow.material.uniforms.uTime!.value = t;
    if (mist) mist.material.uniforms.uTime!.value = t;
    grain.uniforms.uTime!.value = t;
    if (head) {
      head.rotation.z = Math.sin(t * 0.55) * 0.035 + Math.sin(t * 0.13) * 0.05;
      head.rotation.y = Math.sin(t * 0.21) * 0.08;
    }
    if (tail) tail.rotation.y = Math.sin(t * 1.1) * 0.12;
    if (body) body.scale.y = 1 + Math.sin((t * Math.PI * 2) / 4.2) * 0.012;
    spinners.forEach((s, i) => {
      s.rotation.y += dt * (i % 2 ? 0.4 : 0.8);
      s.position.y += Math.sin(t * 1.3 + i) * 0.0015;
    });
    artifacts.forEach((a, i) => {
      a.rotation.y = t * 0.35 + i;
      a.rotation.x = Math.sin(t * 0.4 + i) * 0.2;
    });
    medallions.rotation.y = t * 0.12;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    elapsed += dt;
    animate(elapsed, dt);
    updateCamera(dt, false);
    updateFocus(dt, false);
    composer.render(dt);
    frameCanvas.frames = (frameCanvas.frames ?? 0) + 1;
  }

  function renderStill() {
    animate(12, 0);
    updateCamera(0, true);
    updateFocus(0, true);
    composer.render(0);
  }

  function play() {
    if (raf || paused || !opts.animated) return;
    timer.update();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  const raycaster = new Raycaster();
  const ndc = new Vector2();

  const onVisibility = () => (document.hidden ? stop() : play());
  document.addEventListener('visibilitychange', onVisibility);
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  narrowQuery.addEventListener('change', resize);

  container.appendChild(canvas);
  resize();
  await renderer.compileAsync(scene, camera);
  await yieldToMain();
  updateCamera(0, true);
  if (opts.animated) play();
  else renderStill();
  progress(1);

  let lastShot = -1;
  return {
    canvas,
    setCursor(c) {
      cursor = c;
      if (!opts.animated && Math.round(c) !== lastShot) {
        lastShot = Math.round(c);
        renderStill();
      }
    },
    setParallax(x, y) {
      parallax.tx = x;
      parallax.ty = y;
    },
    setTheme(theme) {
      applyTheme(theme);
      if (!opts.animated) renderStill();
    },
    setPaused(p) {
      paused = p;
      if (p) stop();
      else play();
    },
    pick(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(blocks, false)[0];
      hovered = (hit?.object.userData.shot as string | undefined) ?? null;
      return hovered;
    },
    dispose() {
      stop();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      narrowQuery.removeEventListener('change', resize);
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points || o instanceof LineSegments) {
          o.geometry.dispose();
          (o.material as Material).dispose();
        }
      });
      composer.dispose();
      timer.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
