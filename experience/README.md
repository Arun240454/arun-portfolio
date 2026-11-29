# Snow Wolf — interactive WebGL experience

An immersive ice-world experience for the portfolio of Arun Singh Chauhan, built in plain Three.js. It is fully static, so it can be hosted on GitHub Pages or Netlify.

**Stack:** Vite · vanilla JavaScript (ES modules) · Three.js. Planned additions: three-mesh-bvh, troika-three-text, GSAP + ScrollTrigger and Lenis, each added in the stage that needs it.

## Run

```bash
cd experience
npm install
npm run dev          # http://localhost:5180  (add ?debug for the live HUD, or press D)
npm run build        # → experience/dist
npm run preview      # http://localhost:4180
npm run verify:a     # automated stage (a) checks against the build (needs: npm run build)
```

`verify:a` uses Playwright from the parent repo, so run `npm install` in the repo root once.

## Realistic look

| Layer | What it is |
| --- | --- |
| Lighting | `public/env/horn-koppe_snow_1k.hdr`, a real HDR photo of a snowfield (CC0, Poly Haven), used for image-based lighting and reflections |
| Backdrop | `public/env/horn-koppe_snow_4k.jpg`, the same location as a 4k photo, projected onto a `GroundedSkybox` dome so the wolf stands on real snow |
| Sun and shadows | A directional light aimed at the HDRI's brightest pixel, so shadows match the photo. A shadow catcher puts soft contact shadows onto the photo. |
| Camera and film | Depth of field focused on the wolf, subtle bloom, ACES tone mapping at slight under-exposure, film grain and vignette (`src/core/post.js`) |
| Atmosphere | Falling snow (`src/shaders/snow.*`) and camera parallax from the smoothed pointer |

Tweak these in `LOOK` in `src/scenes/RealisticScene.js`: exposure, camera framing, parallax, shadow strength and snow count. Credits are in `public/CREDITS.md`.

## Supplying the wolf model

Save your model as **`experience/src/assets/models/wolf.glb`**. `.gltf` and `.fbx` also work, but `.glb` is best. It is detected automatically:

- scaled to a real wolf's height
- centred, with its feet on the snow
- set to cast and receive shadows
- its idle animation, if it has one, plays on a loop

Until the file exists, a labelled low-poly stand-in is shown.

What makes a good model for this:

- **Format:** `.glb` with embedded PBR textures (base colour, normal, roughness). Fur should be baked into textures or "hair cards"; real-time strand fur won't run in a browser.
- **Size:** about 20k–80k triangles, with textures at most 2k. Under about 15 MB before compression; stage (f) adds Draco and KTX2 compression.
- **Animation (optional):** a rigged model with an idle clip (breathing or looking around) makes a big difference. A howl or walk clip can be used later for scroll sections.
- **Licence:** must allow use on a public website, such as CC-BY (credit the author in `public/CREDITS.md`), CC0, or a purchased standard licence. Sketchfab ("realistic wolf", filter *Downloadable*) and CGTrader are good places to look.

## Structure

```
src/
  core/      renderer.js (shared renderer, DPR cap 2, resize) · loop.js (single rAF, Timer delta, pause when hidden) · input.js (pointer system) · post.js (DOF, bloom, film)
  scenes/    RealisticScene.js (HDRI, photo backdrop, sun, shadows, snow) · wolf.js (model slot) · DebugScene.js (?scene=debug pointer test)
  shaders/   *.glsl (imported with ?raw; every uniform is commented)
  ui/        base.css · debugPanel.js
  utils/     math.js (frame-rate–independent damping)
```

## The `pointer` object

| Field | Meaning |
| --- | --- |
| `ndc` | Lerped normalized coordinates (-1..1, +y up) |
| `world` | World-space interaction point. Currently projected onto the z=0 plane; stage (b) switches to a BVH raycast against the hero mesh, with the plane as fallback. |
| `velocity` | Smoothed per-frame NDC delta, normalized to 60 Hz |
| `active` | Mouse inside the window, or a finger currently down |

Touch counts only while dragging, so `hover` is always `false` for touch.

## Where to tweak

| What | Where |
| --- | --- |
| Pointer smoothing (0.08 = weighty) | `POINTER_CONFIG.smoothing` in `src/core/input.js` |
| Velocity smoothing | `POINTER_CONFIG.velocitySmoothing` in `src/core/input.js` |
| Interaction radius (debug field) | `uRadius` in `src/scenes/DebugScene.js` |
| DPR cap | `MAX_DPR` in `src/core/renderer.js`; auto-quality range in `src/core/quality.js` |
| Particle count / cursor radius / push strength | `SNOW.size`, `SNOW.radius`, `SNOW.strength` in `src/scenes/GpgpuSnow.js` |
| Particle responsiveness to the cursor | `POINTER_CONFIG.fastSmoothing` in `src/core/input.js` (0.45 is near-instant) |
| Journey timing (beats, morph, dim, frost, transitions) | `journeyState` / `beatOpacity` in `src/utils/journey.js` |
| Journey copy | `journey` in `../src/content.json` |

## Build stages

- [x] **(a)** Render loop and pointer system. Verified: 18/18 automated checks.
- [x] **(a+)** Realism pass: HDRI lighting, photographic backdrop, matched sun and shadows, film post-processing, and the wolf model slot. Waiting on your wolf model.
- [~] **(b)** Hero hover: depth-weighted bulge under the cursor on the photo relief (`uMouse` / `uHover`). The BVH raycast is not needed for the 2.5D photo; it applies to `?scene=3d`.
- [x] **(c)** GPGPU snow: 128² = 16,384 particles in half-float ping-pong targets, with curl-noise wind and screen-space cursor repulsion. They morph into a wolf constellation sampled from the depth map and white-fur mask.
- [x] **(e)** Three-beat journey: CSS-sticky stage, ScrollTrigger progress, and a CatmullRom camera path (hero → eyes → constellation) with lingering beats. The transition shader adds chromatic aberration, noise displacement and frost.
- [x] **(f)** ASCII preloader with real progress, `compileAsync`, rate-limited auto quality, Draco geometry, and reduced motion (no particles, no camera travel). KTX2 is not used: the hero is a single 330 KB JPEG.
- [ ] **(d)** SDF text effects: replaced by real HTML text for speed, SEO and accessibility.

## Portfolio content (single source of truth)

All copy comes from the main project's **`../src/content.json`**: about, experience, skills, projects, certifications and contact. Edit it once and both sites update. In dev the page reloads automatically.

- **Build-time HTML:** `src/content/render.js` renders the content into `index.html`, so every word is real, crawlable, accessible HTML. JSON-LD Person data is included.
- **Shared code:** the renderer reuses tested helpers from the main project, imported as TypeScript (Vite transpiles them): `validateContent`, date formatting, HTML escaping, contact-form validation and the text scramble.
- **Page behaviour (`src/ui/page.js`):**
  - Lenis smooth scroll on GSAP's ticker
  - ScrollTrigger reveals and active-section nav
  - scramble-in headings (screen readers get the real text)
  - case-study dialog
  - mobile menu
  - contact form: Web3Forms or Formspree, with a mailto fallback and honeypot
- **Resume:** `public/resume/Arun-Singh-Chauhan-Resume.pdf`. Replace it with your own PDF under the same name.

## Performance design

- **Scroll frost:** as the hero leaves, the WebGL photo frosts itself (mip-bias blur plus a dark grade) behind the content. CSS `backdrop-filter` is deliberately not used: over a live canvas it would re-blur every frame.
- **One pass:** the photo scene renders straight to the canvas. Grain and vignette are computed in the photo shader, and noise comes from a 128² texture instead of per-pixel trig.
- **Auto quality** (`src/core/quality.js`): resolution follows the device's measured frame rate, between 0.6× and 1.25×. The source photo is 1536 px, so more is pointless. It caps at 1× while frosted. HTML text is always full resolution.
- **Lazy shading:** the backdrop is drawn after the opaque photo, so the depth test skips every pixel the photo covers.
- **Fast first paint:** the page is interactive before WebGL finishes loading. Shaders are pre-compiled with `compileAsync`.

## Smoothness checks

```bash
node scripts/verify-smoothness.mjs   # cursor sweeps + full scroll: FPS and main-thread long tasks (fails on any > 100 ms)
node scripts/verify-responsive.mjs   # whole wolf on screen at 8 screen sizes
npm run verify:a                     # loop + pointer (needs npm run build)
```
