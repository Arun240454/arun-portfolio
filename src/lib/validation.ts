export interface ContactInput {
  name: string;
  email: string;
  message: string;
  /** Honeypot — real users never fill this in. */
  company?: string;
}

export type ContactErrors = Partial<Record<'name' | 'email' | 'message', string>>;

export interface ValidationResult {
  valid: boolean;
  spam: boolean;
  errors: ContactErrors;
  data: ContactInput;
}

export const LIMITS = { nameMax: 100, emailMax: 254, messageMin: 10, messageMax: 5000 } as const;

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

export function isValidEmail(email: string): boolean {
  return email.length <= LIMITS.emailMax && EMAIL.test(email);
}

/** Normalizes and validates contact form input. Pure — safe to unit test without a DOM. */
export function validateContact(input: ContactInput): ValidationResult {
  const data: ContactInput = {
    name: input.name.trim().replace(/\s+/g, ' '),
    email: input.email.trim().toLowerCase(),
    message: input.message.trim(),
    company: (input.company ?? '').trim(),
  };
  const errors: ContactErrors = {};

  if (!data.name) errors.name = 'Please enter your name.';
  else if (data.name.length > LIMITS.nameMax) errors.name = `Name must be ${LIMITS.nameMax} characters or fewer.`;

  if (!data.email) errors.email = 'Please enter your email address.';
  else if (!isValidEmail(data.email)) errors.email = 'Please enter a valid email address, like name@example.com.';

  if (!data.message) errors.message = 'Please enter a message.';
  else if (data.message.length < LIMITS.messageMin) errors.message = `Message must be at least ${LIMITS.messageMin} characters.`;
  else if (data.message.length > LIMITS.messageMax) errors.message = `Message must be ${LIMITS.messageMax} characters or fewer.`;

  const spam = data.company !== '';
  return { valid: Object.keys(errors).length === 0, spam, errors, data };
}

/** Builds a mailto: URL used when no form provider is configured or the request fails. */
export function buildMailto(to: string, data: ContactInput): string {
  const subject = `Portfolio enquiry from ${data.name}`;
  const body = `${data.message}\n\n— ${data.name} (${data.email})`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
