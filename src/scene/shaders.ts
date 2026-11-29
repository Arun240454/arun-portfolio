/** GLSL for the aurora curtain, GPU snowfall and breath mist. All animation happens on the GPU. */

const noise = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

export const auroraVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const auroraFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec2 vUv;
  ${noise}
  void main() {
    float t = uTime * 0.035;
    float x = vUv.x * 3.2;
    // Two curtains that sway and fold.
    float wave1 = 0.55 + 0.16 * sin(x * 1.7 + t * 6.0 + fbm(vec2(x, t)) * 3.0);
    float wave2 = 0.68 + 0.12 * sin(x * 2.4 - t * 4.0 + fbm(vec2(x * 1.3, t + 7.0)) * 2.5);
    float band1 = smoothstep(0.22, 0.0, abs(vUv.y - wave1)) ;
    float band2 = smoothstep(0.16, 0.0, abs(vUv.y - wave2)) * 0.7;
    // Vertical rays.
    float rays = 0.55 + 0.45 * fbm(vec2(x * 8.0, vUv.y * 0.6 + t * 2.0));
    float tail = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
    float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float a = (band1 + band2) * rays * tail * edge;
    vec3 col = mix(uColorA, uColorB, smoothstep(0.35, 0.8, vUv.y));
    col = mix(col, uColorC, smoothstep(0.75, 1.0, vUv.y) * 0.6);
    gl_FragColor = vec4(col * a * uIntensity, a * uIntensity);
  }
`;

export const snowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uBox;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float speed = 0.35 + aSeed * 0.55;
    p.y = mod(p.y - uTime * speed, uBox.y) - uBox.y * 0.25;
    p.x += sin(uTime * 0.6 + aSeed * 40.0) * 0.35 + uTime * 0.12;
    p.x = mod(p.x + uBox.x * 0.5, uBox.x) - uBox.x * 0.5;
    p.z += cos(uTime * 0.4 + aSeed * 30.0) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = (0.6 + aSeed * 1.4) * uPixelRatio;
    // Clamp sprite size and fade flakes that pass right by the lens (they would bloom into blobs).
    gl_PointSize = min(size * (34.0 / -mv.z), 9.0 * uPixelRatio);
    vAlpha = smoothstep(60.0, 8.0, -mv.z) * smoothstep(0.8, 3.5, -mv.z) * (0.45 + aSeed * 0.55);
  }
`;

export const snowFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export const mistVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSeed;
  attribute vec3 aDir;
  varying float vAlpha;
  void main() {
    float period = 4.2;
    float local = mod(uTime + aSeed * 0.6, period);
    float life = clamp(local / 2.4, 0.0, 1.0);
    vec3 p = position + aDir * life * 0.55 + vec3(0.0, life * life * 0.18, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min((6.0 + life * 22.0) * uPixelRatio * (4.0 / -mv.z), 28.0 * uPixelRatio);
    vAlpha = (local < 2.4 ? 1.0 : 0.0) * smoothstep(0.0, 0.15, life) * (1.0 - life) * 0.1 * smoothstep(12.0, 3.0, -mv.z);
  }
`;

export const mistFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    if (a < 0.005) discard;
    gl_FragColor = vec4(0.88, 0.94, 1.0, a);
  }
`;
