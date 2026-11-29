import { createPointer } from './core/input.js';
import { createLoop } from './core/loop.js';
import { createPost } from './core/post.js';
import { createQualityScaler } from './core/quality.js';
import { createRenderer } from './core/renderer.js';
import { createDebugScene } from './scenes/DebugScene.js';
import { createPhotoHeroScene } from './scenes/PhotoHeroScene.js';
import { createRealisticScene } from './scenes/RealisticScene.js';
import { createDebugPanel } from './ui/debugPanel.js';
import { initPage } from './ui/page.js';

/**
 * Entry point. The page (real HTML) becomes interactive immediately; the WebGL scene loads alongside.
 * One renderer, one rAF loop:  input → scene update → post (render) → UI
 *   default        the 2.5D photo hero behind the portfolio content
 *   ?scene=3d      realistic 3D model scene
 *   ?scene=debug   stage (a) pointer test field
 */
const params = new URLSearchParams(location.search);
let world = null;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ASCII preloader driven by real loading progress (image, depth, shader compile).
const preBar = document.getElementById('preloader-bar');
const preloader = document.getElementById('preloader');
const setLoad = (f) => {
  if (!preBar) return;
  const n = 24;
  const filled = Math.round(Math.min(1, Math.max(0, f)) * n);
  preBar.textContent = `[${'█'.repeat(filled)}${'░'.repeat(n - filled)}] ${String(Math.round(f * 100)).padStart(3, ' ')}%`;
};
const hidePreloader = () => preloader?.classList.add('is-done');

// 1) Page first — content, navigation and forms never wait for WebGL.
initPage({ onJourney: (p) => world?.setJourney?.(p) });

// 2) Scene.
const canvas = document.getElementById('webgl');
const gl = createRenderer(canvas);
const loop = createLoop();
const pointer = createPointer(window);
const panel = createDebugPanel({ loop, pointer, size: gl.size });
let post = null;

if (params.get('scene') === 'debug') {
  world = createDebugScene({ pointer, size: gl.size });
  gl.onResize((s) => world.resize(s));
} else if (params.get('scene') === '3d') {
  world = await createRealisticScene({ gl, pointer });
  post = createPost(gl.renderer, world.scene, world.camera, gl.size);
  gl.onResize((s) => {
    world.resize(s);
    post.resize(s);
  });
  if (world.wolf.standin) showStandinNotice();
} else {
  // The source photo is 1536 px wide: rendering above ~1.25× DPR adds no detail, only cost (the quality
  // scaler below enforces that ceiling). Text is HTML, so it stays crisp at full screen resolution.
  world = await createPhotoHeroScene({ gl, pointer, reducedMotion, onProgress: (f) => setLoad(f * 0.85) });
  // No post-processing chain: the photo already has its own glow and lens blur, and grain + vignette are
  // computed inside the photo shader. Rendering straight to the canvas saves several full-screen passes.
  gl.onResize((s) => world.resize(s));
}

// Auto quality: adapts the canvas resolution to the device's real frame rate (see core/quality.js),
// rarely and only after sustained slow frames, so it never causes hitches itself.
const maxDpr = { debug: 2, '3d': 1.5 }[params.get('scene')] ?? 1.25;
const quality = createQualityScaler(gl, loop, { maxDpr });
function autoResolution(dt) {
  quality.update(dt);
}

loop.add((dt) => pointer.update(dt));
loop.add((dt, t) => world.update(dt, t));
loop.add(autoResolution);
loop.add((dt, t) => {
  if (post) {
    post.bokeh.uniforms.focus.value = world.focusDistance();
    post.render(dt, t);
  } else gl.renderer.render(world.scene, world.camera);
});
loop.add((dt) => panel.update(dt));

// Compile every shader before the first visible frame (no hitch when the loop starts).
await gl.renderer.compileAsync(world.scene, world.camera);
setLoad(1);
loop.start();
document.documentElement.classList.add('is-ready');
// Reveal after the first rendered frame so there is never a blank flash.
requestAnimationFrame(() => requestAnimationFrame(hidePreloader));

// Exposed for automated verification and console poking (read-only use, please).
window.__experience = { gl, loop, pointer, world, post, quality };

function showStandinNotice() {
  const el = document.createElement('p');
  el.className = 'standin-notice';
  el.textContent = 'Stand-in wolf — add your model as experience/src/assets/models/wolf.glb';
  document.body.appendChild(el);
}

// Teardown — everything disposes its GPU resources and listeners.
function dispose() {
  loop.dispose();
  world.dispose();
  post?.dispose();
  panel.dispose();
  pointer.dispose();
  gl.dispose();
}
window.addEventListener('pagehide', dispose, { once: true });
if (import.meta.hot) import.meta.hot.dispose(dispose);
