import { describe, expect, it } from 'vitest';
import {
  activeSectionIndex,
  cameraAt,
  cappedPixelRatio,
  clamp,
  lerp,
  parallaxOffset,
  scrollProgress,
  sectionCursor,
  smoothstep,
  type CameraKeyframe,
} from '../../src/lib/scrollMath';

const K: CameraKeyframe[] = [
  { id: 'a', position: [0, 0, 10], target: [0, 0, 0] },
  { id: 'b', position: [10, 0, 10], target: [0, 10, 0] },
  { id: 'c', position: [10, 10, 0], target: [5, 5, 5] },
];

describe('primitives', () => {
  it('clamp / lerp / smoothstep', () => {
    expect(clamp(-1)).toBe(0);
    expect(clamp(2)).toBe(1);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(0.25)).toBeLessThan(0.25); // eases in
  });
});

describe('scrollProgress', () => {
  it('maps scroll position to 0..1', () => {
    expect(scrollProgress(0, 3000, 1000)).toBe(0);
    expect(scrollProgress(1000, 3000, 1000)).toBe(0.5);
    expect(scrollProgress(5000, 3000, 1000)).toBe(1);
  });
  it('is safe when the document is shorter than the viewport', () => {
    expect(scrollProgress(0, 500, 1000)).toBe(0);
  });
});

describe('sectionCursor', () => {
  const tops = [0, 1000, 2500, 4000];
  it('is 0 before the first section and n-1 after the last', () => {
    expect(sectionCursor(tops, -50)).toBe(0);
    expect(sectionCursor(tops, 9999)).toBe(3);
  });
  it('interpolates within a section', () => {
    expect(sectionCursor(tops, 500)).toBe(0.5);
    expect(sectionCursor(tops, 1750)).toBe(1.5);
    expect(sectionCursor(tops, 2500)).toBe(2);
  });
  it('handles empty input and zero-height sections', () => {
    expect(sectionCursor([], 100)).toBe(0);
    expect(sectionCursor([0, 0, 100], 50)).toBeCloseTo(1.5);
  });
  it('is monotonic', () => {
    let prev = -1;
    for (let y = 0; y <= 4500; y += 37) {
      const c = sectionCursor(tops, y);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });
});

describe('cameraAt', () => {
  it('returns exact keyframes at integer cursors', () => {
    expect(cameraAt(K, 0)).toEqual({ position: [0, 0, 10], target: [0, 0, 0] });
    expect(cameraAt(K, 1)).toEqual({ position: [10, 0, 10], target: [0, 10, 0] });
    expect(cameraAt(K, 2)).toEqual({ position: [10, 10, 0], target: [5, 5, 5] });
  });
  it('eases between keyframes', () => {
    const mid = cameraAt(K, 0.5);
    expect(mid.position[0]).toBeCloseTo(5);
    expect(cameraAt(K, 0.25).position[0]).toBeLessThan(2.5);
  });
  it('clamps out-of-range cursors', () => {
    expect(cameraAt(K, -3)).toEqual(cameraAt(K, 0));
    expect(cameraAt(K, 99)).toEqual(cameraAt(K, 2));
  });
  it('handles one or zero keyframes', () => {
    expect(cameraAt([K[0]!], 0.7).position).toEqual([0, 0, 10]);
    expect(cameraAt([], 1).position).toEqual([0, 0, 5]);
  });
});

describe('activeSectionIndex', () => {
  const tops = [800, 1800, 3000];
  it('is -1 above the first section (hero)', () => {
    expect(activeSectionIndex(tops, 0, 1000)).toBe(-1);
  });
  it('activates a section once it crosses 35% of the viewport', () => {
    expect(activeSectionIndex(tops, 450, 1000)).toBe(0);
    expect(activeSectionIndex(tops, 1500, 1000)).toBe(1);
    expect(activeSectionIndex(tops, 9999, 1000)).toBe(2);
  });
});

describe('parallax and pixel ratio', () => {
  it('normalizes pointer position to [-1, 1]', () => {
    expect(parallaxOffset(0, 0, 1000, 500)).toEqual({ x: -1, y: -1 });
    expect(parallaxOffset(500, 250, 1000, 500)).toEqual({ x: 0, y: 0 });
    expect(parallaxOffset(2000, 900, 1000, 500)).toEqual({ x: 1, y: 1 });
    expect(parallaxOffset(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
  });
  it('caps device pixel ratio (1.5 on mobile, 2 on desktop)', () => {
    expect(cappedPixelRatio(3, 390)).toBe(1.5);
    expect(cappedPixelRatio(3, 1440)).toBe(2);
    expect(cappedPixelRatio(1, 1440)).toBe(1);
    expect(cappedPixelRatio(0, 1440)).toBe(1);
  });
});
