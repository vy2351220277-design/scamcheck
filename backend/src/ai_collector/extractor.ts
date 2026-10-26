import { EntityType } from '@prisma/client';
import { CollectedItem, ExtractedSignal } from './types';
import { normalizeValue } from './normalizer';

const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const phoneRegex = /(?:\+?84|0)(?:[\s().-]?\d){8,10}/g;
const bankContextRegex = /(?:stk|so tai khoan|so tk|tai khoan|account|bank)[^\d]{0,30}(\d(?:[\s.-]?\d){7,18})/gi;

function buildContext(content: string, index: number, length: number) {
  const start = Math.max(0, index - 80);
  const end = Math.min(content.length, index + length + 80);
  return content.slice(start, end).trim();
}

function isValid(type: EntityType, value: string) {
  if (type === EntityType.PHONE) return /^0\d{9}$/.test(value);
  if (type === EntityType.EMAIL) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  return /^\d{8,19}$/.test(value);
}

export function extractSignals(items: CollectedItem[]): ExtractedSignal[] {
  const signals: ExtractedSignal[] = [];

  for (const item of items) {
    const seen = new Set<string>();
    const content = item.content;

    for (const match of content.matchAll(emailRegex)) {
      const value = normalizeValue(EntityType.EMAIL, match[0]);
      const key = `${EntityType.EMAIL}:${value}`;
      if (isValid(EntityType.EMAIL, value) && !seen.has(key)) {
        seen.add(key);
        signals.push({ ...item, type: EntityType.EMAIL, value, context: buildContext(content, match.index || 0, match[0].length) });
      }
    }

    for (const match of content.matchAll(phoneRegex)) {
      const value = normalizeValue(EntityType.PHONE, match[0]);
      const key = `${EntityType.PHONE}:${value}`;
      if (isValid(EntityType.PHONE, value) && !seen.has(key)) {
        seen.add(key);
        signals.push({ ...item, type: EntityType.PHONE, value, context: buildContext(content, match.index || 0, match[0].length) });
      }
    }

    for (const match of content.matchAll(bankContextRegex)) {
      const rawValue = match[1];
      const value = normalizeValue(EntityType.BANK, rawValue);
      const key = `${EntityType.BANK}:${value}`;
      if (isValid(EntityType.BANK, value) && !seen.has(key)) {
        seen.add(key);
        signals.push({ ...item, type: EntityType.BANK, value, context: buildContext(content, match.index || 0, match[0].length) });
      }
    }
  }

  return signals;
}
