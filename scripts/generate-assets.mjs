/**
 * Generates static brand assets (all original artwork):
 *   public/hero-fallback.svg   — static hero illustration (no-WebGL / low-power / 404)
 *   public/favicon.svg, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png
 *   public/og-image.jpg        — 1200×630 Open Graph / Twitter card
 *   public/resume/<name>.pdf   — a print-styled resume generated from src/content.json
 *                                (replace it with your own PDF any time — same filename)
 * Usage: node scripts/generate-assets.mjs [--only=svg|png|resume]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => resolve(root, 'public', p);
const content = JSON.parse(readFileSync(resolve(root, 'src/content.json'), 'utf8'));
const only = process.argv.find((a) => a.startsWith('--only='))?.split('=')[1];

// ---------------------------------------------------------------- hero illustration
let s = 42;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const stars = Array.from({ length: 90 }, () => {
  const x = Math.round(rnd() * 1600);
  const y = Math.round(rnd() * 520);
  const r = (rnd() * 1.4 + 0.4).toFixed(1);
  return `<circle cx="${x}" cy="${y}" r="${r}" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
}).join('');

const W = (pts) => pts.map(([x, y]) => `${x},${y}`).join(' ');
// Wolf, side profile facing left, local coords (scaled + translated below).
const wolfOutline = W([
  [0, 40],
  [10, 30],
  [45, 22],
  [60, 8],
  [70, 0],
  [78, -30],
  [92, 2],
  [100, 4],
  [118, 20],
  [150, 40],
  [220, 48],
  [290, 46],
  [312, 52],
  [345, 70],
  [372, 110],
  [380, 150],
  [366, 170],
  [352, 140],
  [330, 100],
  [305, 78],
  [300, 90],
  [296, 130],
  [302, 170],
  [296, 215],
  [276, 218],
  [280, 175],
  [270, 130],
  [250, 120],
  [170, 118],
  [140, 125],
  [132, 170],
  [134, 214],
  [114, 218],
  [116, 172],
  [112, 128],
  [100, 110],
  [88, 82],
  [70, 64],
  [40, 52],
  [8, 48],
]);
const farLegs = [
  W([
    [150, 110],
    [160, 170],
    [158, 214],
    [140, 218],
    [142, 172],
    [134, 118],
  ]),
  W([
    [262, 110],
    [286, 160],
    [292, 212],
    [272, 216],
    [270, 170],
    [248, 118],
  ]),
];
const facets = [
  [
    '#b7c5d8',
    W([
      [118, 20],
      [150, 40],
      [220, 48],
      [200, 70],
      [140, 62],
    ]),
  ],
  [
    '#c7d3e3',
    W([
      [220, 48],
      [290, 46],
      [300, 90],
      [250, 80],
      [200, 70],
    ]),
  ],
  [
    '#9fb1c9',
    W([
      [140, 125],
      [170, 118],
      [250, 120],
      [240, 104],
      [170, 100],
    ]),
  ],
  [
    '#f6f9fd',
    W([
      [0, 40],
      [10, 30],
      [45, 22],
      [60, 8],
      [56, 40],
      [40, 52],
      [8, 48],
    ]),
  ],
  [
    '#eef3f9',
    W([
      [88, 82],
      [100, 110],
      [112, 128],
      [128, 100],
      [110, 70],
      [70, 64],
    ]),
  ],
  [
    '#aebdd2',
    W([
      [296, 130],
      [302, 170],
      [296, 215],
      [276, 218],
      [280, 175],
      [270, 130],
    ]),
  ],
  [
    '#8a9cb6',
    W([
      [345, 70],
      [372, 110],
      [380, 150],
      [366, 170],
      [352, 140],
      [330, 100],
    ]),
  ],
  [
    '#c3cfdf',
    W([
      [70, 0],
      [78, -30],
      [92, 2],
    ]),
  ],
];

const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900" preserveAspectRatio="xMidYMid slice">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040815"/><stop offset=".55" stop-color="#0b1a3d"/><stop offset="1" stop-color="#16305e"/></linearGradient>
  <linearGradient id="aur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2bffa8" stop-opacity="0"/><stop offset=".3" stop-color="#2bffa8"/><stop offset=".65" stop-color="#33d6ff"/><stop offset="1" stop-color="#8f6bff" stop-opacity="0"/></linearGradient>
  <linearGradient id="aur2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f6bff" stop-opacity=".0"/><stop offset=".5" stop-color="#33d6ff" stop-opacity=".55"/><stop offset="1" stop-color="#2bffa8" stop-opacity="0"/></linearGradient>
  <linearGradient id="snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef4fb"/><stop offset="1" stop-color="#9fb6d6"/></linearGradient>
  <filter id="blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="28"/></filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<rect width="1600" height="900" fill="url(#sky)"/>
<g fill="#e6f2ff">${stars}</g>
<g filter="url(#blur)" opacity=".75">
  <path d="M-50,300 C250,120 520,330 820,190 S1320,60 1650,210 L1650,330 C1320,200 1100,400 820,320 S300,280 -50,420Z" fill="url(#aur)"/>
  <path d="M200,140 C480,40 760,220 1040,120 S1450,40 1650,110 L1650,170 C1420,120 1200,260 980,200 S500,120 200,220Z" fill="url(#aur)" opacity=".6"/>
  <path d="M900,40 L960,40 L1010,360 L930,360Z M1120,30 L1170,30 L1220,330 L1150,330Z M700,80 L740,80 L800,380 L720,380Z" fill="url(#aur2)"/>
</g>
<circle cx="1420" cy="130" r="34" fill="#f2f6ff" opacity=".9"/><circle cx="1420" cy="130" r="70" fill="#cfe2ff" opacity=".08"/>
<g>
  <polygon points="0,700 120,520 210,600 330,470 470,640 0,700" fill="#2a3f6f"/>
  <polygon points="330,470 300,520 345,510 372,535 395,520" fill="#e8f0fb"/>
  <polygon points="380,700 620,430 800,640 960,500 1120,680 380,700" fill="#30487c"/>
  <polygon points="620,430 585,480 625,470 655,500 680,470" fill="#eef4fc"/>
  <polygon points="960,500 935,535 965,528 990,548" fill="#eef4fc"/>
  <polygon points="1000,700 1260,460 1440,620 1600,520 1600,720" fill="#2a3f6f"/>
  <polygon points="1260,460 1225,505 1262,497 1292,520 1312,500" fill="#e8f0fb"/>
</g>
<rect y="600" width="1600" height="300" fill="#16305e" opacity=".35" filter="url(#soft)"/>
<polygon points="0,900 0,830 300,800 600,792 850,772 1000,760 1205,754 1400,772 1600,806 1600,900" fill="url(#snow)"/>
<polygon points="600,792 850,772 1000,760 900,800 700,812" fill="#ffffff" opacity=".55"/>
<polygon points="1205,754 1400,772 1600,806 1450,800 1300,782" fill="#c9d8ec" opacity=".6"/>
<g transform="translate(1010 470) scale(1.3)">
  ${farLegs.map((p) => `<polygon points="${p}" fill="#8193ae"/>`).join('')}
  <polygon points="${wolfOutline}" fill="#dde6f0"/>
  ${facets.map(([c, p]) => `<polygon points="${p}" fill="${c}"/>`).join('')}
  <circle cx="52" cy="22" r="3.2" fill="#6ff2ff"/>
  <circle cx="2" cy="40" r="5" fill="#141b2b"/>
  <g filter="url(#soft)" fill="#ffffff"><ellipse cx="-30" cy="44" rx="22" ry="10" opacity=".35"/><ellipse cx="-62" cy="34" rx="18" ry="12" opacity=".2"/></g>
</g>
</svg>
`;

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="#060b1a"/>
<path d="M10 9l11 14h22l11-14-3 22-8 8-3 14H24l-3-14-8-8z" fill="#e6eef8"/>
<path d="M21 23h22l-4 8H25z" fill="#b9c8dc"/>
<circle cx="26" cy="33" r="2.6" fill="#48ffb6"/><circle cx="38" cy="33" r="2.6" fill="#48ffb6"/>
<path d="M29 45h6l-3 4z" fill="#141b2b"/>
</svg>
`;

if (!only || only === 'svg') {
  writeFileSync(pub('hero-fallback.svg'), heroSvg);
  writeFileSync(pub('favicon.svg'), faviconSvg);
  console.log('SVG assets written');
}

if (!only || only === 'png' || only === 'resume') {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  if (!only || only === 'png') {
    for (const [file, size] of [
      ['favicon-32.png', 32],
      ['apple-touch-icon.png', 180],
      ['icon-192.png', 192],
      ['icon-512.png', 512],
    ]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        `<style>html,body{margin:0;background:#060b1a}svg{display:block;width:${size}px;height:${size}px}</style>${faviconSvg}`,
      );
      await page.screenshot({ path: pub(file), omitBackground: false });
    }
    await page.setViewportSize({ width: 1200, height: 630 });
    const p = content.person;
    await page.setContent(`<!doctype html><style>
      body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;font-family:'Segoe UI',system-ui,sans-serif;color:#edf4fc}
      .bg{position:absolute;inset:0}.bg svg{width:100%;height:100%}
      .veil{position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,11,26,.92) 0%,rgba(6,11,26,.55) 55%,transparent 85%)}
      .t{position:absolute;left:72px;top:150px;max-width:640px}
      .k{font:600 20px/1 ui-monospace,Consolas,monospace;letter-spacing:.2em;text-transform:uppercase;color:#48ffb6}
      h1{font-size:76px;line-height:1;margin:22px 0 18px;letter-spacing:-.02em}
      .r{font-size:30px;font-weight:600;background:linear-gradient(100deg,#48ffb6,#66e3ff 55%,#b29cff);-webkit-background-clip:text;color:transparent}
      .m{margin-top:28px;font-size:22px;color:#b2c2da}</style>
      <div class="bg">${heroSvg}</div><div class="veil"></div>
      <div class="t"><div class="k">Portfolio</div><h1>${p.name}</h1><div class="r">${p.title}</div>
      <div class="m">.NET · Angular · Azure · AWS · AI SDLC</div></div>`);
    await page.screenshot({ path: pub('og-image.jpg'), type: 'jpeg', quality: 84 });
    console.log('PNG assets written');
  }

  if (!only || only === 'resume') {
    const c = content;
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    const mon = (ym) =>
      ym ? new Date(`${ym}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Present';
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      @page{size:A4;margin:16mm 15mm}body{font:10.5pt/1.45 'Segoe UI',Calibri,Arial,sans-serif;color:#111}
      h1{font-size:22pt;margin:0}h2{font-size:11.5pt;text-transform:uppercase;letter-spacing:.08em;border-bottom:1.5px solid #0a6f8f;color:#0a4f66;margin:14px 0 6px;padding-bottom:2px}
      .t{font-weight:600;color:#0a4f66;margin:2px 0 4px}.c{color:#444;font-size:9.5pt}
      h3{font-size:10.5pt;margin:8px 0 1px}ul{margin:2px 0 4px;padding-left:16px}li{margin:1px 0}.m{color:#555;font-size:9.5pt}
      .two{columns:2;column-gap:20px}</style></head><body>
      <h1>${esc(c.person.name)}</h1><div class="t">${esc(c.person.title)}</div>
      <div class="c">${esc(c.person.location)} · ${esc(c.person.email)} · linkedin.com/in/arun-sc · github.com/Arun240454</div>
      <h2>Profile</h2>${c.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      <h2>Experience</h2>${c.experience
        .map(
          (
            e,
          ) => `<h3>${esc(e.role)} — ${esc(e.company)}</h3><div class="m">${esc(e.clientRole ?? '')}${e.clientRole ? ' · ' : ''}${mon(e.start)} – ${mon(e.end)} · ${esc(e.location)}</div>
          <ul>${e.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`,
        )
        .join('')}
      <h2>Skills</h2><ul>${c.skills.groups.map((g) => `<li><b>${esc(g.label)}:</b> ${g.skills.map((x) => esc(x.name)).join(', ')}</li>`).join('')}</ul>
      <h2>Selected projects</h2><ul>${c.projects.map((p) => `<li><b>${esc(p.title)}:</b> ${esc(p.summary)} ${esc(p.outcome.replace(/TODO:.*$/, ''))}</li>`).join('')}</ul>
      <h2>Certifications</h2><ul class="two">${c.certifications.map((x) => `<li>${esc(x.name)}${x.expires ? ` (valid until ${esc(x.expires)})` : ''}</li>`).join('')}</ul>
      <h2>Education</h2><ul>${c.education.map((e) => `<li>${esc(e.degree)}, ${esc(e.school)} · ${esc(e.years)}</li>`).join('')}</ul>
      </body></html>`;
    mkdirSync(pub('resume'), { recursive: true });
    await page.setContent(html);
    await page.pdf({ path: pub(`resume/${c.person.resumeFileName}`), format: 'A4', printBackground: true });
    console.log('Resume PDF written');
  }
  await browser.close();
}
