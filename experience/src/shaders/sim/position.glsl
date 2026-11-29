// GPGPU position pass — integrates velocity and wraps flakes around the snow volume.
uniform float uDelta;   // frame delta (s)
uniform float uMorph;   // 0..1 — wrapping is disabled while particles hold the wolf shape
uniform vec3  uBoxMin;  // snow volume (world space)
uniform vec3  uBoxMax;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 posTex = texture2D(texturePosition, uv);
  vec3 vel = texture2D(textureVelocity, uv).xyz;
  vec3 pos = posTex.xyz + vel * uDelta;

  // Wrap: a flake leaving the bottom re-enters at the top (and sideways), keeping density constant.
  if (uMorph < 0.5) {
    vec3 size = uBoxMax - uBoxMin;
    if (pos.y < uBoxMin.y) pos.y += size.y;
    if (pos.y > uBoxMax.y) pos.y -= size.y;
    if (pos.x < uBoxMin.x) pos.x += size.x;
    if (pos.x > uBoxMax.x) pos.x -= size.x;
    pos.z = clamp(pos.z, uBoxMin.z, uBoxMax.z);
  }

  gl_FragColor = vec4(pos, posTex.w); // w carries the per-particle random seed
}
