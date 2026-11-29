// 2.5D photo: a dense plane pushed toward the camera by a depth map, so camera motion
// produces real parallax (near fur and rock shift more than the far mountains).
uniform sampler2D uDepth;     // depth map, white = near, black = far
uniform float uDepthScale;    // world-space relief (metres) between far (0) and near (1)
uniform vec3  uMouse;         // world-space pointer on the photo plane (pointer.world)
uniform float uHover;         // 0..1 eased hover amount (0 on touch until dragging)
uniform float uTime;          // seconds

varying vec2  vUv;
varying float vDepth;

void main() {
  vUv = uv;
  // Sample depth in the vertex shader (WebGL2 supports vertex texture fetch).
  float d = texture2D(uDepth, uv).r;
  vDepth = d;

  vec3 p = position;
  p.z += d * uDepthScale;

  // Hover: a gentle bulge toward the viewer where the cursor rests, weighted by depth so it
  // affects the wolf/rock (near) more than the sky. influence = smoothstep(radius, 0, distance).
  float dist = distance(p.xy, uMouse.xy);
  float influence = smoothstep(0.55, 0.0, dist) * uHover;
  p.z += influence * 0.06 * d;

  // Breathing: a slow, tiny swell of the nearest layers (wolf chest/rock), ~5 s cycle.
  p.z += sin(uTime * 1.25) * 0.006 * smoothstep(0.6, 0.85, d);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
