import { DataTexture, LinearFilter, RedFormat, RepeatWrapping, UnsignedByteType } from 'three';

/**
 * Small tileable value-noise texture (generated once, ~16 KB). Sampling a texture is far cheaper than
 * evaluating sin-based hash noise per pixel — important on integrated laptop GPUs.
 * Tileable because the lattice wraps (cell indices are taken modulo the grid size).
 */
export function createNoiseTexture(size = 128, cells = 16) {
  const lattice = new Float32Array(cells * cells);
  let s = 1234567;
  for (let i = 0; i < lattice.length; i++) {
    s = (s * 16807) % 2147483647;
    lattice[i] = s / 2147483647;
  }
  const at = (x, y) => lattice[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  const fade = (t) => t * t * (3 - 2 * t);
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const u = fade(fx - ix);
      const v = fade(fy - iy);
      const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
      data[y * size + x] = Math.round((a + (b - a) * v) * 255);
    }
  }
  const tex = new DataTexture(data, size, size, RedFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
