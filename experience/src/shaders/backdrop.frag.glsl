// Seamless extension of the photo beyond its edges (for screens taller or wider than the image):
// the edge pixels continue outward (sky above, snow below, mountains at the sides), blurring and
// cooling the further they get from the real image — so there are never bars or frames.
uniform sampler2D uImage;       // the photograph (sRGB, mipmapped)
uniform vec2  uPhotoCenter;     // world-space centre of the photo plane
uniform vec2  uPhotoSize;       // world-space width/height of the photo plane
uniform vec2  uResolution;      // drawing-buffer size (vignette)
uniform float uFrost;           // matches the photo: darken with scroll
uniform float uDim;             // matches the photo: constellation dim
uniform vec3  uMistColor;       // cold mist tint used far from the image

varying vec2 vWorld;

void main() {
  // Map this world point into the photo's UV space (may be outside 0..1).
  vec2 uv = (vWorld - uPhotoCenter) / uPhotoSize + 0.5;
  // How far outside the image we are (0 inside, grows outward), in UV units.
  vec2 o = max(abs(uv - 0.5) - 0.5, 0.0);
  float out_ = max(o.x, o.y * uPhotoSize.y / uPhotoSize.x * 1.5);

  // Mirror the image across its edges (triangle wave: 0→1→0…) — continues sky as sky and snow as
  // snow without the streaks that edge-clamping produces — then blur more with distance:
  // mip bias picks a smaller mip, and an 8-tap ring widens as we move away from the image.
  // Blur starts at zero right at the photo's border (so the hard photo edge joins seamlessly) and grows outward.
  vec2 uvm = 1.0 - abs(mod(uv, 2.0) - 1.0);
  float bias = clamp(out_ * 40.0, 0.0, 7.5);
  float r = out_ * 0.1;
  vec3 c = texture2D(uImage, uvm, bias).rgb * 0.2;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5707963 + 0.7853982; // 4 diagonal taps
    vec2 t = uvm + vec2(cos(a), sin(a)) * r;
    t = 1.0 - abs(mod(t, 2.0) - 1.0);
    c += texture2D(uImage, t, bias).rgb * 0.2;
  }

  // Gently cool/fade far from the image so the photo stays the focus.
  c = mix(c, uMistColor * 0.9, smoothstep(0.0, 0.5, out_) * 0.4);
  c = mix(c, c * vec3(0.28, 0.36, 0.5), max(uFrost * 0.85, uDim));
  vec2 sp = gl_FragCoord.xy / uResolution;
  c *= mix(1.0, smoothstep(0.95, 0.3, distance(sp, vec2(0.5))), 0.35);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
