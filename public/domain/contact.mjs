export const CONTACT_EMAIL_MAX_LENGTH = 254;

export function normalizeContactEmail(value) {
  if (typeof value !== 'string') return null;
  const address = value.trim();
  if (!address || address.length > CONTACT_EMAIL_MAX_LENGTH) return null;

  const parts = address.split('@');
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (local.length > 64 || !/^[a-z\d!#$%&'*+/=?^_{|}~.-]+$/i.test(local)
      || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;

  const labels = domain.split('.');
  if (labels.length < 2 || labels.some(label => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label))) return null;
  return local + '@' + domain.toLowerCase();
}
