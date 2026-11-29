uniform vec3 uColorBase; // resting ice-dust colour
uniform vec3 uColorHot;  // colour near the pointer (aurora green)

varying float vGlow;

void main() {
  // Round, soft-edged point sprite: distance from the sprite centre, faded with smoothstep.
  float r = length(gl_PointCoord - 0.5);
  float alpha = smoothstep(0.5, 0.15, r);
  if (alpha < 0.01) discard;

  vec3 col = mix(uColorBase, uColorHot, vGlow);
  gl_FragColor = vec4(col, alpha * (0.35 + vGlow * 0.65));
}
