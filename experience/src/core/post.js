import { Vector2 } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import filmFrag from '../shaders/film.frag.glsl?raw';

/**
 * Film-style post stack: render → depth of field → subtle bloom → tone map/sRGB → grain + vignette.
 * This is most of what makes a real-time render read as "photographic".
 */
export function createPost(renderer, scene, camera, size, { dof = true, bloomStrength = 0.18 } = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bokeh = new BokehPass(scene, camera, {
    focus: 4.4, // distance (world units) to the sharp plane — kept on the wolf by the scene
    aperture: 0.0016, // larger = shallower depth of field
    maxblur: 0.008,
  });
  if (dof) composer.addPass(bokeh);

  const bloom = new UnrealBloomPass(new Vector2(size.width / 2, size.height / 2), bloomStrength, 0.4, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const film = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 }, // seconds — animates the grain so it reads as film, not a dirty lens
      uGrain: { value: 0.035 }, // grain amplitude in display-referred units (0..1)
      uVignette: { value: 0.35 }, // 0 = none, 1 = strong darkening toward the corners
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: filmFrag,
  });
  composer.addPass(film);

  return {
    composer,
    bokeh,
    bloom,
    film,
    resize({ width, height, dpr }) {
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
      bloom.resolution.set(width / 2, height / 2);
    },
    render(dt, elapsed) {
      film.uniforms.uTime.value = elapsed;
      composer.render(dt);
    },
    dispose() {
      composer.dispose();
    },
  };
}
