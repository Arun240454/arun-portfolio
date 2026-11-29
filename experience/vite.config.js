import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { validateContent } from '../src/lib/content.ts';
import { renderBody, renderHead } from './src/content/render.js';

const root = import.meta.dirname;
// Single source of truth: the main portfolio's content file.
const CONTENT = resolve(root, '../src/content.json');
const base = process.env.BASE_PATH ?? '/';

/** Renders content.json into the HTML at build/dev time (real text for SEO, accessibility and speed). */
function portfolioContent() {
  return {
    name: 'portfolio-content',
    configureServer(server) {
      server.watcher.add(CONTENT);
      server.watcher.on('change', (f) => f === CONTENT && server.ws.send({ type: 'full-reload' }));
    },
    transformIndexHtml(html) {
      const content = validateContent(JSON.parse(readFileSync(CONTENT, 'utf8')));
      return html.replace('<!--head-->', renderHead(content)).replace('<!--body-->', renderBody(content, { base }));
    },
  };
}

// Static build: `base` can be overridden for GitHub Pages project sites, e.g. BASE_PATH=/repo/ npm run build
export default defineConfig({
  base,
  plugins: [portfolioContent()],
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js + loaders + post-processing is ~750 KB min / ~195 KB gzip — within the 300 KB gzip budget for initial JS.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Keep three.js and the motion libs in their own long-cacheable chunks.
        manualChunks: (id) => {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) return 'motion';
        },
      },
    },
  },
  // Shared helpers and content live one level up (the main portfolio project), so allow serving from there.
  // Bind IPv4 explicitly: on Windows 'localhost' may resolve to ::1 only, which some browsers can't reach.
  server: { host: '127.0.0.1', port: 5180, strictPort: true, fs: { allow: [resolve(root, '..')] } },
  preview: { host: '127.0.0.1', port: 4180, strictPort: true },
});
