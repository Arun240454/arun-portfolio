import { KEYS, readPref, writePref } from './storage';

export type Sfx = 'hover' | 'click' | 'chapter';

export interface SoundHandle {
  play(name: Sfx): void;
  readonly enabled: boolean;
}

/**
 * Procedural sound design with Web Audio — zero bytes of audio to download.
 *  Ambient: wind (filtered brown noise + slow LFO), a low drone, and occasional ice crackles.
 *  Interaction: glassy hover tick, crystal chime on click, airy sweep on chapter change.
 * Off by default, remembered in localStorage. Browsers require a user gesture before audio starts.
 */
export function initSound(): SoundHandle {
  const btn = document.getElementById('sound-toggle');
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let sfxBus: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let crackleTimer: ReturnType<typeof setTimeout> | undefined;
  let on = readPref(KEYS.sound) === 'on';

  const build = () => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const c = new AC();
    master = c.createGain();
    master.gain.value = 0;
    master.connect(c.destination);
    sfxBus = c.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);

    // Brown noise buffer, shared by wind, crackle and sweeps.
    const len = c.sampleRate * 3;
    noise = c.createBuffer(1, len, c.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }

    // Wind.
    const wind = c.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.8;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain).connect(bp.frequency);
    const windGain = c.createGain();
    windGain.gain.value = 0.55;
    wind.connect(bp).connect(windGain).connect(master);

    // Drone: two detuned low sines through a lowpass with slow tremolo.
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const droneGain = c.createGain();
    droneGain.gain.value = 0.07;
    [55, 82.41, 110.3].forEach((f) => {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(lp);
      o.start();
    });
    const trem = c.createOscillator();
    trem.frequency.value = 0.11;
    const tremGain = c.createGain();
    tremGain.gain.value = 0.025;
    trem.connect(tremGain).connect(droneGain.gain);
    lp.connect(droneGain).connect(master);

    wind.start();
    lfo.start();
    trem.start();
    return c;
  };

  const crackle = () => {
    if (!ctx || !master || !noise || !on) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500 + Math.random() * 2500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12 + Math.random() * 0.1, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08 + Math.random() * 0.12);
    src.connect(hp).connect(g).connect(master);
    src.start(t, Math.random() * 2, 0.3);
    crackleTimer = setTimeout(crackle, 1500 + Math.random() * 4500);
  };

  const tone = (freq: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) => {
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  const sweep = () => {
    if (!ctx || !sfxBus || !noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2;
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(bp).connect(g).connect(sfxBus);
    src.start(t, Math.random(), 0.8);
    tone(1760, 1.2, 0.025, 'sine', 0.12);
  };

  const apply = () => {
    btn?.setAttribute('aria-pressed', String(on));
    btn?.setAttribute('title', on ? 'Mute sound' : 'Play sound');
    document.documentElement.classList.toggle('sound-on', on);
    if (!on && !ctx) return;
    ctx ??= build();
    if (!ctx || !master) return;
    if (on) {
      ctx.resume().catch(() => undefined);
      clearTimeout(crackleTimer);
      crackleTimer = setTimeout(crackle, 1200);
    } else clearTimeout(crackleTimer);
    master.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.5);
    if (!on) setTimeout(() => !on && ctx?.state === 'running' && ctx.suspend().catch(() => undefined), 2500);
  };

  btn?.addEventListener('click', () => {
    on = !on;
    writePref(KEYS.sound, on ? 'on' : 'off');
    apply();
    if (on) setTimeout(() => tone(1318.5, 0.9, 0.06), 80);
  });

  btn?.setAttribute('aria-pressed', String(on));
  document.documentElement.classList.toggle('sound-on', on);
  if (on) {
    // Remembered "on": start on the first interaction (autoplay policy).
    const start = (e: Event) => {
      if (e.target instanceof Node && btn?.contains(e.target)) return;
      removeEventListener('pointerdown', start);
      removeEventListener('keydown', start);
      if (on) apply();
    };
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
  }

  let lastHover = 0;
  return {
    get enabled() {
      return on && !!ctx;
    },
    play(name) {
      if (!on || !ctx || ctx.state !== 'running') return;
      if (name === 'hover') {
        const now = performance.now();
        if (now - lastHover < 70) return;
        lastHover = now;
        tone(2637, 0.07, 0.018, 'triangle');
      } else if (name === 'click') {
        tone(1318.5, 0.8, 0.05);
        tone(1975.5, 1.1, 0.035, 'sine', 0.04);
      } else sweep();
    },
  };
}
