import { describe, expect, it } from 'vitest';
import raw from '../../src/content.json';
import {
  ContentError,
  findPlaceholders,
  formatDuration,
  formatMonth,
  formatRange,
  isFormConfigured,
  validateContent,
} from '../../src/lib/content';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('content.json loading', () => {
  it('validates the shipped content', () => {
    const c = validateContent(raw);
    expect(c.person.name).toBe('Arun Singh Chauhan');
    expect(c.person.title).toBe('Solution Architect | Technical Lead');
    expect(c.person.email).toBe('arunchauhan.2404@gmail.com');
  });

  it('has links for LinkedIn, GitHub and email', () => {
    const urls = validateContent(raw).person.links.map((l) => l.url);
    expect(urls).toContain('https://www.linkedin.com/in/arun-sc/');
    expect(urls).toContain('https://github.com/Arun240454');
    expect(urls).toContain('mailto:arunchauhan.2404@gmail.com');
  });

  it('lists Hexaware as the current role since Apr 2025', () => {
    const current = validateContent(raw).experience.filter((e) => e.end === null);
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({ company: 'Hexaware Technologies', start: '2025-04' });
  });

  it('includes the Claude Certified Architect – Foundations certification', () => {
    const names = validateContent(raw).certifications.map((c) => c.name);
    expect(names).toContain('Claude Certified Architect – Foundations');
    expect(names).toContain('AWS Certified Solutions Architect – Associate');
  });

  it('has the five skill constellations', () => {
    expect(validateContent(raw).skills.groups.map((g) => g.label)).toEqual(['Architecture', 'Frontend', 'Backend', 'Data', 'Cloud']);
  });

  it('every nav item points to a section that exists in content', () => {
    const c = validateContent(raw);
    expect(c.nav.map((n) => n.id)).toEqual(['about', 'experience', 'skills', 'projects', 'certifications', 'contact']);
  });

  it('reports every problem at once for invalid content', () => {
    const bad = clone(raw) as Record<string, unknown> & { person: Record<string, unknown>; experience: Record<string, unknown>[] };
    bad.person.email = 'not-an-email';
    bad.experience[0]!.start = '2025/04';
    delete bad.projects;
    try {
      validateContent(bad);
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ContentError);
      const problems = (e as ContentError).problems;
      expect(problems.some((p) => p.includes('person.email'))).toBe(true);
      expect(problems.some((p) => p.includes('experience[0].start'))).toBe(true);
      expect(problems.some((p) => p.includes('projects'))).toBe(true);
    }
  });

  it('rejects duplicate project ids and non-https links', () => {
    const bad = clone(raw) as { projects: { id: string }[]; person: { links: { url: string }[] } };
    bad.projects[1]!.id = bad.projects[0]!.id;
    bad.person.links[0]!.url = 'http://insecure.example';
    expect(() => validateContent(bad)).toThrow(/is duplicated/);
    expect(() => validateContent(bad)).toThrow(/must be https:\/\/ or mailto/);
  });

  it('rejects a non-object root', () => {
    expect(() => validateContent(null)).toThrow(ContentError);
    expect(() => validateContent([])).toThrow(ContentError);
  });
});

describe('placeholders', () => {
  it('finds TODO strings and placeholder flags, ignoring _notes', () => {
    const found = findPlaceholders({ a: 'TODO: x', _note: 'TODO ignored', list: [{ placeholder: true, name: 'ok' }], b: 'fine' });
    expect(found).toEqual(['a', 'list[0] (placeholder: true)']);
  });

  it('flags the remaining placeholders in shipped content (site url, form key, Claude architect cert date)', () => {
    const found = findPlaceholders(raw);
    expect(found).toContain('site.url');
    expect(found).toContain('contact.form.accessKey');
    expect(found.some((f) => f.startsWith('certifications[2]'))).toBe(true);
  });
});

describe('date formatting', () => {
  it('formats months and ranges', () => {
    expect(formatMonth('2025-04')).toBe('Apr 2025');
    expect(formatRange('2023-02', '2025-02')).toBe('Feb 2023 – Feb 2025');
    expect(formatRange('2025-04', null)).toBe('Apr 2025 – Present');
  });

  it('computes inclusive durations', () => {
    expect(formatDuration('2023-02', '2025-02')).toBe('2 yrs 1 mo');
    expect(formatDuration('2022-02', '2023-01')).toBe('1 yr');
    expect(formatDuration('2025-04', null, new Date('2025-06-15'))).toBe('3 mos');
  });
});

describe('form configuration', () => {
  it('treats TODO credentials as unconfigured (mailto fallback)', () => {
    expect(isFormConfigured({ provider: 'web3forms', endpoint: 'https://api.web3forms.com/submit', accessKey: 'TODO-key' })).toBe(false);
    expect(isFormConfigured({ provider: 'web3forms', endpoint: 'https://api.web3forms.com/submit', accessKey: 'abc-123' })).toBe(true);
    expect(isFormConfigured({ provider: 'formspree', endpoint: 'https://formspree.io/f/xyzabc', accessKey: '' })).toBe(true);
    expect(isFormConfigured({ provider: 'formspree', endpoint: 'https://formspree.io/f/TODO', accessKey: '' })).toBe(false);
  });
});
