import '@fontsource-variable/jetbrains-mono/wght.css';
import { parallaxOffset } from './lib/scrollMath';
import { detectCapabilities } from './scene/capabilities';
import type { WorldHandle } from './scene/IceWorld';
import { initContact } from './ui/contact';
import { initCursor } from './ui/cursor';
import { initHud } from './ui/hud';
import { createLoader } from './ui/loader';
import type { MotionHandle } from './ui/motion';
import { initNav } from './ui/nav';
import { initProjects } from './ui/projects';
import { initSkills } from './ui/skills';
import { initSound } from './ui/sound';
import { currentTheme, initTheme } from './ui/theme';

const html = document.documentElement;
const base = import.meta.env.BASE_URL;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let world: WorldHandle | null = null;
let motion: MotionHandle | null = null;

const sound = initSound();
initTheme((t) => world?.setTheme(t));
const nav = initNav();
initSkills();
initProjects((open) => {
  world?.setPaused(open);
  if (open) motion?.stop();
  else motion?.start();
  sound.play('click');
});
initContact();

const hud = initHud(() => sound.play('chapter'));
const syncScroll = () => {
  hud.update();
  nav.update();
  world?.setCursor(hud.cursor());
};
addEventListener('scroll', syncScroll, { passive: true });

const caps = detectCapabilities();
html.dataset.scene = caps.mode;
html.dataset.sceneReason = caps.reason;
html.dataset.quality = caps.quality;
const loader = createLoader(9000);
if (caps.mode === 'fallback') loader.done();

// Custom cursor + 3D picking of the project ice blocks.
const projectButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-open-project]'));
let picked: string | null = null;
const cursor = initCursor((x, y) => {
  if (!world) return;
  picked = world.pick(x, y);
  cursor?.setLabel(picked ? 'View' : null);
});
document.addEventListener('click', (e) => {
  if (!picked || (e.target as Element).closest('a, button, input, textarea, label, select, dialog, .step__content')) return;
  const idx = Number(picked.split('-')[1]);
  projectButtons[idx]?.click();
});
document.addEventListener('pointerover', (e) => {
  if ((e.target as Element).closest?.('a, button')) sound.play('hover');
});

async function startWorld(): Promise<void> {
  if (caps.mode === 'fallback') return;
  const container = document.getElementById('scene-root');
  if (!container) return loader.done();
  loader.set(0.04);
  try {
    const { createIceWorld } = await import('./scene/IceWorld');
    loader.set(0.1);
    world = await createIceWorld(container, {
      animated: caps.mode === 'full',
      quality: caps.quality,
      base,
      shotIds: hud.shots(),
      theme: currentTheme(),
      medallions: document.querySelectorAll('.cert').length || 6,
      onProgress: (f) => loader.set(0.1 + f * 0.9),
    });
    world.setCursor(hud.cursor());
    html.classList.add('scene-ready');
    if (caps.mode === 'full') {
      addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType !== 'mouse') return;
          const p = parallaxOffset(e.clientX, e.clientY, innerWidth, innerHeight);
          world?.setParallax(p.x, p.y);
        },
        { passive: true },
      );
    }
  } catch (err) {
    console.warn('[scene] falling back to static hero', err);
    html.dataset.scene = 'fallback';
    html.dataset.sceneReason = 'scene error';
  } finally {
    loader.done();
  }
}

async function startMotion(): Promise<void> {
  if (reducedMotion) return;
  const { initMotion } = await import('./ui/motion');
  motion = initMotion(syncScroll);
}

void startMotion();
void startWorld();

// Back-to-top works natively when the motion module isn't loaded (reduced motion).
document.getElementById('to-top')?.addEventListener('click', (e) => {
  if (motion) return;
  e.preventDefault();
  scrollTo({ top: 0, behavior: 'auto' });
  document.getElementById('main')?.focus({ preventScroll: true });
});
