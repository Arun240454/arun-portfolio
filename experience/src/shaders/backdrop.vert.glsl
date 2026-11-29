// Backdrop: a large plane just behind the photo. Passes its world-space XY so the fragment shader
// can map it into the photo's UV space (aligned continuation of the image beyond its edges).
varying vec2 vWorld;

void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}
