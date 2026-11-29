import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { validateContent } from './src/lib/content';
import { cspMeta } from './src/lib/csp';
import { render404, renderHead, renderHome, renderManifest, renderRobots, renderSitemap } from './src/lib/render';

const root = import.meta.dirname;
const normalizeBase = (b: string) => `/${b.replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');
const base = normalizeBase(process.env.BASE_PATH ?? '/');

function loadContent() {
  return validateContent(JSON.parse(readFileSync(resolve(root, 'src/content.json'), 'utf8')));
}

/** Renders content.json into static HTML, injects CSP, and emits SEO files. */
function portfolioPlugin(): Plugin {
  let isBuild = false;
  return {
    name: 'snow-wolf-portfolio',
    configResolved(cfg) {
      isBuild = cfg.command === 'build';
    },
    configureServer(server) {
      server.watcher.add(resolve(root, 'src/content.json'));
      server.watcher.on('change', (file) => {
        if (file.endsWith('content.json')) server.ws.send({ type: 'full-reload' });
      });
    },
    configurePreviewServer(server) {
      // Mirror GitHub Pages / Azure SWA: unknown paths get dist/404.html with a 404 status.
      const out = () => resolve(root, server.config.build.outDir);
      // Pre-middleware: directory URLs ("/", "/portfolio/") serve their index.html.
      server.middlewares.use((req, res, next) => {
        const path = decodeURI((req.url ?? '/').split(/[?#]/)[0]!).replace(base, '/');
        const index = resolve(out(), `.${path}`, 'index.html');
        if (req.method !== 'GET' || !path.endsWith('/') || !existsSync(index)) return next();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(index));
      });
      return () => {
        server.middlewares.use((req, res, next) => {
          const file = resolve(out(), '404.html');
          if (req.method !== 'GET' || !existsSync(file)) return next();
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(readFileSync(file));
        });
      };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const content = loadContent();
        const page = ctx.filename.endsWith('404.html') ? '404' : 'home';
        const opts = { base };
        return html
          .replace('<!--app-csp-->', isBuild ? `<meta http-equiv="Content-Security-Policy" content="${cspMeta()}">` : '')
          .replace('<!--app-head-->', renderHead(content, opts, page))
          .replace('<!--app-body-->', page === 'home' ? renderHome(content, opts) : render404(content, opts))
          .replace('<html lang="en"', `<html lang="${content.site.lang}"`);
      },
    },
    generateBundle() {
      const content = loadContent();
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap(content) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: renderRobots(content) });
      this.emitFile({ type: 'asset', fileName: 'site.webmanifest', source: renderManifest(content, base) });
      const host = new URL(content.site.url).host;
      // Only emit CNAME for a real custom domain (GitHub Pages). Placeholder / github.io hosts are skipped.
      if (!/TODO|example|github\.io$/i.test(host)) this.emitFile({ type: 'asset', fileName: 'CNAME', source: `${host}\n` });
    },
  };
}

export default defineConfig({
  base,
  // Multi-page app: unknown URLs get the custom 404.html (like GitHub Pages / Azure SWA) instead of index.html.
  appType: 'mpa',
  plugins: [portfolioPlugin()],
  build: {
    target: 'es2022',
    sourcemap: true,
    cssCodeSplit: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: { main: resolve(root, 'index.html'), notfound: resolve(root, '404.html') },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) return 'motion';
        },
      },
    },
  },
  preview: { port: 4173, strictPort: true },
  server: { port: 5173 },
});
