import type { CameraKeyframe, Vec3 } from '../lib/scrollMath';

/**
 * World layout (metres). The crystal wolf stands on an ice plinth at the origin facing +X/+Z.
 *  - Experience: ice pillars receding along -Z on the left
 *  - Projects:   ice blocks in a row on the right
 *  - Certifications: medallions orbiting above the wolf
 */
export const PILLAR_POSITIONS: Vec3[] = [0, 1, 2, 3, 4].map((i) => [-7 - i * 0.6, 0, -5 - i * 6] as Vec3);
export const BLOCK_POSITIONS: Vec3[] = [0, 1, 2, 3].map((i) => [9 + i * 6.5, 1.4, -10 - i * 2] as Vec3);
export const MEDALLION_CENTER: Vec3 = [0, 5.2, 0];

const shot = (id: string, position: Vec3, target: Vec3): CameraKeyframe => ({ id, position, target });

export function shotFor(id: string): CameraKeyframe {
  const exp = /^exp-(\d+)$/.exec(id);
  if (exp) {
    const [x, , z] = PILLAR_POSITIONS[Number(exp[1])] ?? PILLAR_POSITIONS[0]!;
    return shot(id, [x + 4.2, 2.4, z + 6.2], [x, 2.2, z]);
  }
  const proj = /^proj-(\d+)$/.exec(id);
  if (proj) {
    const [x, y, z] = BLOCK_POSITIONS[Number(proj[1])] ?? BLOCK_POSITIONS[0]!;
    return shot(id, [x - 2.6, y + 0.9, z + 5.4], [x + 0.6, y, z]);
  }
  switch (id) {
    case 'about':
      return shot(id, [3.2, 1.6, -3.4], [-1.2, 1.0, -0.4]);
    case 'about-2':
      return shot(id, [2.4, 3.2, 4.8], [-1.4, 1.1, -0.8]);
    case 'skills':
      return shot(id, [0, 2.4, 6], [0, 16, -60]);
    case 'certs':
      return shot(id, [-1.5, 7.2, 8.5], [1.6, 4.8, 0]);
    case 'contact':
      return shot(id, [1.2, 3.0, 10.5], [0.2, 3.9, 0]);
    case 'hero':
    default:
      return shot('hero', [2.7, 1.45, 3.1], [-0.6, 1.2, 0]);
  }
}

/** Narrow screens: pull back and centre the subject so it isn't hidden behind the HUD text. */
export function keyframeFor(id: string, narrow: boolean): CameraKeyframe {
  const k = shotFor(id);
  if (!narrow) return k;
  const [x, y, z] = k.position;
  const [tx, ty, tz] = k.target;
  if (id === 'hero') return { id, position: [3.6, 2.2, 5.6], target: [0.2, 0.35, 0] };
  const pull = 1.35;
  return {
    id: k.id,
    position: [tx + (x - tx) * pull, y + 0.6, tz + (z - tz) * pull],
    target: [id.startsWith('proj') || id === 'hero' ? tx - 0.4 : tx, ty + 0.5, tz],
  };
}
