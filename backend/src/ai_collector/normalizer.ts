import { EntityType } from '@prisma/client';
import { createHash } from 'node:crypto';

export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, '');

  if (digits.startsWith('84') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }

  if (digits.startsWith('0') && digits.length === 10) {
    return digits;
  }

  return digits;
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function normalizeBank(value: string) {
  return value.replace(/\D/g, '');
}

export function normalizeUrl(value: string) {
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    url.hash = '';
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_.+|fbclid|gclid|dclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    const pathname = url.pathname.replace(/\/+$/, '') || '';
    return `${url.hostname}${pathname}${url.search}`.toLowerCase();
  } catch {
    return value.trim().toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '');
  }
}

export function normalizeSocialAccount(value: string) {
  const trimmed = value.trim();
  if (/^@?[\w.-]+$/.test(trimmed)) return trimmed.replace(/^@/, '').toLowerCase();
  try {
    const url = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    const queryId = url.searchParams.get('id');
    const account = queryId && /profile\.php$/i.test(url.pathname)
      ? queryId
      : url.pathname.split('/').filter(Boolean)[0] || '';
    return account.replace(/^@/, '').toLowerCase();
  } catch {
    return trimmed.replace(/^@/, '').replace(/\/+$/, '').toLowerCase();
  }
}

export function normalizeValue(type: EntityType, value: string) {
  if (type === EntityType.PHONE) return normalizePhone(value);
  if (type === EntityType.EMAIL) return normalizeEmail(value);
  return normalizeBank(value);
}

export function createEntityKey(type: EntityType, value: string) {
  return createHash('sha256').update(`${type}:${normalizeValue(type, value)}`).digest('hex');
}

export function createContentHash(content: string) {
  return createHash('sha256').update(content.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex');
}

export function createArticleKey(url: string) {
  return createHash('sha256').update(normalizeUrl(url)).digest('hex');
}
