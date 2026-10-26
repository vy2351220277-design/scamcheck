import type { AiAnalysis } from '../api';

export function normalizeAiAnalysis(value: unknown): AiAnalysis | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const confidence = typeof input.confidence === 'number' && Number.isFinite(input.confidence)
    ? Math.min(100, Math.max(0, input.confidence))
    : 0;

  return {
    scamType: typeof input.scamType === 'string' && input.scamType.trim()
      ? input.scamType
      : 'OTHER',
    reasons: Array.isArray(input.reasons)
      ? input.reasons.filter((reason): reason is string => typeof reason === 'string' && reason.trim().length > 0)
      : [],
    evidenceSnippets: Array.isArray(input.evidenceSnippets)
      ? input.evidenceSnippets.filter((snippet): snippet is string => typeof snippet === 'string' && snippet.trim().length > 0)
      : [],
    confidence,
  };
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}
