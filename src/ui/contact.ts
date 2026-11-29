import { buildMailto, validateContact, type ContactErrors } from '../lib/validation';

type Field = 'name' | 'email' | 'message';
const FIELDS: Field[] = ['name', 'email', 'message'];

/** Progressive-enhancement contact form: validation, honeypot, provider POST and mailto fallback. */
export function initContact(navigate: (url: string) => void = (u) => location.assign(u)): void {
  const form = document.getElementById('contact-form') as HTMLFormElement | null;
  const status = document.getElementById('form-status');
  if (!form || !status) return;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  const input = (n: string) => form.elements.namedItem(n) as HTMLInputElement | HTMLTextAreaElement;
  const setStatus = (msg: string, kind: 'info' | 'ok' | 'error') => {
    status.textContent = msg;
    status.dataset.kind = kind;
  };
  const showErrors = (errors: ContactErrors) => {
    for (const f of FIELDS) {
      const el = input(f);
      const err = document.getElementById(`cf-${f}-error`);
      const msg = errors[f] ?? '';
      if (err) err.textContent = msg;
      if (msg) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    }
  };

  // Re-validate a field once the user leaves it, so errors clear as they fix them.
  FIELDS.forEach((f) =>
    input(f).addEventListener('blur', () => {
      if (!input(f).hasAttribute('aria-invalid')) return;
      const r = validateContact(read());
      showErrors({ [f]: r.errors[f] });
    }),
  );

  const read = () => ({
    name: input('name').value,
    email: input('email').value,
    message: input('message').value,
    company: input('company').value,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const result = validateContact(read());
    showErrors(result.errors);
    if (!result.valid) {
      const first = FIELDS.find((f) => result.errors[f]);
      if (first) input(first).focus();
      setStatus('Please fix the highlighted fields.', 'error');
      return;
    }
    if (result.spam) {
      // Pretend success so bots learn nothing.
      form.reset();
      setStatus('Thanks! Your message is on its way.', 'ok');
      return;
    }

    const mailto = buildMailto(form.dataset.mailto ?? '', result.data);
    if (form.dataset.configured !== 'true') {
      setStatus('Opening your email app…', 'info');
      navigate(mailto);
      return;
    }

    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    setStatus('Sending…', 'info');
    try {
      const payload: Record<string, string> = {
        name: result.data.name,
        email: result.data.email,
        message: result.data.message,
        subject: `Portfolio enquiry from ${result.data.name}`,
      };
      const key = (form.elements.namedItem('access_key') as HTMLInputElement | null)?.value;
      if (key) payload.access_key = key;
      const res = await fetch(form.dataset.endpoint ?? form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      form.reset();
      setStatus("Thanks! Your message is on its way — I'll reply soon.", 'ok');
    } catch {
      setStatus('', 'error');
      status.append('Sorry, the message could not be sent. ');
      const a = document.createElement('a');
      a.href = mailto;
      a.textContent = 'Email me directly instead';
      status.append(a, '.');
    } finally {
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
    }
  });
}
