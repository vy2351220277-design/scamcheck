import { AiDataStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { classifySignals } from './classifier';
import { cleanSignalContent } from './content_extractor';
import { FacebookAdapter } from './collectors/facebook_adapter';
import { MockAdapter } from './collectors/mock_adapter';
import { ThreadsAdapter } from './collectors/threads_adapter';
import { WebsiteAdapter } from './collectors/website_adapter';
import { deduplicateSignals } from './deduplicator';
import { extractSignals } from './extractor';
import { AiCollectorRepository, isPersistableSignal } from './repository';
import { scoreSignals } from './scorer';
import { getCollectorIntervalMs, getCollectorMode, getConfiguredCollectorSource } from './config';
import { CollectedItem, CollectorAdapter, CollectorName, CollectorRunResult, CollectorRunStats, CollectorSourceResult } from './types';

function logSourceMetrics(collected: CollectedItem[], classified: ReturnType<typeof classifySignals>, uniqueSignals: ReturnType<typeof deduplicateSignals>['signals']) {
  const sourceNames = new Set(collected.map((item) => item.source));
  for (const source of sourceNames) {
    const extractedCount = classified.filter((signal) => signal.source.split(', ').includes(source)).length;
    const relevantCount = classified.filter((signal) => signal.source.split(', ').includes(source) && signal.classification === 'RELEVANT').length;
    const uniqueCount = uniqueSignals.filter((signal) => signal.source.split(', ').includes(source)).length;
    console.log(`[${source}] ITEMS EXTRACTED ${extractedCount}`);
    console.log(`[${source}] ITEMS RELEVANT ${relevantCount}`);
    console.log(`[${source}] DUPLICATES ${Math.max(0, relevantCount - uniqueCount)}`);
  }
}

export class AiCollectorService {
  private readonly repository = new AiCollectorRepository();
  private runningRun: Promise<CollectorRunResult> | null = null;
  private stats: CollectorRunStats = {
    mode: getCollectorMode(getConfiguredCollectorSource()),
    configuredSource: getConfiguredCollectorSource(),
    activeSource: null,
    lastRun: null,
    nextRun: null,
    isRunning: false,
    collectedCount: 0,
    extractedCount: 0,
    relevantCount: 0,
    lowConfidenceCount: 0,
    duplicateCount: 0,
    errorCount: 0,
    pendingCount: 0,
    savedCount: 0,
    skippedCount: 0,
    sourceResults: [],
  };

  getStats() {
    const configuredSource = getConfiguredCollectorSource();
    return { ...this.stats, configuredSource, mode: getCollectorMode(configuredSource) };
  }

  async run(source: CollectorName | 'all' = getConfiguredCollectorSource()): Promise<CollectorRunResult> {
    if (this.runningRun) {
      console.warn('[AI Collector] Run skipped because another collector job is still running.');
      return this.runningRun;
    }

    this.stats = {
      ...this.stats,
      mode: getCollectorMode(source),
      configuredSource: getConfiguredCollectorSource(),
      activeSource: source,
      isRunning: true,
    };
    this.runningRun = this.executeRun(source);

    try {
      return await this.runningRun;
    } finally {
      this.stats = { ...this.stats, activeSource: null, isRunning: false };
      this.runningRun = null;
    }
  }

  private async executeRun(source: CollectorName | 'all'): Promise<CollectorRunResult> {
    const startedAt = new Date();
    console.log(`[AI Collector] Job started. source=${source} startedAt=${startedAt.toISOString()}`);

    const adapters = this.buildAdapters(source);
    const collectedGroups: CollectedItem[][] = [];
    const sourceResults: CollectorSourceResult[] = [];
    for (const adapter of adapters) {
      try {
        const adapterItems = await adapter.collect();
        collectedGroups.push(adapterItems);
        if (adapter instanceof WebsiteAdapter) {
          sourceResults.push(...adapter.getSourceResults());
        } else {
          sourceResults.push({
            source: adapter.name.toUpperCase(),
            enabled: true,
            status: adapterItems.length > 0 ? 'SUCCESS' : 'EMPTY',
            collectedCount: adapterItems.length,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown collector error';
        console.warn(`[AI Collector] source=${adapter.name} failed`, message);
        collectedGroups.push([]);
        sourceResults.push({ source: adapter.name.toUpperCase(), enabled: true, status: 'FAILED', collectedCount: 0, error: message });
      }
    }
    const collected = collectedGroups.flat();
    const cleaned = collected
      .map((item) => ({ ...item, title: item.title?.trim(), content: item.content.trim() }))
      .filter((item) => Boolean(item.title || item.content));
    const extracted = extractSignals(cleaned);
    const classified = classifySignals(extracted);
    const eligible = classified
      .filter((signal) => signal.classification === 'RELEVANT')
      .map((signal) => ({
        ...signal,
        content: cleanSignalContent(signal.content, signal.value, signal.context),
      }));
    const { signals: uniqueSignals, duplicateCount } = deduplicateSignals(eligible);
    logSourceMetrics(cleaned, classified, uniqueSignals);
    const scored = scoreSignals(uniqueSignals);
    const lowConfidenceCount = scored.filter((signal) => (signal.aiAnalysis?.confidence || 0) < 50).length;
    const saveCandidates = scored.filter(isPersistableSignal);
    const saved = await this.repository.savePending(saveCandidates);
    await this.repository.markArticlesProcessed(collected, saved.failedSourceUrls);
    const pendingCount = await prisma.aiCollectedData.count({ where: { status: AiDataStatus.PENDING } });

    this.stats = {
      mode: getCollectorMode(source),
      configuredSource: getConfiguredCollectorSource(),
      activeSource: source,
      lastRun: new Date(),
      nextRun: new Date(Date.now() + getCollectorIntervalMs()),
      isRunning: false,
      collectedCount: collected.length,
      extractedCount: extracted.length,
      relevantCount: eligible.length,
      lowConfidenceCount,
      duplicateCount: duplicateCount + saved.duplicateCount,
      errorCount: saved.errorCount,
      pendingCount,
      savedCount: saved.savedCount,
      skippedCount: classified.length - saveCandidates.length,
      sourceResults,
    };

    console.log(
      `[AI Collector] Summary sources=${sourceResults.filter((item) => item.enabled !== false).length}/${sourceResults.length} pagesSucceeded=${sourceResults.reduce((sum, item) => sum + (item.pagesSucceeded || 0), 0)} pagesFailed=${sourceResults.reduce((sum, item) => sum + (item.pagesFailed || 0), 0)} rawPosts=${collected.length} cleanedPosts=${cleaned.length} extracted=${extracted.length} lowConfidence=${lowConfidenceCount} duplicates=${this.stats.duplicateCount} saved=${this.stats.savedCount} errors=${this.stats.errorCount} pending=${this.stats.pendingCount} finishedAt=${this.stats.lastRun?.toISOString()} nextRun=${this.stats.nextRun?.toISOString()}`
    );

    return {
      stats: this.stats,
      collected,
      extracted,
      classified,
      saved: saveCandidates,
    };
  }

  private buildAdapters(source: CollectorName | 'all'): CollectorAdapter[] {
    const adapters: Record<CollectorName, CollectorAdapter> = {
      mock: new MockAdapter(),
      website: new WebsiteAdapter(),
      facebook: new FacebookAdapter(),
      threads: new ThreadsAdapter(),
    };

    if (source === 'all') {
      return Object.values(adapters);
    }

    return [adapters[source]];
  }
}

export const aiCollectorService = new AiCollectorService();
