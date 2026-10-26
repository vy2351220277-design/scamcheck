import 'dotenv/config';
import { AiDataStatus, AiScore } from '@prisma/client';
import { prisma } from '../config/database';

export interface PendingAiRecord {
  id: number;
  type: string;
  value: string;
  source: string;
  aiScore: AiScore;
  aiAnalysis: unknown;
}

export interface CleanupCandidate extends PendingAiRecord {
  failureReasons: string[];
}

export function getPendingGateFailureReasons(record: PendingAiRecord): string[] {
  const analysis = record.aiAnalysis && typeof record.aiAnalysis === 'object' && !Array.isArray(record.aiAnalysis)
    ? record.aiAnalysis as Record<string, unknown>
    : null;
  const reasons = analysis?.reasons;
  const evidenceSnippets = analysis?.evidenceSnippets;
  const confidence = analysis?.confidence;
  const failures: string[] = [];

  if (record.aiScore === AiScore.LOW) failures.push('LOW score');
  if (!analysis) failures.push('missing aiAnalysis');
  if (!analysis || typeof confidence !== 'number' || confidence < 60) failures.push('confidence < 60');
  if (!Array.isArray(reasons) || reasons.length === 0) failures.push('missing reasons');
  if (!Array.isArray(evidenceSnippets) || evidenceSnippets.length === 0) failures.push('missing evidence snippets');

  return failures;
}

export function findCleanupCandidates(records: PendingAiRecord[]): CleanupCandidate[] {
  return records
    .map((record) => ({ ...record, failureReasons: getPendingGateFailureReasons(record) }))
    .filter((record) => record.failureReasons.length > 0);
}

export async function runLegacyPendingCleanup(options: { apply?: boolean; log?: (message: string) => void } = {}) {
  const apply = options.apply === true;
  const log = options.log || console.log;
  const pending = await prisma.aiCollectedData.findMany({
    where: { status: AiDataStatus.PENDING },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      type: true,
      value: true,
      source: true,
      aiScore: true,
      aiAnalysis: true,
    },
  });
  const candidates = findCleanupCandidates(pending);

  log(`[AI cleanup] mode=${apply ? 'APPLY' : 'DRY-RUN'} pending=${pending.length} flagged=${candidates.length}`);
  for (const record of candidates) {
    log(`[AI cleanup] id=${record.id} type=${record.type} value=${record.value} source=${record.source} reasons=${record.failureReasons.join('; ')}`);
  }

  if (!apply) {
    log('[AI cleanup] DRY-RUN only. No database records were changed.');
    return { pendingCount: pending.length, candidates, updatedCount: 0 };
  }

  const result = candidates.length === 0
    ? { count: 0 }
    : await prisma.aiCollectedData.updateMany({
      where: {
        id: { in: candidates.map((record) => record.id) },
        status: AiDataStatus.PENDING,
      },
      data: { status: AiDataStatus.REJECTED },
    });
  log(`[AI cleanup] marked REJECTED=${result.count}`);
  return { pendingCount: pending.length, candidates, updatedCount: result.count };
}

if (require.main === module) {
  runLegacyPendingCleanup({ apply: process.argv.includes('--apply') })
    .catch((error) => {
      console.error('[AI cleanup] failed:', error instanceof Error ? error.message : 'unknown error');
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
