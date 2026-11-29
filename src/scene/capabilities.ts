export type SceneMode = 'full' | 'static3d' | 'fallback';
export type Quality = 'high' | 'medium' | 'low';

export interface CapabilityReport {
  webgl: boolean;
  renderer: string;
  softwareRenderer: boolean;
  lowPower: boolean;
  reducedMotion: boolean;
  mode: SceneMode;
  quality: Quality;
  reason: string;
}

interface NavigatorExtras {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

/** Probes WebGL without loading three.js. Returns null when no context can be created. */
export function probeWebGL(): { renderer: string } | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    let renderer = String(gl.getParameter(gl.RENDERER) ?? '');
    if (!/Firefox/.test(navigator.userAgent)) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? renderer);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer };
  } catch {
    return null;
  }
}

/**
 * Rendering quality tier. Everyone with WebGL gets the immersive world; weaker devices get fewer
 * particles, no bloom and a cheaper (non-transmissive) ice material.
 */
export function pickQuality(info: {
  softwareRenderer: boolean;
  lowPower: boolean;
  coarsePointer: boolean;
  viewportWidth: number;
  forced?: string | null;
}): Quality {
  if (info.forced === 'high' || info.forced === 'medium' || info.forced === 'low') return info.forced;
  if (info.softwareRenderer || info.lowPower) return 'low';
  if (info.coarsePointer || info.viewportWidth < 768) return 'medium';
  return 'high';
}

/**
 * Decides how to render:
 *  - full:     immersive animated world (every device with WebGL)
 *  - static3d: still frames that cut between shots (prefers-reduced-motion)
 *  - fallback: static SVG illustration + CSS snow (no WebGL at all)
 * `?scene=full|static|off` forces a mode; `?quality=high|medium|low` forces a tier.
 */
export function detectCapabilities(search = location.search): CapabilityReport {
  const params = new URLSearchParams(search);
  const forced = params.get('scene');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const probe = forced === 'off' ? null : probeWebGL();
  const renderer = probe?.renderer ?? '';
  const softwareRenderer = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(renderer);
  const nav = navigator as Navigator & NavigatorExtras;
  const lowPower =
    (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2) ||
    (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 2) ||
    nav.connection?.saveData === true;
  const quality = pickQuality({
    softwareRenderer,
    lowPower,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    viewportWidth: innerWidth,
    forced: params.get('quality'),
  });

  const base = { webgl: !!probe, renderer, softwareRenderer, lowPower, reducedMotion, quality };
  if (forced === 'off') return { ...base, mode: 'fallback', reason: 'forced off' };
  if (!probe) return { ...base, mode: 'fallback', reason: 'WebGL unavailable' };
  if (forced === 'static' || reducedMotion)
    return { ...base, mode: 'static3d', reason: reducedMotion ? 'prefers-reduced-motion' : 'forced static' };
  return { ...base, mode: 'full', reason: forced === 'full' ? 'forced on' : `immersive (${quality})` };
}
