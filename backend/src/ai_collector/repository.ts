import { AiDataStatus, AiScore, EntityType, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { ScoredSignal } from './types';

export function isPersistableSignal(signal: ScoredSignal) {
  const analysisReasons = signal.aiAnalysis?.reasons || [];
  const evidenceSnippets = signal.aiAnalysis?.evidenceSnippets || [];
  return signal.classification === 'RELEVANT'
    && signal.aiScore !== AiScore.LOW
    && (signal.aiAnalysis?.confidence || 0) >= 60
    && (signal.reasons.length > 0 || analysisReasons.length > 0)
    && evidenceSnippets.length > 0;
}

function mergeText(existing: string, incoming: string) {
  const base = existing.length > 1000 ? '' : existing;
  const parts = new Set(
    `${base}\n\n---\n\n${incoming}`
      .split(/\n\n---\n\n/g)
      .map((part) => part.trim())
      .filter(Boolean)
  );
  const merged = Array.from(parts).join('\n\n---\n\n');
  if (merged.length <= 1000) return merged;
  const boundary = merged.slice(0, 1001).lastIndexOf(' ');
  return merged.slice(0, boundary > 0 ? boundary : 1000).trim();
}

function mergeCsv(existing: string | null, incoming?: string | null) {
  const values = new Set([...(existing || '').split(','), ...(incoming || '').split(',')]
    .map((item) => item.trim())
    .filter(Boolean));
  return Array.from(values).join(', ') || null;
}

function higherScore(current: AiScore, incoming: AiScore) {
  const rank = { LOW: 1, MEDIUM: 2, HIGH: 3 };
  return rank[incoming] > rank[current] ? incoming : current;
}

function toPrismaJson(value: unknown) {
  return value == null ? Prisma.JsonNull : value as Prisma.InputJsonValue;
}

export class AiCollectorRepository {
  async savePending(signals: ScoredSignal[]) {
    let savedCount = 0;
    let duplicateCount = 0;

    for (const signal of signals.filter(isPersistableSignal)) {
      const approved = await prisma.aiCollectedData.findFirst({
        where: {
          type: signal.type as EntityType,
          value: signal.value,
          status: AiDataStatus.APPROVED,
        },
        orderBy: { collectedAt: 'desc' },
      });

      // APPROVED data is an immutable moderation decision. A later collector
      // observation counts as a duplicate but must not rewrite reviewed scam
      // content, sources, scores, or analysis.
      if (approved) {
        duplicateCount += 1;
        continue;
      }

      const existing = await prisma.aiCollectedData.findFirst({
        where: {
          type: signal.type as EntityType,
          value: signal.value,
          status: AiDataStatus.PENDING,
        },
        orderBy: { collectedAt: 'desc' },
      });

      if (existing) {
        duplicateCount += 1;
        await prisma.aiCollectedData.update({
          where: { id: existing.id },
          data: {
            content: mergeText(existing.content, signal.content),
            source: mergeCsv(existing.source, signal.source) || existing.source,
            sourceUrl: mergeCsv(existing.sourceUrl, signal.sourceUrl),
            aiScore: higherScore(existing.aiScore, signal.aiScore),
            aiAnalysis: toPrismaJson(signal.aiAnalysis || existing.aiAnalysis),
            collectedAt: signal.collectedAt,
          },
        });
        continue;
      }

      await prisma.aiCollectedData.create({
        data: {
          type: signal.type,
          value: signal.value,
          content: signal.content,
          source: signal.source,
          sourceUrl: signal.sourceUrl || null,
          aiScore: signal.aiScore,
          aiAnalysis: toPrismaJson(signal.aiAnalysis),
          status: AiDataStatus.PENDING,
          collectedAt: signal.collectedAt,
        },
      });
      savedCount += 1;
    }

    const pendingCount = await prisma.aiCollectedData.count({
      where: { status: AiDataStatus.PENDING },
    });

    return { savedCount, duplicateCount, pendingCount };
  }
}
