import { AnimationMixer, Box3, Color, Mesh, MeshStandardMaterial, Vector3 } from 'three';

/**
 * Wolf model slot.
 *
 * Drop your realistic wolf into  src/assets/models/  as  wolf.glb  (preferred), wolf.gltf or wolf.fbx.
 * It is discovered at build time (no 404 probing), auto-scaled to WOLF_HEIGHT, centred on the
 * origin, set to cast/receive shadows, and its first animation clip (or one named like "idle")
 * plays in a loop. Until a model is supplied, a clearly labelled low-poly stand-in is shown.
 */
export const WOLF_HEIGHT = 0.85; // metres at the shoulder-ish bounding height; real grey wolves are ~0.8 m

const supplied = import.meta.glob('../assets/models/wolf.{glb,gltf,fbx}', { eager: true, query: '?url', import: 'default' });
const standin = import.meta.glob('../assets/models/standin/standin-wolf.glb', { eager: true, query: '?url', import: 'default' });

export const wolfSource = (() => {
  const entry = Object.entries(supplied)[0];
  if (entry) return { url: entry[1], ext: entry[0].split('.').pop(), standin: false };
  return { url: Object.values(standin)[0], ext: 'glb', standin: true };
})();

async function loadGltf(url) {
  const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/loaders/DRACOLoader.js'),
  ]);
  // Self-hosted decoder (public/draco): a stable path in both dev (pre-bundled deps) and production.
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    const gltf = await loader.loadAsync(url);
    return { object: gltf.scene, clips: gltf.animations };
  } finally {
    draco.dispose();
  }
}

async function loadFbx(url) {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
  const object = await new FBXLoader().loadAsync(url);
  return { object, clips: object.animations ?? [] };
}

export async function loadWolf() {
  const { object, clips } = wolfSource.ext === 'fbx' ? await loadFbx(wolfSource.url) : await loadGltf(wolfSource.url);

  object.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (wolfSource.standin) {
        // Neutral fur-grey clay so the stand-in reads as a placeholder, not final art.
        o.material = new MeshStandardMaterial({ color: new Color(0xb9c2cc), roughness: 0.95, metalness: 0 });
      } else {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if ('envMapIntensity' in m) m.envMapIntensity = 1;
        });
      }
    }
  });

  // Normalise scale and put the feet on y = 0, centred on the origin.
  const box = new Box3().setFromObject(object);
  const size = box.getSize(new Vector3());
  const scale = WOLF_HEIGHT / Math.max(size.y, 1e-6);
  object.scale.multiplyScalar(scale);
  box.setFromObject(object);
  const centre = box.getCenter(new Vector3());
  object.position.x -= centre.x;
  object.position.z -= centre.z;
  object.position.y -= box.min.y;

  let mixer = null;
  if (clips.length) {
    mixer = new AnimationMixer(object);
    const clip = clips.find((c) => /idle|breath|stand/i.test(c.name)) ?? clips[0];
    mixer.clipAction(clip).play();
  }

  return { object, mixer, standin: wolfSource.standin, clips: clips.map((c) => c.name) };
}
