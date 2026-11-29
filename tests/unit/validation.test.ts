import { describe, expect, it } from 'vitest';
import { buildMailto, isValidEmail, LIMITS, validateContact } from '../../src/lib/validation';

const ok = { name: 'Ada Lovelace', email: 'ada@example.com', message: 'Hello, I would like to talk about a project.' };

describe('validateContact', () => {
  it('accepts a valid message', () => {
    const r = validateContact(ok);
    expect(r.valid).toBe(true);
    expect(r.spam).toBe(false);
    expect(r.errors).toEqual({});
  });

  it('normalizes whitespace and email case', () => {
    const r = validateContact({ name: '  Ada   Lovelace ', email: ' ADA@Example.COM ', message: '  ' + ok.message + '  ' });
    expect(r.data.name).toBe('Ada Lovelace');
    expect(r.data.email).toBe('ada@example.com');
    expect(r.data.message).toBe(ok.message);
  });

  it('requires every field', () => {
    const r = validateContact({ name: ' ', email: '', message: '' });
    expect(r.valid).toBe(false);
    expect(Object.keys(r.errors).sort()).toEqual(['email', 'message', 'name']);
  });

  it('enforces message length bounds', () => {
    expect(validateContact({ ...ok, message: 'short' }).errors.message).toMatch(/at least 10/);
    expect(validateContact({ ...ok, message: 'x'.repeat(LIMITS.messageMax + 1) }).errors.message).toMatch(/or fewer/);
  });

  it('enforces name length', () => {
    expect(validateContact({ ...ok, name: 'n'.repeat(101) }).errors.name).toBeDefined();
  });

  it('flags the honeypot as spam without reporting field errors', () => {
    const r = validateContact({ ...ok, company: 'Spam Inc' });
    expect(r.valid).toBe(true);
    expect(r.spam).toBe(true);
  });
});

describe('isValidEmail', () => {
  it.each(['a@b.co', 'first.last+tag@sub.example.org', 'x_y@domain.io'])('accepts %s', (e) => expect(isValidEmail(e)).toBe(true));
  it.each(['plain', 'a@b', '@b.com', 'a b@c.com', 'a@b.c', '<script>@x.com', 'a@b,com'])('rejects %s', (e) =>
    expect(isValidEmail(e)).toBe(false),
  );
  it('rejects overly long addresses', () => expect(isValidEmail(`${'a'.repeat(250)}@b.com`)).toBe(false));
});

describe('buildMailto', () => {
  it('encodes subject and body', () => {
    const url = buildMailto('me@example.com', { name: 'Ada & Co', email: 'ada@example.com', message: 'Hi?\nThanks' });
    expect(url.startsWith('mailto:me@example.com?subject=')).toBe(true);
    expect(url).toContain(encodeURIComponent('Portfolio enquiry from Ada & Co'));
    expect(url).toContain(encodeURIComponent('Hi?\nThanks'));
    expect(url).not.toContain(' ');
  });
});
