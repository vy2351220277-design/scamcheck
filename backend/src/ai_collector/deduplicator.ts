import { ClassifiedSignal } from './types';
import { createEntityKey } from './normalizer';

export function deduplicateSignals(signals: ClassifiedSignal[]) {
  const grouped = new Map<string, ClassifiedSignal & { sourceCount: number }>();
  let duplicateCount = 0;

  for (const signal of signals) {
    const key = createEntityKey(signal.type, signal.value);
    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, { ...signal, sourceCount: 1 });
      continue;
    }

    duplicateCount += 1;
    const sources = new Set(existing.source.split(', ').filter(Boolean));
    sources.add(signal.source);
    const urls = new Set([existing.sourceUrl, signal.sourceUrl].filter(Boolean) as string[]);

    grouped.set(key, {
      ...existing,
      content: Array.from(new Set([existing.content, signal.content])).join('\n\n---\n\n'),
      context: Array.from(new Set([existing.context, signal.context])).join('\n---\n'),
      source: Array.from(sources).join(', '),
      sourceUrl: Array.from(urls).join(', ') || null,
      sourceCount: existing.sourceCount + 1,
      reasons: Array.from(new Set([...existing.reasons, ...signal.reasons])),
      aiAnalysis: existing.aiAnalysis && signal.aiAnalysis
        ? {
          scamType: existing.aiAnalysis.scamType !== 'OTHER' ? existing.aiAnalysis.scamType : signal.aiAnalysis.scamType,
          reasons: Array.from(new Set([...existing.aiAnalysis.reasons, ...signal.aiAnalysis.reasons])),
          evidenceSnippets: Array.from(new Set([...existing.aiAnalysis.evidenceSnippets, ...signal.aiAnalysis.evidenceSnippets])).slice(0, 5),
          confidence: Math.max(existing.aiAnalysis.confidence, signal.aiAnalysis.confidence),
        }
        : existing.aiAnalysis || signal.aiAnalysis,
      classification: existing.classification === 'RELEVANT' || signal.classification === 'RELEVANT'
        ? 'RELEVANT'
        : existing.classification,
    });
  }

  return { signals: Array.from(grouped.values()), duplicateCount };
}
