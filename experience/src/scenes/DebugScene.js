import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  RingGeometry,
  Scene,
  ShaderMaterial,
} from 'three';
import fieldVert from '../shaders/field.vert.glsl?raw';
import fieldFrag from '../shaders/field.frag.glsl?raw';
import { damp } from '../utils/math.js';

/**
 * Stage (a) scene: proves the loop + pointer pipeline end to end.
 *  - A ring marker follows pointer.world (lerped) — you should feel the weighty lag
 *  - A point field brightens around the pointer and smears along pointer.velocity
 * Replaced by the hero/particle scenes in later stages.
 */
export function createDebugScene({ pointer, size }) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 6);

  // --- Point field on the z = 0 plane ------------------------------------------------------
  const cols = 120;
  const rows = 70;
  const positions = new Float32Array(cols * rows * 3);
  const seeds = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      positions[i * 3] = (x / (cols - 1) - 0.5) * 12;
      positions[i * 3 + 1] = (y / (rows - 1) - 0.5) * 7;
      positions[i * 3 + 2] = 0;
      seeds[i] = Math.random();
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));

  const uniforms = {
    uMouse: { value: pointer.world },
    uMouseVel: { value: pointer.velocity },
    uActive: { value: 0 },
    uTime: { value: 0 },
    uPixelRatio: { value: size.dpr },
    uRadius: { value: 1.1 },
    uColorBase: { value: new Color(0x6f8fb8) },
    uColorHot: { value: new Color(0x5effc1) },
  };
  const material = new ShaderMaterial({
    vertexShader: fieldVert,
    fragmentShader: fieldFrag,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const field = new Points(geo, material);
  scene.add(field);

  // --- Cursor ring ----------------------------------------------------------------------------
  const ringMat = new MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0 });
  const ring = new Mesh(new RingGeometry(0.12, 0.14, 48), ringMat);
  scene.add(ring);

  function resize({ width, height, dpr }) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    uniforms.uPixelRatio.value = dpr;
  }

  function update(dt, elapsed) {
    pointer.projectToPlane(camera); // stage (b) swaps this for a BVH raycast against the hero mesh
    uniforms.uTime.value = elapsed;
    uniforms.uActive.value = damp(uniforms.uActive.value, pointer.active ? 1 : 0, 0.08, dt);
    ring.position.copy(pointer.world);
    ringMat.opacity = uniforms.uActive.value * 0.9;
    const speed = pointer.velocity.length();
    ring.scale.setScalar(1 + Math.min(speed * 40, 1.5));
  }

  function dispose() {
    geo.dispose();
    material.dispose();
    ring.geometry.dispose();
    ringMat.dispose();
  }

  return { scene, camera, resize, update, dispose };
}
