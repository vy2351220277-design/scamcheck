import { AiDataStatus, AiScore, EntityType, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { ScoredSignal } from './types';
import { createArticleKey, createContentHash, createEntityKey } from './normalizer';

export function isPersistableSignal(signal: ScoredSignal) {
  const analysisReasons = signal.aiAnalysis?.reasons || [];
  const evidenceSnippets = signal.aiAnalysis?.evidenceSnippets || [];
  return signal.classification === 'RELEVANT'
    && signal.aiScore !== AiScore.LOW
    && (signal.aiAnalysis?.confidence || 0) >= 50
    && (signal.reasons.length > 0 || analysisReasons.length > 0)
    && evidenceSnippets.length > 0;
}

function mergeText(existing: string, incoming: string) {
  const parts = new Set(
    `${existing}\n\n---\n\n${incoming}`
      .split(/\n\n---\n\n/g)
      .map((part) => part.trim())
      .filter(Boolean)
  );
  const merged = Array.from(parts).join('\n\n---\n\n');
  if (merged.length <= 20000) return merged;
  const boundary = merged.slice(0, 20001).lastIndexOf(' ');
  return merged.slice(0, boundary > 0 ? boundary : 20000).trim();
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
    let errorCount = 0;
    const failedSourceUrls = new Set<string>();

    for (const signal of signals.filter(isPersistableSignal)) {
      const dedupeKey = createEntityKey(signal.type as EntityType, signal.value);
      const sourceUrl = signal.sourceUrl || null;
      let outcome: 'saved' | 'duplicate' | undefined;

      for (let attempt = 0; attempt < 2 && !outcome; attempt += 1) {
        try {
          outcome = await prisma.$transaction(async (transaction) => {
            const existing = await transaction.aiCollectedData.findUnique({ where: { dedupeKey } });
            if (existing) {
              const reviewed = existing.status !== AiDataStatus.PENDING;
              const content = reviewed ? existing.content : mergeText(existing.content, signal.content);
              await transaction.aiCollectedData.update({
                where: { id: existing.id },
                data: {
                  source: mergeCsv(existing.source, signal.source) || existing.source,
                  sourceUrl: mergeCsv(existing.sourceUrl, sourceUrl),
                  lastSeenAt: signal.collectedAt,
                  occurrenceCount: { increment: 1 },
                  ...(reviewed ? {} : {
                    content,
                    contentHash: createContentHash(content),
                    aiScore: higherScore(existing.aiScore, signal.aiScore),
                    aiAnalysis: toPrismaJson(signal.aiAnalysis || existing.aiAnalysis),
                    collectedAt: signal.collectedAt,
                  }),
                },
              });
              return 'duplicate';
            }

            await transaction.aiCollectedData.create({
              data: {
                type: signal.type,
                value: signal.value,
                dedupeKey,
                contentHash: createContentHash(signal.content),
                content: signal.content,
                source: signal.source,
                sourceUrl,
                aiScore: signal.aiScore,
                aiAnalysis: toPrismaJson(signal.aiAnalysis),
                status: AiDataStatus.PENDING,
                collectedAt: signal.collectedAt,
                lastSeenAt: signal.collectedAt,
              },
            });
            return 'saved';
          });
        } catch (error) {
          const isUniqueRace = error instanceof Prisma.PrismaClientKnownRequestError
            && (error.code === 'P2002' || error.code === 'P2034');
          if (isUniqueRace && attempt === 0) continue;

          errorCount += 1;
          if (sourceUrl) failedSourceUrls.add(sourceUrl);
          const message = error instanceof Error ? error.message : 'Unknown persistence error';
          console.error(`[AI Collector] RECORD_SAVE_FAILED type=${signal.type} key=${dedupeKey.slice(0, 12)} source=${signal.source}`, message);
        }
      }

      if (outcome === 'saved') savedCount += 1;
      if (outcome === 'duplicate') duplicateCount += 1;
    }

    const pendingCount = await prisma.aiCollectedData.count({
      where: { status: AiDataStatus.PENDING },
    });

    return { savedCount, duplicateCount, errorCount, failedSourceUrls: Array.from(failedSourceUrls), pendingCount };
  }

  async isArticleProcessed(url: string) {
    const article = await prisma.aiCollectedArticle.findUnique({ where: { urlKey: createArticleKey(url) } });
    return Boolean(article);
  }

  async markArticlesProcessed(items: Array<{ sourceUrl?: string | null; source: string }>, failedSourceUrls: string[]) {
    const failedUrls = new Set(failedSourceUrls);
    const articles = new Map<string, { url: string; source: string }>();
    for (const item of items) {
      const url = item.sourceUrl;
      if (!url || failedUrls.has(url)) continue;
      articles.set(createArticleKey(url), { url, source: item.source });
    }
    if (!articles.size) return;

    await prisma.aiCollectedArticle.createMany({
      data: Array.from(articles.entries()).map(([urlKey, article]) => ({ urlKey, ...article })),
      skipDuplicates: true,
    });
    await Promise.all(Array.from(articles.entries()).map(([urlKey]) =>
      prisma.aiCollectedArticle.update({
        where: { urlKey },
        data: { lastSeenAt: new Date() },
      })
    ));
  }
}
