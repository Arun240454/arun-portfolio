// Light falling snow (cheap, stateless). Replaced by the GPGPU simulation in stage (c).
uniform float uTime;       // seconds
uniform float uPixelRatio; // renderer DPR, keeps flake size consistent
uniform vec3  uBox;        // size of the wrap-around volume the flakes fall through
uniform vec3  uCentre;     // centre of that volume (follows the camera target)

attribute float aSeed;     // per-flake random 0..1 (speed, size, sway phase)

varying float vAlpha;

void main() {
  vec3 p = position;
  // Fall speed 0.25..0.6 m/s; mod() wraps flakes back to the top of the volume.
  p.y = mod(p.y - uTime * (0.25 + aSeed * 0.35), uBox.y);
  // Gentle sideways sway, different phase per flake.
  p.x += sin(uTime * 0.7 + aSeed * 40.0) * 0.15;
  p.z += cos(uTime * 0.5 + aSeed * 23.0) * 0.15;
  p += uCentre - vec3(uBox.x, 0.0, uBox.z) * 0.5;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // Perspective size attenuation, clamped so flakes passing the lens never become blobs.
  gl_PointSize = min((0.8 + aSeed * 1.6) * uPixelRatio * (8.0 / -mv.z), 10.0 * uPixelRatio);
  // Fade near the lens and far away.
  vAlpha = smoothstep(0.4, 1.5, -mv.z) * smoothstep(30.0, 8.0, -mv.z) * (0.5 + aSeed * 0.5);
}
