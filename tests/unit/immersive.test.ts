import { describe, expect, it } from 'vitest';
import { scrambleFrame } from '../../src/lib/scramble';
import { cameraOnSpline, catmullRom, type CameraKeyframe } from '../../src/lib/scrollMath';
import { pickQuality } from '../../src/scene/capabilities';
import { keyframeFor, shotFor } from '../../src/scene/keyframes';
import { seeded } from '../../src/lib/constellation';

describe('catmullRom', () => {
  const pts = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
  ] as const;
  it('passes through every control point', () => {
    expect(catmullRom(pts, 0)).toEqual([0, 0, 0]);
    expect(catmullRom(pts, 1 / 3).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([10, 0, 0]);
    expect(catmullRom(pts, 2 / 3).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([10, 10, 0]);
    expect(catmullRom(pts, 1)).toEqual([0, 10, 0]);
  });
  it('clamps t and handles degenerate input', () => {
    expect(catmullRom(pts, -1)).toEqual([0, 0, 0]);
    expect(catmullRom(pts, 5)).toEqual([0, 10, 0]);
    expect(catmullRom([], 0.5)).toEqual([0, 0, 0]);
    expect(catmullRom([[1, 2, 3]], 0.5)).toEqual([1, 2, 3]);
  });
  it('is continuous (no jumps between segments)', () => {
    let prev = catmullRom(pts, 0);
    for (let t = 0.01; t <= 1; t += 0.01) {
      const p = catmullRom(pts, t);
      expect(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])).toBeLessThan(1.2);
      prev = p;
    }
  });
});

describe('cameraOnSpline', () => {
  const K: CameraKeyframe[] = [
    { id: 'a', position: [0, 0, 10], target: [0, 0, 0] },
    { id: 'b', position: [10, 0, 10], target: [5, 0, 0] },
    { id: 'c', position: [10, 10, 0], target: [5, 5, 0] },
  ];
  it('rests exactly on each shot at integer cursors', () => {
    expect(cameraOnSpline(K, 0)).toEqual({ position: [0, 0, 10], target: [0, 0, 0] });
    const mid = cameraOnSpline(K, 1);
    expect(mid.position.map(Math.round)).toEqual([10, 0, 10]);
    expect(cameraOnSpline(K, 2).position.map(Math.round)).toEqual([10, 10, 0]);
  });
  it('lingers near a shot (little movement in the first part of a segment)', () => {
    const start = cameraOnSpline(K, 0).position[0];
    expect(cameraOnSpline(K, 0.15).position[0] - start).toBeLessThan(0.01);
    expect(cameraOnSpline(K, 0.5).position[0]).toBeGreaterThan(3);
  });
  it('handles empty and single keyframe lists', () => {
    expect(cameraOnSpline([], 1).position).toEqual([0, 0, 5]);
    expect(cameraOnSpline([K[0]!], 3).position).toEqual([0, 0, 10]);
  });
});

describe('scrambleFrame', () => {
  const text = 'Arun Singh Chauhan';
  it('returns the final text at progress 1 and keeps the length/spaces throughout', () => {
    expect(scrambleFrame(text, 1)).toBe(text);
    const rand = seeded(1);
    for (const p of [0, 0.3, 0.6, 0.9]) {
      const f = scrambleFrame(text, p, rand);
      expect(f).toHaveLength(text.length);
      expect([...f].map((c, i) => (text[i] === ' ' ? c === ' ' : true)).every(Boolean)).toBe(true);
    }
  });
  it('resolves left to right', () => {
    const f = scrambleFrame(text, 0.5, () => 0);
    expect(f.startsWith('Arun')).toBe(true);
    expect(f.endsWith('Chauhan')).toBe(false);
  });
});

describe('pickQuality', () => {
  const base = { softwareRenderer: false, lowPower: false, coarsePointer: false, viewportWidth: 1440 };
  it('gives desktops the high tier', () => expect(pickQuality(base)).toBe('high'));
  it('gives phones/tablets the medium tier', () => {
    expect(pickQuality({ ...base, coarsePointer: true })).toBe('medium');
    expect(pickQuality({ ...base, viewportWidth: 390 })).toBe('medium');
  });
  it('keeps software renderers immersive but on the low tier', () => {
    expect(pickQuality({ ...base, softwareRenderer: true })).toBe('low');
    expect(pickQuality({ ...base, lowPower: true })).toBe('low');
  });
  it('honours ?quality= overrides', () => {
    expect(pickQuality({ ...base, softwareRenderer: true, forced: 'high' })).toBe('high');
    expect(pickQuality({ ...base, forced: 'bogus' })).toBe('high');
  });
});

describe('camera shots', () => {
  it('has a distinct shot for every chapter step', () => {
    const ids = ['hero', 'about', 'about-2', 'exp-0', 'exp-4', 'skills', 'proj-0', 'proj-3', 'certs', 'contact'];
    const keys = new Set(ids.map((id) => JSON.stringify(shotFor(id).position)));
    expect(keys.size).toBe(ids.length);
  });
  it('pulls back on narrow screens', () => {
    const wide = keyframeFor('proj-1', false);
    const narrow = keyframeFor('proj-1', true);
    const dist = (k: CameraKeyframe) => Math.hypot(...k.position.map((v, i) => v - k.target[i]!));
    expect(dist(narrow)).toBeGreaterThan(dist(wide));
  });
  it('falls back to the hero shot for unknown ids', () => expect(shotFor('nope').id).toBe('hero'));
});
