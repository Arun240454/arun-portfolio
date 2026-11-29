/** Validates src/content.json and lists every remaining placeholder. Exit code 1 if content is invalid. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ContentError, findPlaceholders, validateContent } from '../src/lib/content';

const raw: unknown = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/content.json'), 'utf8'));
try {
  validateContent(raw);
  console.log('✔ content.json is valid');
} catch (e) {
  console.error(e instanceof ContentError ? e.message : e);
  process.exit(1);
}
const todo = findPlaceholders(raw);
if (todo.length) {
  console.log(`\n⚠ ${todo.length} placeholder(s) to replace before launch:`);
  todo.forEach((p) => console.log(`  • ${p}`));
} else console.log('✔ no placeholders left');
