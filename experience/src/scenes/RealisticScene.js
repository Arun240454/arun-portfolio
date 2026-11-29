import {
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import snowVert from '../shaders/snow.vert.glsl?raw';
import snowFrag from '../shaders/snow.frag.glsl?raw';
import { loadWolf } from './wolf.js';

const BASE = import.meta.env.BASE_URL;

/** Tweakables for the photographic look. */
export const LOOK = {
  hdri: `${BASE}env/horn-koppe_snow_1k.hdr`, // lighting + reflections (CC0, Poly Haven)
  backdrop: `${BASE}env/horn-koppe_snow_4k.jpg`, // visible photo, projected onto a ground dome
  exposure: 0.62, // slightly under-exposed → colder, more cinematic than the raw photo
  skyboxHeight: 1.6, // height of the photo's camera above the ground, in metres
  skyboxRadius: 60, // radius of the projected ground disc
  shadowOpacity: 0.42,
  cameraFov: 32,
  heroPosition: new Vector3(2.4, 0.95, 3.3),
  heroTarget: new Vector3(-0.15, 0.5, 0),
  parallax: 0.22, // metres of camera drift at the screen edge
  snowCount: 2500,
};

/**
 * Finds the sun in an equirectangular HDR (brightest texel) and returns its world direction,
 * using the same mapping three.js uses to sample equirect maps:
 *   u = atan(dir.z, dir.x) / 2π + 0.5,   v = asin(dir.y) / π + 0.5
 */
export function sunDirectionFromHdr(texture) {
  const { data, width, height } = texture.image;
  let best = -1;
  let bi = 0;
  for (let i = 0; i < width * height; i++) {
    const l = data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722;
    if (l > best) {
      best = l;
      bi = i;
    }
  }
  const x = bi % width;
  const row = Math.floor(bi / width);
  const u = (x + 0.5) / width;
  // HDR rows are stored top-first and the texture is flipped on upload (flipY), so row 0 is v = 1.
  const v = texture.flipY ? 1 - (row + 0.5) / height : (row + 0.5) / height;
  const lon = (u - 0.5) * Math.PI * 2;
  const lat = (v - 0.5) * Math.PI;
  return new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
}

export async function createRealisticScene({ gl, pointer, onProgress = () => {} }) {
  const { renderer } = gl;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMappingExposure = LOOK.exposure;

  const scene = new Scene();
  const camera = new PerspectiveCamera(LOOK.cameraFov, 1, 0.05, 500);
  camera.position.copy(LOOK.heroPosition);
  camera.lookAt(LOOK.heroTarget);

  // --- Image-based lighting from the HDRI -------------------------------------------------------
  const hdr = await new HDRLoader().setDataType(FloatType).loadAsync(LOOK.hdri);
  onProgress(0.25);
  hdr.mapping = EquirectangularReflectionMapping;
  const sunDir = sunDirectionFromHdr(hdr);
  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(hdr);
  scene.environment = envRT.texture;
  pmrem.dispose();
  hdr.dispose();

  // --- Photographic backdrop: the photo projected onto a dome with a real ground ---------------
  const backdrop = await new TextureLoader().loadAsync(LOOK.backdrop);
  onProgress(0.5);
  backdrop.mapping = EquirectangularReflectionMapping;
  backdrop.colorSpace = SRGBColorSpace;
  const skybox = new GroundedSkybox(backdrop, LOOK.skyboxHeight, LOOK.skyboxRadius);
  skybox.position.y = LOOK.skyboxHeight - 0.01;
  scene.add(skybox);

  // --- Sun matched to the HDRI, casting soft contact shadows on a shadow catcher --------------
  const sun = new DirectionalLight(0xfff4e6, 2.2);
  sun.position.copy(sunDir).multiplyScalar(12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -2.5;
  sc.right = sc.top = 2.5;
  sc.near = 1;
  sc.far = 30;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const catcher = new Mesh(new PlaneGeometry(12, 12), new ShadowMaterial({ opacity: LOOK.shadowOpacity }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.001;
  catcher.receiveShadow = true;
  scene.add(catcher);

  // --- Wolf (your model, or the stand-in) -----------------------------------------------------
  const wolf = await loadWolf();
  onProgress(0.85);
  wolf.object.rotation.y = -0.45;
  scene.add(wolf.object);

  // --- Falling snow --------------------------------------------------------------------------
  const box = new Vector3(14, 7, 14);
  const n = LOOK.snowCount;
  const pos = new Float32Array(n * 3);
  const seeds = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i * 3);
    seeds[i] = Math.random();
  }
  const snowGeo = new BufferGeometry();
  snowGeo.setAttribute('position', new BufferAttribute(pos, 3));
  snowGeo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  const snowMat = new ShaderMaterial({
    vertexShader: snowVert,
    fragmentShader: snowFrag,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: gl.size.dpr },
      uBox: { value: box },
      uCentre: { value: new Vector3(0, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
  });
  const snow = new Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  // --- Camera parallax driven by the lerped pointer -------------------------------------------
  const camGoal = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const focusPoint = new Vector3(0, 0.45, 0);

  function resize({ width, height, dpr }) {
    camera.aspect = width / height;
    // Portrait screens: widen the lens so the wolf still fits.
    camera.fov = width / height < 0.8 ? 48 : LOOK.cameraFov;
    camera.updateProjectionMatrix();
    snowMat.uniforms.uPixelRatio.value = dpr;
  }

  function update(dt, elapsed) {
    pointer.projectToPlane(camera); // stage (b) replaces this with a BVH raycast against the wolf
    wolf.mixer?.update(dt);
    snowMat.uniforms.uTime.value = elapsed;

    // The pointer is already smoothed (0.08 lerp), so the camera inherits that weighty feel.
    right.subVectors(LOOK.heroTarget, LOOK.heroPosition).cross(camera.up).normalize();
    up.copy(camera.up);
    camGoal
      .copy(LOOK.heroPosition)
      .addScaledVector(right, pointer.ndc.x * LOOK.parallax)
      .addScaledVector(up, pointer.ndc.y * LOOK.parallax * 0.4);
    camera.position.copy(camGoal);
    camera.lookAt(LOOK.heroTarget);
  }

  /** Distance from the camera to the wolf, for the depth-of-field focus plane. */
  const focusDistance = () => camera.position.distanceTo(focusPoint);

  function dispose() {
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    });
    envRT.dispose();
    backdrop.dispose();
  }

  onProgress(1);
  return { scene, camera, resize, update, dispose, focusDistance, wolf, sunDir };
}
