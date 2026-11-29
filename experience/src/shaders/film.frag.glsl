// Final film pass (runs after tone mapping, in display space).
uniform sampler2D tDiffuse; // the frame so far
uniform float uTime;        // seconds, re-seeds the grain every frame
uniform float uGrain;       // grain strength
uniform float uVignette;    // vignette strength

varying vec2 vUv;

// Cheap hash noise: fract(sin(dot)) — uncorrelated enough for grain at screen resolution.
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec4 c = texture2D(tDiffuse, vUv);

  // Vignette: darken by distance from centre with a smooth falloff (corners ~0.7 at uVignette = 0.35).
  float d = distance(vUv, vec2(0.5));
  c.rgb *= mix(1.0, smoothstep(0.85, 0.3, d), uVignette);

  // Grain: zero-mean noise, slightly stronger in the mid-tones like real film.
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float g = (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime * 13.7)) - 0.5) * uGrain;
  c.rgb += g * (1.0 - abs(lum - 0.5) * 1.2);

  gl_FragColor = c;
}
