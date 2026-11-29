varying float vAlpha; // per-flake opacity from the vertex shader

void main() {
  // Soft round flake: radial falloff across the point sprite.
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0), a);
}
