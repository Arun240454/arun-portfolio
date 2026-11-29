# Snow Wolf — Arun Singh Chauhan's 3D portfolio

An immersive, cinematic 3D portfolio, rendered on every device that has WebGL. A refractive ice-crystal wolf stands on an ice plinth in a frozen night world under a shader aurora. Scrolling glides the camera along a spline through cinematic shots:

- **Hero:** a close-up of the wolf.
- **Experience:** ice pillars, one per role.
- **Projects:** artifacts frozen inside ice blocks. Click a block to open its case study.
- **Certifications:** medallions that assemble when you reach them.
- **Contact:** a finale where the aurora intensifies.

A minimal monospace HUD (chapter index, progress line, scrambling headings, corner brackets, custom cursor) and procedural sound design sit on top. All text is real HTML rendered at build time, so search engines and screen readers see everything without running JavaScript.

**Stack:** Vite · TypeScript (strict) · Three.js (GLTFLoader + DRACOLoader) · GSAP + ScrollTrigger · Lenis · plain CSS with design tokens.
**Output:** a fully static `dist/` folder with no backend, trackers, CDNs or third-party requests.

---

## Quick start

```bash
npm ci                 # Node ≥ 22.19 (see .nvmrc / engines)
npm run dev            # http://localhost:5173
npm run build          # → dist/ (+ budget & security checks)
npm run preview        # serve dist/ at http://localhost:4173
```

| Script | What it does |
| --- | --- |
| `dev` / `build` / `preview` | Vite dev server / production build + `scripts/check-dist.mjs` / serve the build |
| `test` | Vitest unit tests (content loading, scroll math, form validation, rendering, CSP sync, DOM behaviour) |
| `test:e2e` | Playwright on Chromium, Firefox, WebKit, Pixel 7 and iPhone 14 (needs `npm run build` first) |
| `test:visual` / `test:visual:update` | Visual regression screenshots of every section (dark + light), plus updating them |
| `lint` | ESLint + Prettier check |
| `typecheck` | `tsc --noEmit` |
| `lighthouse` | Lighthouse CI on `dist/` (mobile) with enforced scores and byte budgets |
| `check:links` | Broken-link and anchor check of `dist/` (`-- --external` also checks outbound links) |
| `check:content` | Validates `src/content.json` and lists remaining placeholders |
| `generate:wolf` / `generate:assets` | Regenerates the wolf `.glb`, or the hero SVG, favicons, OG image and resume PDF |
| `verify` | Everything above, in CI order |

First-time Playwright setup: `npx playwright install chromium firefox webkit`.

---

## Editing content

**All copy lives in [`src/content.json`](src/content.json).** You never need to touch HTML. The Vite plugin in [`vite.config.ts`](vite.config.ts) renders it into `index.html` and `404.html` at build time, and the dev server reloads when you save.

- Placeholders are values containing `TODO`, or entries with `"placeholder": true`. Keys starting with `_` are notes for you and never render. Run `npm run check:content` to list what's left.
- `validateContent()` checks the schema on every build, so a typo fails the build with a clear message instead of producing a broken page.
- Experience dates use the format `YYYY-MM`, with `"end": null` for the current role.
- Skills: the five `groups` become the five constellations, and `level` (1–5) controls star size.
- Projects: `architecture.nodes` becomes the left-to-right flow diagram on the card and in the modal.

### Current placeholders

| Path | What to provide |
| --- | --- |
| `site.url` | Your final `https://` origin. Used for canonical, Open Graph, sitemap, robots and CNAME. |
| `contact.form.accessKey` | Web3Forms access key (or switch `provider` to `formspree` and set `endpoint`) |
| `certifications[2]` | Claude Certified Architect – Foundations: issue date and verification URL |
| `certifications[5].issuer` | Institution for the Post Graduate Program in Cloud Computing |
| `certifications[*].url` | Credly or verification links (optional; adds a "Verify" link) |
| `projects[3]._outcomeNote` | A measured metric for OpenSearch Claim Search, if you have one |

### Contact form

- **Web3Forms:** create a free access key at web3forms.com and paste it into `contact.form.accessKey`.
- **Formspree:** set `"provider": "formspree"` and `"endpoint": "https://formspree.io/f/<id>"`.

Until a key or endpoint is configured, submitting opens the visitor's email client with a pre-filled message (the mailto fallback). The form validates input, includes a honeypot field (`company`), and offers a mailto link if the provider request fails. Both provider origins are already allowed in the CSP.

---

## Replacing assets

| Asset | File | Notes |
| --- | --- | --- |
| Resume PDF | `public/resume/Arun-Singh-Chauhan-Resume.pdf` | Currently generated from `content.json` (`npm run generate:assets -- --only=resume`). **Drop your own PDF in with the same name** to replace it. |
| Wolf model | `public/models/snow-wolf.glb` | Must keep the nodes `Head`, `Tail`, `Body` and `Snout` (used for idle animation and breath mist) and the material names `Fur`, `FurDark`, `Eyes` and `Nose`. Keep it Draco-compressed and under 2 MB; the build fails otherwise. |
| Static hero / 404 art | `public/hero-fallback.svg` | Shown when WebGL is unavailable, on low-power devices, and before the 3D scene loads |
| Social card | `public/og-image.jpg` (1200×630) | |
| Favicons | `public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | |

**Wolf model licence:** the wolf is original geometry generated procedurally by [`scripts/generate-wolf.mjs`](scripts/generate-wolf.mjs) (722 triangles, 5.6 KB after Draco compression). No third-party model is used, and it is released under CC0. If you swap in a CC0 model from Poly Pizza, Quaternius or Kenney, record its source and licence here.

**Draco decoder:** self-hosted. three.js's `DRACOLoader` bundles the glTF WASM decoder through Vite, so there are no CDN requests and SRI isn't needed.

---

## How it works

```
src/
  content.json          ← all copy
  lib/                  ← pure, unit-tested logic (no DOM)
    render.ts           ← build-time HTML renderer (head/SEO/JSON-LD, sections, 404, sitemap, robots, manifest)
    content.ts          ← schema validation, placeholder finder, date formatting
    scrollMath.ts       ← scroll → camera interpolation, active-section, parallax, DPR cap
    validation.ts       ← contact form validation + mailto builder
    constellation.ts    ← deterministic skills-constellation layout
    csp.ts              ← single source of truth for the Content-Security-Policy
  scene/                ← lazy-loaded IceWorld: crystal wolf, ice pillars/blocks/medallions, aurora, snow, bloom, spline camera
  ui/                   ← HUD (steps, scramble, progress), cursor, sound design, nav, theme, skills, projects modal, contact, loader, motion
  main.ts / notfound.ts ← entry points
```

Each chapter is made of **steps**. A step is one camera shot (`data-shot`), and its text panel stays pinned while the step scrolls past. Add a step in `render.ts` and give it a shot in `scene/keyframes.ts`, and the camera spline picks it up automatically.

**Rendering and performance**

This build is *immersive everywhere*, by design. Every device with WebGL gets the 3D world, at one of three quality tiers chosen automatically (`?quality=high|medium|low` forces one):

| Tier | Who gets it | Ice material | Bloom | Snow particles | DPR cap |
| --- | --- | --- | --- | --- | --- |
| high | Desktop GPUs | Refractive transmission | Yes | 3,200 | 1.75 |
| medium | Phones and tablets (coarse pointer or narrow screen) | Refractive transmission | Yes (half resolution) | 1,500 | 1.5 |
| low | Software renderers and very low-end hardware | Glossy translucent (no transmission) | No | 600 | 1 |

- The first load is about 120 KB raw (about 30 KB gzipped): HTML, CSS, the mono font and roughly 16 KB of JavaScript.
- three.js, the world, GSAP and Lenis are dynamically imported. The loader shows real progress.
- Scene construction yields to the main thread between steps, and shaders compile with `compileAsync`.
- Rendering pauses while the tab is hidden or a modal is open.

**Lighthouse trade-off:** accessibility, best practices and SEO are enforced at 100. Performance is reported as a warning only: continuous WebGL rendering scores about 45–50 under Lighthouse's emulated slow-mobile CPU. Total download stays far below the 3 MB budget (about 380 KB transferred).

**Fallbacks**

- **No WebGL at all:** static SVG illustration with CSS snow, using the same HUD and content.
- **`prefers-reduced-motion`:** still 3D frames that cut between shots instead of gliding. No particles, smooth scroll, fades or text scramble.
- **Forcing a mode:** `?scene=full|static|off`.

**Security**

- Strict CSP: `script-src 'self' 'wasm-unsafe-eval'` (the latter only for the Draco WASM decoder) and `style-src 'self'`.
- No inline scripts, styles or event handlers. `check-dist.mjs` enforces this and requires SRI on any cross-origin script or stylesheet.
- The CSP is delivered as a `<meta>` tag (GitHub Pages) and as a real header in `public/staticwebapp.config.json` (Azure). A unit test keeps the two in sync.

---

## Deployment

The pipeline lives in [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

```
install → lint → typecheck → unit tests → build (+budgets) → link check
        → E2E ×5 browsers ∥ visual regression ∥ Lighthouse CI → deploy
```

### GitHub Pages (default)

1. Push the repo to GitHub and set **Settings → Pages → Source** to **GitHub Actions**.
2. **Custom domain:** set `site.url` in `content.json` to `https://your-domain.com`. The build emits `dist/CNAME` automatically (skipped for placeholder and `*.github.io` hosts). Point your DNS at GitHub Pages, then enable "Enforce HTTPS".
3. **No custom domain** (`user.github.io/<repo>`): add a repository variable `BASE_PATH=/<repo>/` and set `site.url` to `https://user.github.io/<repo>`. (`site.url` must be an origin with no path; for a project site, prefer a custom domain or Azure.)
4. Push to `main`. The site deploys only after every check passes.

GitHub Pages can't set HTTP headers, so the CSP comes from the meta tag. `frame-ancestors` and HSTS are only available on Azure.

### Azure Static Web Apps

1. Create a Static Web App (Source: Other) and copy its deployment token.
2. Add the repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN` and the repository variable `DEPLOY_TARGET=azure`.
3. Push to `main`. The workflow uploads `dist/`, and `staticwebapp.config.json` applies the security headers, cache rules and custom 404.

### Visual regression baselines

Screenshots are stored per platform in `tests/e2e/__screenshots__/<project>/<platform>/`. This repo ships Windows (`win32`) baselines. The first CI run creates Linux baselines (`--update-snapshots=missing`) and uploads them as the `visual-snapshots` artifact. **Commit those** so later runs fail on any visual diff. After an intentional design change, run `npm run test:visual:update`.

---

## Pre-launch checklist

- [ ] `site.url` set to the real domain; `npm run check:content` shows no placeholders you care about
- [ ] Form provider key set, and a real test message received
- [ ] Your actual resume PDF placed at `public/resume/Arun-Singh-Chauhan-Resume.pdf`
- [ ] Certification dates and verify links filled in (Claude Certified Architect – Foundations date)
- [ ] `npm run verify` passes locally, or CI is green
- [ ] DNS points to GitHub Pages or Azure; HTTPS enforced
- [ ] Open Graph card checked with LinkedIn Post Inspector after deploy
- [ ] Sitemap submitted in Google Search Console
- [ ] Checked on a real phone (iOS Safari and Android Chrome) and with VoiceOver or NVDA
- [ ] `npm run check:links -- --external` run once against outbound links
- [ ] Linux visual baselines committed from the first CI run
