import { CanvasTexture, LinearFilter } from 'three';

/**
 * Hand-authored depth approximation for the wolf hero image (1536×1024), used only until a real
 * depth map (src/assets/hero/wolf-depth.png) is supplied. White = near, black = far.
 * Built from soft radial-gradient ellipses (works in every browser — no canvas filters needed).
 *
 * Coordinates are in source-image pixels; shapes trace the wolf, the rock and the mountain range.
 */
const SHAPES = [
  // [cx, cy, rx, ry, depth, softness 0..1]
  // Mountains (slightly nearer than the sky)
  [1290, 520, 420, 520, 0.22, 0.9],
  [180, 620, 380, 260, 0.16, 0.9],
  // Rock (nearest, rising toward the bottom edge)
  [700, 980, 760, 230, 0.95, 0.65],
  [660, 900, 420, 120, 0.85, 0.7],
  // Wolf body, chest/head and tail
  [600, 560, 470, 230, 0.72, 0.55],
  [960, 420, 210, 330, 0.8, 0.55],
  [985, 250, 150, 175, 0.84, 0.5],
  [270, 690, 200, 200, 0.66, 0.6],
  // Front legs
  [905, 790, 85, 150, 0.82, 0.55],
  [760, 760, 80, 150, 0.76, 0.55],
];

export function createFallbackDepth(width = 1536, height = 1024, scale = 0.5) {
  const c = document.createElement('canvas');
  c.width = Math.round(width * scale);
  c.height = Math.round(height * scale);
  const ctx = c.getContext('2d');
  // Sky: far, very slightly nearer toward the bottom of the frame.
  const sky = ctx.createLinearGradient(0, 0, 0, c.height);
  sky.addColorStop(0, '#050505');
  sky.addColorStop(1, '#1e1e1e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.globalCompositeOperation = 'lighten'; // keep the nearest value where shapes overlap
  for (const [cx, cy, rx, ry, depth, soft] of SHAPES) {
    const v = Math.round(depth * 255);
    ctx.save();
    ctx.translate(cx * scale, cy * scale);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * scale);
    g.addColorStop(0, `rgb(${v},${v},${v})`);
    g.addColorStop(1 - soft * 0.6, `rgb(${v},${v},${v})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new CanvasTexture(c);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}
