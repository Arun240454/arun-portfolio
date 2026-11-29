// Stage (a) verification field: a grid of ice-dust points that light up around the pointer.
// It visualises pointer.world (where the cursor maps into 3D) and pointer.velocity.

uniform vec3  uMouse;      // world-space interaction point (pointer.world)
uniform vec2  uMouseVel;   // smoothed pointer velocity in NDC per 60 Hz frame (pointer.velocity)
uniform float uActive;     // 0..1, eased: is the pointer in the window / finger down?
uniform float uTime;       // seconds since start
uniform float uPixelRatio; // renderer DPR, keeps point size consistent across screens
uniform float uRadius;     // world-space radius of the pointer's influence

attribute float aSeed;     // per-point random 0..1 for twinkle phase

varying float vGlow;       // 0..1 proximity to the pointer, passed to the fragment shader

void main() {
  vec3 p = position;

  // Distance from this point to the pointer in the XY plane.
  float d = distance(p.xy, uMouse.xy);

  // Influence: 1 at the pointer, smoothly 0 at uRadius (smoothstep with edges swapped = falloff).
  float influence = smoothstep(uRadius, 0.0, d) * uActive;

  // Push points slightly toward the viewer and along the motion direction so velocity is visible.
  p.z += influence * 0.6;
  p.xy += uMouseVel * influence * 6.0;

  vGlow = influence;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  // Size attenuation by depth (perspective): size / -viewZ.
  float twinkle = 0.75 + 0.25 * sin(uTime * 2.0 + aSeed * 40.0);
  gl_PointSize = (2.0 + influence * 6.0) * twinkle * uPixelRatio * (6.0 / -mv.z);
}
