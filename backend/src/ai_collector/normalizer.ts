import { EntityType } from '@prisma/client';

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

export function normalizeValue(type: EntityType, value: string) {
  if (type === EntityType.PHONE) return normalizePhone(value);
  if (type === EntityType.EMAIL) return normalizeEmail(value);
  return normalizeBank(value);
}
