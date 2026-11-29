import type { SkillGroup } from './types';

/** Layout for the skills constellation, expressed in percentages of the sky box (0..100). */
export interface StarLayout {
  groupId: string;
  name: string;
  level: number;
  x: number;
  y: number;
}

export interface GroupLayout {
  id: string;
  label: string;
  cx: number;
  cy: number;
  stars: StarLayout[];
  /** Line segments [x1, y1, x2, y2] joining stars into a constellation. */
  lines: [number, number, number, number][];
}

/** Deterministic PRNG (mulberry32) so build output is stable. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CENTERS: [number, number][] = [
  [18, 30],
  [50, 22],
  [82, 30],
  [32, 74],
  [68, 74],
];

const round = (n: number) => Math.round(n * 10) / 10;

export function layoutConstellation(groups: readonly SkillGroup[]): GroupLayout[] {
  return groups.map((g, gi) => {
    const [cx, cy] = CENTERS[gi % CENTERS.length]!;
    const rand = seeded(gi * 97 + 13);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const stars: StarLayout[] = g.skills.map((s, i) => {
      const r = 7 + 3.2 * Math.sqrt(i + 0.6) + rand() * 1.5;
      const a = i * golden + gi;
      return {
        groupId: g.id,
        name: s.name,
        level: s.level,
        // Horizontal radius wider than vertical because the sky box is ~16:9.
        x: round(Math.min(95, Math.max(5, cx + Math.cos(a) * r * 0.9))),
        y: round(Math.min(92, Math.max(10, cy + Math.sin(a) * r * 1.25))),
      };
    });
    // Join stars in angular order around the centre — reads like a constellation, never crosses itself.
    const ordered = [...stars].sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
    const lines: GroupLayout['lines'] = [];
    for (let i = 0; i < ordered.length - 1; i++) {
      const p = ordered[i]!;
      const q = ordered[i + 1]!;
      lines.push([p.x, p.y, q.x, q.y]);
    }
    return { id: g.id, label: g.label, cx, cy, stars, lines };
  });
}
