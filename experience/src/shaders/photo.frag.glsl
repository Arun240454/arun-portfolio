uniform sampler2D uImage;   // the photograph (sRGB, mipmapped)
uniform sampler2D uNoise;   // small tileable value-noise texture (R channel) — cheaper than per-pixel hash noise
uniform float uTime;        // seconds
uniform float uMist;        // 0..1 strength of drifting mist in the far layers
uniform vec3  uMistColor;   // mist tint (cold blue-white)
uniform float uWind;        // UV offset amplitude for fur moving in the wind (near layers only)
uniform float uFrost;       // 0..1 as the hero scrolls away: blur (mip bias), darken and cool the photo behind the content
uniform vec2  uResolution;  // drawing-buffer size in pixels (for screen-space grain and vignette)
uniform float uGrain;       // film grain strength (applied here instead of a separate post pass — much cheaper)
uniform float uDim;         // 0..1 darkens the photo WITHOUT blur (constellation beat: the particle wolf glows over it)
uniform float uShift;       // 0..1 scene-transition strength: chromatic aberration + noise displacement

varying vec2  vUv;
varying float vDepth;

float n(vec2 p) { return texture2D(uNoise, p).r; }
// 3-octave fbm from texture lookups (each octave doubles frequency, halves amplitude).
float fbm(vec2 p) { return n(p) * 0.57 + n(p * 2.03 + 0.37) * 0.29 + n(p * 4.01 + 0.71) * 0.14; }
// Cheap sine-free hash for grain (Dave Hoskins' hash12).
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // Wind: tiny flowing UV offset, masked to the near layers (fur) so the sky and peaks stay still.
  float furMask = smoothstep(0.55, 0.8, vDepth);
  vec2 flow = vec2(n(vUv * 2.5 + vec2(uTime * 0.04, 0.0)), n(vUv * 2.5 + vec2(0.5, uTime * 0.035))) - 0.5;
  vec2 uv = vUv + flow * uWind * furMask;

  // Transition: displace UVs with noise, then split R/B along the direction from the screen centre
  // (chromatic aberration). Only paid for while a transition is running.
  vec2 sp0 = gl_FragCoord.xy / uResolution - 0.5;
  vec4 col;
  if (uShift > 0.001) {
    uv += (vec2(n(vUv * 1.5 + uTime * 0.05), n(vUv * 1.5 + 0.5 - uTime * 0.05)) - 0.5) * uShift * 0.03;
    vec2 ca = sp0 * uShift * 0.012;
    col.r = texture2D(uImage, uv + ca, uFrost * 3.5).r;
    col.g = texture2D(uImage, uv, uFrost * 3.5).g;
    col.b = texture2D(uImage, uv - ca, uFrost * 3.5).b;
    col.a = 1.0;
  } else {
    // Frost: the third argument biases toward smaller mips = a free, smooth blur that grows with scroll.
    col = texture2D(uImage, uv, uFrost * 3.5);
  }

  // Drifting mist in the far layers: fbm scrolled sideways, strongest at mid-low heights.
  float farMask = 1.0 - smoothstep(0.15, 0.45, vDepth);
  float band = smoothstep(0.15, 0.55, vUv.y) * (1.0 - smoothstep(0.55, 0.9, vUv.y));
  float w = farMask * band * uMist;
  if (w > 0.001) {
    float m = fbm(vUv * vec2(0.25, 0.5) + vec2(uTime * 0.0025, 0.0));
    col.rgb = mix(col.rgb, uMistColor, clamp(m * m * w, 0.0, 0.45));
  }

  // Frost grade (and the constellation dim): darken toward a deep arctic blue so content stays readable.
  col.rgb = mix(col.rgb, col.rgb * vec3(0.28, 0.36, 0.5), max(uFrost * 0.85, uDim));

  // Film look in the same pass: vignette by distance from the screen centre + animated grain.
  vec2 sp = gl_FragCoord.xy / uResolution;
  col.rgb *= mix(1.0, smoothstep(0.95, 0.3, distance(sp, vec2(0.5))), 0.35);
  col.rgb += (hash12(gl_FragCoord.xy + fract(uTime * 13.7) * 100.0) - 0.5) * uGrain;

  gl_FragColor = vec4(col.rgb, 1.0);
  #include <colorspace_fragment>
}
