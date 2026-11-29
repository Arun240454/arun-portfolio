uniform vec3  uColorSlow;  // resting flake colour (ice white)
uniform vec3  uColorFast;  // colour for fast-moving flakes (aurora cyan) — shows the cursor's wake
uniform float uMorph;      // 0..1 — constellation mode tints everything toward the glow colour
uniform float uOpacity;    // global opacity

varying float vSpeed;
varying float vAlpha;
varying float vSeed;

void main() {
  // Soft round sprite with a brighter core (reads as a glow under additive blending).
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  a *= a;
  if (a < 0.01) discard;

  // Colour from speed: calm flakes are white, flakes kicked by the cursor flash cyan.
  float hot = clamp(vSpeed * 1.6, 0.0, 1.0);
  vec3 col = mix(uColorSlow, uColorFast, max(hot, uMorph * 0.85));
  float twinkle = 0.75 + 0.25 * fract(vSeed * 91.7);
  gl_FragColor = vec4(col * twinkle * mix(1.0, 1.6, uMorph), a * vAlpha * uOpacity * mix(0.75, 1.0, uMorph));
}
