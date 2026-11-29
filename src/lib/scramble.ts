/** Text-scramble frames for HUD reveals. Pure: give it progress 0..1 and an RNG (deterministic in tests). */
export const GLYPHS = '!<>-_/[]{}=+*^?#ABCDEFGHJKLMNOPQRSTUVWXYZ0123456789';

export function scrambleFrame(text: string, progress: number, rand: () => number = Math.random): string {
  const p = Math.min(1, Math.max(0, progress));
  if (p >= 1) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    // Characters resolve left to right behind a soft wavefront.
    const resolveAt = (i / Math.max(1, text.length)) * 0.75 + 0.25;
    if (/\s/.test(ch) || p >= resolveAt) out += ch;
    else out += GLYPHS[Math.floor(rand() * GLYPHS.length)]!;
  }
  return out;
}
