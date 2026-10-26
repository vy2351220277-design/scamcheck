import { Request, Response } from 'express';
import { aiCollectorService } from '../ai_collector/service';
import { CollectorName } from '../ai_collector/types';
import { getConfiguredCollectorSource, isCollectorSource } from '../ai_collector/config';
import { asyncHandler, sendSuccess } from '../utils/helpers';

function parseSource(source: unknown): CollectorName | 'all' {
  return isCollectorSource(source) ? source : getConfiguredCollectorSource();
}

export const runAiCollector = asyncHandler(async (req: Request, res: Response) => {
  const source = parseSource(req.body.source || req.query.source);
  const result = await aiCollectorService.run(source);

  sendSuccess(res, {
    stats: result.stats,
    summary: {
      sourceCount: result.stats.sourceResults.length,
      collectedCount: result.stats.collectedCount,
      extractedCount: result.stats.extractedCount,
      relevantCount: result.stats.relevantCount,
      savedCount: result.stats.savedCount,
      duplicateCount: result.stats.duplicateCount,
      skippedCount: result.stats.skippedCount,
      failedSources: result.stats.sourceResults.filter((item) => item.status === 'FAILED'),
      unavailableSources: result.stats.sourceResults.filter((item) => item.status === 'EMPTY'),
    },
    classified: result.classified.map((item) => ({
      type: item.type,
      value: item.value,
      classification: item.classification,
      reasons: item.reasons,
      source: item.source,
    })),
  }, 'AI Collector run completed');
});

export const getAiCollectorStatus = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, aiCollectorService.getStats());
});
