/**
 * Post-build guard: enforces byte budgets and security invariants on dist/, and prints a size report.
 *  - First load (HTML + critical CSS/JS + hero image) < 3 MB raw (target is far lower)
 *  - Wolf model < 2 MB; total 3D payload reported separately (lazy-loaded)
 *  - No inline executable <script>, no inline style attributes, CSP <meta> present
 *  - Any cross-origin <script>/<link rel=stylesheet> must carry an SRI integrity attribute
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dist = resolve(fileURLToPath(new URL('..', import.meta.url)), 'dist');
const KB = (n) => `${(n / 1024).toFixed(1)} KB`;
const failures = [];
const fail = (m) => failures.push(m);

const base = (process.env.BASE_PATH ?? '/').replace(/^\/?/, '/').replace(/\/?$/, '/');
const toFile = (url) => join(dist, url.replace(base, '/').replace(/^\//, '').split('?')[0]);
const size = (f) => {
  const buf = readFileSync(f);
  return { raw: buf.length, gz: gzipSync(buf, { level: 9 }).length };
};

for (const page of ['index.html', '404.html']) {
  const html = readFileSync(join(dist, page), 'utf8');
  if (!/<meta http-equiv="Content-Security-Policy"/.test(html)) fail(`${page}: missing CSP meta`);
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1];
    const body = m[2].trim();
    if (body && !/type="application\/ld\+json"/.test(attrs)) fail(`${page}: inline executable <script> found`);
    const src = /src="([^"]+)"/.exec(attrs)?.[1];
    if (src && /^(https?:)?\/\//.test(src) && !/integrity="/.test(attrs)) fail(`${page}: external script without SRI: ${src}`);
  }
  for (const m of html.matchAll(/<link\b([^>]*)>/g)) {
    const href = /href="([^"]+)"/.exec(m[1])?.[1] ?? '';
    if (/rel="(stylesheet|modulepreload)"/.test(m[1]) && /^(https?:)?\/\//.test(href) && !/integrity="/.test(m[1]))
      fail(`${page}: external resource without SRI: ${href}`);
  }
  if (/\sstyle="/.test(html)) fail(`${page}: inline style attribute found (blocked by CSP)`);
  if (/<style\b/.test(html)) fail(`${page}: inline <style> element found (blocked by CSP)`);
}

// ---- First-load budget (index.html and everything it references directly)
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = new Set();
for (const m of html.matchAll(/<(?:script|link|img)\b[^>]*?(?:src|href)="([^"]+)"[^>]*>/g)) {
  const tag = m[0];
  if (/rel="(canonical|manifest|apple-touch-icon|icon)"/.test(tag)) continue;
  if (/^https?:/.test(m[1])) continue;
  refs.add(m[1]);
}
const rows = [['index.html', size(join(dist, 'index.html'))]];
for (const r of refs) {
  const f = toFile(r);
  if (existsSync(f)) rows.push([r, size(f)]);
  else fail(`index.html references missing file ${r}`);
}
const first = rows.reduce((a, [, s]) => ({ raw: a.raw + s.raw, gz: a.gz + s.gz }), { raw: 0, gz: 0 });

// ---- Lazy chunks
// three.js' DRACOLoader references every decoder variant via `new URL(..., import.meta.url)`, so Vite emits
// all of them. At runtime we request only the glTF WASM pair (DRACO_GLTF_CONFIG); identify it by content.
const dracoDir = resolve(dist, '../node_modules/three/examples/jsm/libs/draco/gltf');
const gltfDecoders = ['draco_decoder.wasm', 'draco_wasm_wrapper.js']
  .filter((f) => existsSync(join(dracoDir, f)))
  .map((f) => readFileSync(join(dracoDir, f)));
const isGltfDecoder = (file) => {
  const buf = readFileSync(file);
  return gltfDecoders.some((d) => d.equals(buf));
};
const assets = readdirSync(join(dist, 'assets')).filter((f) => !f.endsWith('.map'));
const deferredFiles = assets.filter((f) => ![...refs].some((r) => r.endsWith(f)) && !f.startsWith('notfound'));
const unused = deferredFiles.filter((f) => f.startsWith('draco_') && !isGltfDecoder(join(dist, 'assets', f)));
const lazy = deferredFiles.filter((f) => !unused.includes(f)).map((f) => [`assets/${f}`, size(join(dist, 'assets', f))]);
const extra = ['models/snow-wolf.glb'].filter((f) => existsSync(join(dist, f))).map((f) => [f, size(join(dist, f))]);
const lazyTotal = [...lazy, ...extra].reduce((a, [, s]) => ({ raw: a.raw + s.raw, gz: a.gz + s.gz }), { raw: 0, gz: 0 });

const glb = join(dist, 'models/snow-wolf.glb');
if (!existsSync(glb)) fail('models/snow-wolf.glb missing');
else if (statSync(glb).size > 2 * 1024 * 1024) fail('wolf model exceeds 2 MB');
if (first.raw > 3 * 1024 * 1024) fail(`first load ${KB(first.raw)} exceeds 3 MB`);
const allIn = first.raw + lazyTotal.raw;
if (allIn > 3 * 1024 * 1024) fail(`first load + 3D payload ${KB(allIn)} exceeds 3 MB`);

const pad = (s, n) => String(s).padEnd(n);
const table = (title, list, total) => {
  console.log(`\n${title}`);
  for (const [n, s] of list) console.log(`  ${pad(n, 52)} ${pad(KB(s.raw), 11)} gzip ${KB(s.gz)}`);
  console.log(`  ${pad('TOTAL', 52)} ${pad(KB(total.raw), 11)} gzip ${KB(total.gz)}`);
};
table('First load (critical path)', rows, first);
table('Deferred (3D scene + motion, loaded after first paint)', [...lazy, ...extra], lazyTotal);
console.log(`\n  Everything incl. 3D: ${KB(allIn)} raw / budget 3072 KB`);
if (unused.length) console.log(`  (Emitted by three.js but never requested at runtime: ${unused.join(', ')})`);

if (failures.length) {
  console.error(`\n✖ dist check failed:\n - ${failures.join('\n - ')}`);
  process.exit(1);
}
console.log('\n✔ dist budgets and security checks passed');
