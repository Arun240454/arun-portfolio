// GPGPU velocity pass — one texel per particle. Sampler `textureVelocity` / `texturePosition` and
// `resolution` are injected by GPUComputationRenderer.
uniform float uTime;          // seconds
uniform float uDelta;         // frame delta (s), clamped on the CPU
uniform float uMorph;         // 0 = free snowfall, 1 = particles spring to their target (wolf constellation)
uniform sampler2D tTarget;    // per-particle target positions (xyz) — sampled from the wolf's silhouette
uniform mat4  uViewProj;      // camera projection * view: lets us test the cursor in SCREEN space
uniform vec2  uPointer;       // pointer in NDC (lightly smoothed — the interaction feels instant)
uniform vec2  uPointerVel;    // pointer velocity in NDC per 60 Hz frame
uniform float uPointerActive; // 0..1 eased: mouse in window / finger down
uniform float uAspect;        // viewport width / height (makes the cursor's influence circular)
uniform float uRadius;        // cursor influence radius in NDC-height units
uniform float uStrength;      // push strength

// --- 3D value noise + curl (finite differences). Cost is per PARTICLE (16k), not per pixel. -----
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), u.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), u.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
// Curl of a 3-channel noise field: divergence-free → swirling, non-clumping wind.
vec3 curl(vec3 p) {
  const float e = 0.1;
  vec3 dx = vec3(e, 0, 0), dy = vec3(0, e, 0), dz = vec3(0, 0, e);
  float n1 = vnoise(p + dy + 13.1) - vnoise(p - dy + 13.1);
  float n2 = vnoise(p + dz + 27.7) - vnoise(p - dz + 27.7);
  float n3 = vnoise(p + dz) - vnoise(p - dz);
  float n4 = vnoise(p + dx + 27.7) - vnoise(p - dx + 27.7);
  float n5 = vnoise(p + dx + 13.1) - vnoise(p - dx + 13.1);
  float n6 = vnoise(p + dy) - vnoise(p - dy);
  return vec3(n1 - n2, n3 - n4, n5 - n6) / (2.0 * e);
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 posTex = texture2D(texturePosition, uv);
  vec3 pos = posTex.xyz;
  float seed = posTex.w;
  vec3 vel = texture2D(textureVelocity, uv).xyz;

  // Free snowfall: gravity + light breeze + curl-noise swirl (heavier flakes fall faster).
  vec3 flow = curl(pos * 0.7 + vec3(0.0, uTime * 0.06, 0.0)) * 0.18 + vec3(0.06, -(0.18 + seed * 0.22), 0.0);

  // Morph: critically-damped-ish spring toward the target position (wolf constellation).
  vec3 target = texture2D(tTarget, uv).xyz;
  vec3 spring = (target - pos) * 3.2;

  vec3 desired = mix(flow, spring, uMorph);
  // Ease velocity toward the desired velocity (exponential smoothing, frame-rate independent).
  vel += (desired - vel) * (1.0 - exp(-uDelta * mix(2.5, 6.0, uMorph)));

  // Cursor repulsion in SCREEN space so it acts exactly under the pointer whatever the depth:
  // influence = smoothstep(radius, 0, distance) → 1 at the cursor, 0 at the radius.
  vec4 clip = uViewProj * vec4(pos, 1.0);
  vec2 ndc = clip.xy / max(clip.w, 1e-4);
  vec2 d = ndc - uPointer;
  d.x *= uAspect;
  float dist = length(d);
  float influence = smoothstep(uRadius, 0.0, dist) * uPointerActive * step(0.0, clip.w);
  vec2 away = d / max(dist, 1e-4);
  vel.xy += (away * uStrength + uPointerVel * 90.0) * influence * uDelta;
  vel.z += influence * uStrength * 0.3 * uDelta; // a little toward the viewer: flakes "puff" off the cursor

  gl_FragColor = vec4(vel, 1.0);
}
