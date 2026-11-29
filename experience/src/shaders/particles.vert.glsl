// Draws the GPGPU particles: each vertex looks up its position/velocity texel.
uniform sampler2D tPosition;  // simulated positions (xyz) + seed (w)
uniform sampler2D tVelocity;  // simulated velocities (xyz)
uniform float uPixelRatio;    // renderer DPR, keeps sprite size consistent
uniform float uSize;          // base sprite size
uniform float uMorph;         // 0..1 — constellation mode makes points smaller and brighter

attribute vec2 aRef;          // UV of this particle's texel in the simulation textures

varying float vSpeed;
varying float vAlpha;
varying float vSeed;

void main() {
  vec4 p = texture2D(tPosition, aRef);
  vec3 v = texture2D(tVelocity, aRef).xyz;
  vSeed = p.w;
  vSpeed = length(v);

  vec4 mv = modelViewMatrix * vec4(p.xyz, 1.0);
  gl_Position = projectionMatrix * mv;

  // Size attenuation by depth (perspective), clamped so flakes passing the lens never become blobs.
  float size = uSize * (0.6 + p.w * 0.8) * mix(1.0, 1.25, uMorph);
  gl_PointSize = min(size * uPixelRatio * (4.0 / -mv.z), 9.0 * uPixelRatio);

  // Fade very near the camera and in the far distance.
  vAlpha = smoothstep(0.35, 1.2, -mv.z) * smoothstep(9.0, 4.5, -mv.z);
}
