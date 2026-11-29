import type { Content } from './types';

export class ContentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid content.json:\n - ${problems.join('\n - ')}`);
    this.name = 'ContentError';
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const SLUG = /^[a-z0-9-]+$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function requireStr(o: Obj, key: string, path: string, problems: string[], allowEmpty = false): void {
  const v = o[key];
  if (!isStr(v) || (!allowEmpty && v.trim() === '')) {
    problems.push(`${path}.${key} must be a ${allowEmpty ? '' : 'non-empty '}string`);
  }
}

function requireArr(o: Obj, key: string, path: string, problems: string[], min = 1): unknown[] {
  const v = o[key];
  if (!Array.isArray(v) || v.length < min) {
    problems.push(`${path}.${key} must be an array with at least ${min} item(s)`);
    return [];
  }
  return v;
}

/**
 * Validates the shape of content.json and returns it typed.
 * Throws ContentError listing every problem found (not just the first).
 */
export function validateContent(raw: unknown): Content {
  const p: string[] = [];
  if (!isObj(raw)) throw new ContentError(['root must be an object']);

  const site = raw.site;
  if (!isObj(site)) p.push('site is required');
  else {
    for (const k of ['url', 'lang', 'title', 'description', 'ogImage', 'themeColor']) requireStr(site, k, 'site', p);
    if (isStr(site.url) && !/^https?:\/\/[^/]+$/.test(site.url))
      p.push('site.url must be an origin like https://example.com (no trailing slash)');
  }

  const person = raw.person;
  if (!isObj(person)) p.push('person is required');
  else {
    for (const k of ['name', 'title', 'tagline', 'email', 'resume']) requireStr(person, k, 'person', p);
    if (isStr(person.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) p.push('person.email is not a valid email');
    requireArr(person, 'links', 'person', p).forEach((l, i) => {
      if (!isObj(l) || !isStr(l.url) || !isStr(l.label)) p.push(`person.links[${i}] needs label and url`);
      else if (!/^(https:\/\/|mailto:)/.test(l.url)) p.push(`person.links[${i}].url must be https:// or mailto:`);
    });
  }

  const nav = requireArr(raw, 'nav', 'root', p);
  const navIds = new Set<string>();
  nav.forEach((n, i) => {
    if (!isObj(n) || !isStr(n.id) || !isStr(n.label)) p.push(`nav[${i}] needs id and label`);
    else {
      if (!SLUG.test(n.id)) p.push(`nav[${i}].id must be a lowercase slug`);
      navIds.add(n.id);
    }
  });

  const about = raw.about;
  if (!isObj(about)) p.push('about is required');
  else {
    requireStr(about, 'heading', 'about', p);
    requireArr(about, 'paragraphs', 'about', p);
  }

  requireArr(raw, 'experience', 'root', p).forEach((e, i) => {
    const path = `experience[${i}]`;
    if (!isObj(e)) return p.push(`${path} must be an object`);
    for (const k of ['role', 'company']) requireStr(e, k, path, p);
    if (!isStr(e.start) || !MONTH.test(e.start)) p.push(`${path}.start must be YYYY-MM`);
    if (e.end !== null && (!isStr(e.end) || !MONTH.test(e.end))) p.push(`${path}.end must be YYYY-MM or null`);
    if (isStr(e.start) && isStr(e.end) && e.end < e.start) p.push(`${path}.end is before start`);
    requireArr(e, 'highlights', path, p);
  });

  const skills = raw.skills;
  if (!isObj(skills)) p.push('skills is required');
  else {
    const groups = requireArr(skills, 'groups', 'skills', p);
    const ids = new Set<string>();
    groups.forEach((g, i) => {
      const path = `skills.groups[${i}]`;
      if (!isObj(g)) return p.push(`${path} must be an object`);
      requireStr(g, 'id', path, p);
      requireStr(g, 'label', path, p);
      if (isStr(g.id)) {
        if (ids.has(g.id)) p.push(`${path}.id "${g.id}" is duplicated`);
        ids.add(g.id);
      }
      requireArr(g, 'skills', path, p).forEach((s, j) => {
        if (!isObj(s) || !isStr(s.name)) return p.push(`${path}.skills[${j}] needs a name`);
        if (typeof s.level !== 'number' || s.level < 1 || s.level > 5) p.push(`${path}.skills[${j}].level must be 1–5`);
      });
    });
  }

  const projIds = new Set<string>();
  requireArr(raw, 'projects', 'root', p).forEach((pr, i) => {
    const path = `projects[${i}]`;
    if (!isObj(pr)) return p.push(`${path} must be an object`);
    for (const k of ['id', 'title', 'summary', 'problem', 'outcome']) requireStr(pr, k, path, p);
    if (isStr(pr.id)) {
      if (!SLUG.test(pr.id)) p.push(`${path}.id must be a lowercase slug`);
      if (projIds.has(pr.id)) p.push(`${path}.id "${pr.id}" is duplicated`);
      projIds.add(pr.id);
    }
    const arch = pr.architecture;
    if (!isObj(arch)) p.push(`${path}.architecture is required`);
    else requireArr(arch, 'nodes', `${path}.architecture`, p, 2);
    requireArr(pr, 'stack', path, p);
  });

  requireArr(raw, 'certifications', 'root', p).forEach((c, i) => {
    if (!isObj(c) || !isStr(c.name) || !isStr(c.issuer)) p.push(`certifications[${i}] needs name and issuer`);
    else if (isStr(c.url) && c.url !== '' && !c.url.startsWith('https://')) p.push(`certifications[${i}].url must be https://`);
  });

  const contact = raw.contact;
  if (!isObj(contact) || !isObj(contact.form)) p.push('contact.form is required');
  else {
    const form = contact.form;
    if (!['web3forms', 'formspree'].includes(String(form.provider))) p.push('contact.form.provider must be web3forms or formspree');
    requireStr(form, 'endpoint', 'contact.form', p);
  }

  if (p.length) throw new ContentError(p);
  return raw as unknown as Content;
}

/** Lists every placeholder value (strings containing "TODO" or objects flagged placeholder: true). */
export function findPlaceholders(value: unknown, path = ''): string[] {
  const out: string[] = [];
  if (isStr(value)) {
    if (/\bTODO\b/.test(value)) out.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => out.push(...findPlaceholders(v, `${path}[${i}]`)));
  } else if (isObj(value)) {
    if (value.placeholder === true) out.push(`${path} (placeholder: true)`);
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('_')) continue; // notes for the editor
      out.push(...findPlaceholders(v, path ? `${path}.${k}` : k));
    }
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${y}`;
}

export function formatRange(start: string, end: string | null): string {
  return `${formatMonth(start)} – ${end ? formatMonth(end) : 'Present'}`;
}

/** Whole-month duration, e.g. "1 yr 8 mos". `now` is injectable for tests. */
export function formatDuration(start: string, end: string | null, now = new Date()): string {
  const [sy, sm] = start.split('-').map(Number) as [number, number];
  const [ey, em] = end ? (end.split('-').map(Number) as [number, number]) : [now.getFullYear(), now.getMonth() + 1];
  const months = Math.max(1, (ey - sy) * 12 + (em - sm) + 1);
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts: string[] = [];
  if (y) parts.push(`${y} yr${y > 1 ? 's' : ''}`);
  if (m) parts.push(`${m} mo${m > 1 ? 's' : ''}`);
  return parts.join(' ');
}

/** True when the configured form provider still has placeholder credentials. */
export function isFormConfigured(form: Content['contact']['form']): boolean {
  if (/TODO/.test(form.endpoint)) return false;
  if (form.provider === 'web3forms') return form.accessKey.trim() !== '' && !/TODO/.test(form.accessKey);
  return /^https:\/\/formspree\.io\/f\/[A-Za-z0-9]+$/.test(form.endpoint);
}
