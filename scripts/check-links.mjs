/**
 * Broken-link check over the built site. Internal links/assets/anchors are always checked.
 * Pass --external to also check outbound links (LinkedIn is skipped: it returns 999 to bots).
 */
import { LinkChecker } from 'linkinator';
import { readFileSync } from 'node:fs';

const external = process.argv.includes('--external');
const checker = new LinkChecker();
const broken = [];
let count = 0;
checker.on('link', (r) => {
  count++;
  if (r.state === 'BROKEN') broken.push(r);
});

await checker.check({
  serverRoot: 'dist',
  path: ['index.html', '404.html'],
  recurse: true,
  checkFragments: true,
  linksToSkip: external ? ['linkedin\\.com', '^mailto:', 'TODO-your-domain'] : ['^https?://(?!localhost|127\\.0\\.0\\.1)', '^mailto:'],
});

// Every in-page #fragment link must point at an element id that exists.
const html = readFileSync('dist/index.html', 'utf8');
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
for (const m of html.matchAll(/href="#([^"]*)"/g)) {
  if (m[1] && !ids.has(m[1])) broken.push({ url: `#${m[1]}`, status: 'missing anchor', parent: 'index.html' });
}

if (broken.length) {
  console.error(`✖ ${broken.length} broken link(s):`);
  for (const b of broken) console.error(`  ${b.status} ${b.url}  (from ${b.parent})`);
  process.exit(1);
}
console.log(`✔ ${count} links checked, none broken${external ? ' (including external)' : ' (internal only; use --external for outbound)'}`);
