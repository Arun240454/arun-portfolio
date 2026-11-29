import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import raw from '../../src/content.json';
import { layoutConstellation } from '../../src/lib/constellation';
import { validateContent } from '../../src/lib/content';
import { cspHeader, cspMeta } from '../../src/lib/csp';
import { esc, jsonForScript } from '../../src/lib/escape';
import { type personJsonLd, render404, renderHead, renderHome, renderManifest, renderRobots, renderSitemap } from '../../src/lib/render';

const c = validateContent(raw);
const opts = { base: '/', now: new Date('2026-01-15T00:00:00Z') };
const home = renderHome(c, opts);
const head = renderHead(c, opts, 'home');

describe('escaping', () => {
  it('escapes HTML special characters', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
  it('makes JSON safe inside a script element', () => {
    expect(jsonForScript({ s: '</script><b>' })).not.toContain('</script>');
  });
});

describe('home page markup', () => {
  it('renders every nav target section and a single h1', () => {
    for (const n of c.nav) expect(home).toContain(`id="${n.id}"`);
    expect(home.match(/<h1\b/g)).toHaveLength(1);
    expect(home).toContain('id="hero"');
  });

  it('renders the owner, CTAs and resume download', () => {
    expect(home).toContain('Arun Singh Chauhan');
    expect(home).toContain('View Work');
    expect(home).toMatch(/href="\/resume\/Arun-Singh-Chauhan-Resume\.pdf" download=/);
  });

  it('never renders placeholder TODO text to visitors', () => {
    expect(home).not.toMatch(/TODO/);
    expect(render404(c, opts)).not.toMatch(/TODO/);
  });

  it('has no inline style attributes or inline scripts (strict CSP)', () => {
    expect(home).not.toMatch(/\sstyle="/);
    expect(home).not.toMatch(/<script\b/);
    expect(home).not.toMatch(/\son[a-z]+="/); // no inline event handlers
  });

  it('includes the contact form with honeypot and mailto fallback when unconfigured', () => {
    expect(home).toContain('id="contact-form"');
    expect(home).toContain('name="company"');
    expect(home).toContain(`action="mailto:${c.person.email}"`);
    expect(home).toContain('data-configured="false"');
  });

  it('gives every image alt text and every external link rel=noopener', () => {
    for (const img of home.match(/<img\b[^>]*>/g) ?? []) expect(img).toMatch(/\salt="[^"]+"/);
    for (const a of home.match(/<a\b[^>]*target="_blank"[^>]*>/g) ?? []) expect(a).toContain('rel="noopener noreferrer"');
  });

  it('renders a case-study template for each project', () => {
    for (const p of c.projects) {
      expect(home).toContain(`id="project-tpl-${p.id}"`);
      expect(home).toContain(`data-open-project="${p.id}"`);
    }
  });

  it('respects a non-root base path', () => {
    const sub = renderHome(c, { base: '/portfolio/' });
    expect(sub).toContain('src="/portfolio/hero-fallback.svg"');
    expect(sub).toContain('href="/portfolio/resume/');
  });
});

describe('head / SEO', () => {
  it('includes title, description, canonical, OG and Twitter tags', () => {
    expect(head).toContain(`<title>${esc(c.site.title)}</title>`);
    expect(head).toMatch(/<meta name="description" content="[^"]{50,}">/);
    expect(head).toContain(`<link rel="canonical" href="${c.site.url}/">`);
    for (const p of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) expect(head).toContain(`property="${p}"`);
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
  });

  it('emits valid Person JSON-LD', () => {
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(head)?.[1];
    const ld = JSON.parse(json!) as ReturnType<typeof personJsonLd>;
    expect(ld['@type']).toBe('Person');
    expect(ld.name).toBe('Arun Singh Chauhan');
    expect(ld.sameAs).toEqual(['https://www.linkedin.com/in/arun-sc/', 'https://github.com/Arun240454']);
    expect(JSON.stringify(ld.hasCredential)).toContain('AWS Certified Solutions Architect');
  });

  it('marks the 404 page noindex', () => {
    expect(renderHead(c, opts, '404')).toContain('<meta name="robots" content="noindex">');
    expect(render404(c, opts)).toContain('Lost in the snow');
  });

  it('builds sitemap, robots and manifest', () => {
    expect(renderSitemap(c, opts.now)).toContain(`<loc>${c.site.url}/</loc>`);
    expect(renderSitemap(c, opts.now)).toContain('<lastmod>2026-01-15</lastmod>');
    expect(renderRobots(c)).toContain(`Sitemap: ${c.site.url}/sitemap.xml`);
    const m = JSON.parse(renderManifest(c, '/')) as { icons: unknown[]; start_url: string };
    expect(m.icons).toHaveLength(3);
    expect(m.start_url).toBe('/');
  });
});

describe('constellation layout', () => {
  const layout = layoutConstellation(c.skills.groups);
  it('places every skill inside the sky box', () => {
    for (const g of layout)
      for (const s of g.stars) {
        expect(s.x).toBeGreaterThanOrEqual(5);
        expect(s.x).toBeLessThanOrEqual(95);
        expect(s.y).toBeGreaterThanOrEqual(10);
        expect(s.y).toBeLessThanOrEqual(92);
      }
  });
  it('is deterministic and joins n stars with n-1 lines', () => {
    expect(layoutConstellation(c.skills.groups)).toEqual(layout);
    for (const g of layout) expect(g.lines).toHaveLength(g.stars.length - 1);
  });
});

describe('Content-Security-Policy', () => {
  it('never allows inline script/style or eval', () => {
    expect(cspMeta()).not.toContain('unsafe-inline');
    expect(cspMeta()).not.toMatch(/'unsafe-eval'/);
    expect(cspMeta()).toContain("object-src 'none'");
  });
  it('keeps staticwebapp.config.json in sync with src/lib/csp.ts', () => {
    const swa = JSON.parse(readFileSync(resolve(__dirname, '../../public/staticwebapp.config.json'), 'utf8')) as {
      globalHeaders: Record<string, string>;
    };
    expect(swa.globalHeaders['Content-Security-Policy']).toBe(cspHeader());
    expect(swa.globalHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(swa.globalHeaders['Strict-Transport-Security']).toMatch(/max-age=\d+/);
  });
});
