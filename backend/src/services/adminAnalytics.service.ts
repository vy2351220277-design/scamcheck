import { AiDataStatus, EntityStatus, EntityType } from '@prisma/client';
import { aiCollectorService } from '../ai_collector/service';
import { prisma } from '../config/database';
import { calculateRiskScore, RiskLevel, RiskScoreInput } from './riskScore.service';

const supportedScamTypes = [
  'PHISHING',
  'BANK_IMPERSONATION',
  'POLICE_IMPERSONATION',
  'INVESTMENT_SCAM',
  'JOB_SCAM',
  'SHOPPING_SCAM',
  'PRIZE_SCAM',
  'ROMANCE_SCAM',
  'SMS_SCAM',
  'OTHER',
] as const;

const riskLevelOrder: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];

type StatusCount = { status: AiDataStatus; _count: { _all: number } };
type TypeCount = { type: EntityType; _count: { _all: number } };
type AiMetadata = { status: AiDataStatus; source: string; aiAnalysis: unknown };
type TimelineRow = { status: AiDataStatus; createdAt: Date };

export interface AnalyticsRiskEntity extends RiskScoreInput {}

function percentage(numerator: number, denominator: number) {
  return denominator > 0 ? Math.round((numerator / denominator) * 10000) / 100 : 0;
}

export function buildAnalyticsSummary(groups: StatusCount[]) {
  const counts = new Map(groups.map((group) => [group.status, group._count._all]));
  const pending = counts.get(AiDataStatus.PENDING) || 0;
  const approved = counts.get(AiDataStatus.APPROVED) || 0;
  const rejected = counts.get(AiDataStatus.REJECTED) || 0;
  const totalStored = pending + approved + rejected;
  const processedCount = approved + rejected;

  return {
    totalStored,
    pending,
    approved,
    rejected,
    processedCount,
    approvedShareOfTotal: percentage(approved, totalStored),
    processedApprovalRate: percentage(approved, processedCount),
  };
}

export function buildEntityTypeDistribution(groups: TypeCount[], totalStored: number) {
  const counts = new Map(groups.map((group) => [group.type, group._count._all]));
  return Object.values(EntityType).map((type) => {
    const count = counts.get(type) || 0;
    return { type, count, percentage: percentage(count, totalStored) };
  });
}

function readScamType(value: unknown): typeof supportedScamTypes[number] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const scamType = (value as Record<string, unknown>).scamType;
  return typeof scamType === 'string' && supportedScamTypes.includes(scamType as typeof supportedScamTypes[number])
    ? scamType as typeof supportedScamTypes[number]
    : null;
}

export function buildScamTypeDistribution(records: Pick<AiMetadata, 'aiAnalysis'>[], totalStored: number) {
  const counts = new Map<string, number>();
  let unclassifiedScamTypeCount = 0;

  for (const record of records) {
    const scamType = readScamType(record.aiAnalysis);
    if (!scamType) {
      unclassifiedScamTypeCount += 1;
      continue;
    }
    counts.set(scamType, (counts.get(scamType) || 0) + 1);
  }

  return {
    scamTypes: supportedScamTypes.map((type) => {
      const count = counts.get(type) || 0;
      return { type, count, percentage: percentage(count, totalStored) };
    }),
    unclassifiedScamTypeCount,
  };
}

function providers(source: string) {
  return Array.from(new Set(source.split(',').map((item) => item.trim()).filter(Boolean)));
}

export function buildSourceAnalytics(records: Pick<AiMetadata, 'source' | 'status'>[]) {
  const sources = new Map<string, { total: number; pending: number; approved: number; rejected: number }>();

  for (const record of records) {
    for (const source of providers(record.source)) {
      const current = sources.get(source) || { total: 0, pending: 0, approved: 0, rejected: 0 };
      current.total += 1;
      if (record.status === AiDataStatus.PENDING) current.pending += 1;
      if (record.status === AiDataStatus.APPROVED) current.approved += 1;
      if (record.status === AiDataStatus.REJECTED) current.rejected += 1;
      sources.set(source, current);
    }
  }

  return Array.from(sources.entries())
    .map(([source, counts]) => ({
      source,
      ...counts,
      approvedShareOfTotal: percentage(counts.approved, counts.total),
      processedApprovalRate: percentage(counts.approved, counts.approved + counts.rejected),
    }))
    .sort((left, right) => right.total - left.total || left.source.localeCompare(right.source));
}

function utcDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function getTimelineStart(days: 7 | 30, now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1));
}

export function buildTimeline(rows: TimelineRow[], days: 7 | 30, now = new Date()) {
  const start = getTimelineStart(days, now);
  const points = new Map<string, {
    date: string;
    created: number;
    currentPending: number;
    currentApproved: number;
    currentRejected: number;
  }>();

  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + offset);
    const key = utcDateKey(date);
    points.set(key, { date: key, created: 0, currentPending: 0, currentApproved: 0, currentRejected: 0 });
  }

  for (const row of rows) {
    const point = points.get(utcDateKey(row.createdAt));
    if (!point) continue;
    point.created += 1;
    if (row.status === AiDataStatus.PENDING) point.currentPending += 1;
    if (row.status === AiDataStatus.APPROVED) point.currentApproved += 1;
    if (row.status === AiDataStatus.REJECTED) point.currentRejected += 1;
  }

  return { days, points: Array.from(points.values()) };
}

export function buildRiskLevelDistribution(entities: AnalyticsRiskEntity[]) {
  const counts = new Map<RiskLevel, number>(riskLevelOrder.map((level) => [level, 0]));
  for (const entity of entities) {
    const { riskLevel } = calculateRiskScore(entity);
    counts.set(riskLevel, (counts.get(riskLevel) || 0) + 1);
  }
  return riskLevelOrder.map((level) => ({
    level,
    count: counts.get(level) || 0,
    percentage: percentage(counts.get(level) || 0, entities.length),
  }));
}

export async function getAdminAiAnalytics(days: 7 | 30) {
  const now = new Date();
  const timelineStart = getTimelineStart(days, now);
  const [statusGroups, typeGroups, metadata, timelineRows, verifiedEntities] = await Promise.all([
    prisma.aiCollectedData.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.aiCollectedData.groupBy({ by: ['type'], _count: { _all: true } }),
    prisma.aiCollectedData.findMany({ select: { status: true, source: true, aiAnalysis: true } }),
    prisma.aiCollectedData.findMany({
      where: { createdAt: { gte: timelineStart } },
      select: { status: true, createdAt: true },
    }),
    prisma.scamEntity.findMany({
      where: { status: EntityStatus.VERIFIED },
      select: {
        severity: true,
        status: true,
        aiAnalysis: true,
        votes: { select: { voteType: true } },
        reports: { select: { status: true } },
        sources: { select: { sourceType: true, sourceUrl: true, description: true } },
        _count: { select: { evidence: true } },
      },
    }),
  ]);

  const summary = buildAnalyticsSummary(statusGroups);
  const scamDistribution = buildScamTypeDistribution(metadata, summary.totalStored);
  const stats = aiCollectorService.getStats();
  const schedulerEnabled = process.env.AI_COLLECTOR_SCHEDULER_ENABLED === 'true';
  const riskInputs: AnalyticsRiskEntity[] = verifiedEntities.map((entity) => ({
    severity: entity.severity,
    status: entity.status,
    aiAnalysis: entity.aiAnalysis,
    votes: entity.votes,
    reports: entity.reports,
    sources: entity.sources,
    evidenceCount: entity._count.evidence,
  }));

  return {
    summary,
    entityTypes: buildEntityTypeDistribution(typeGroups, summary.totalStored),
    scamTypes: scamDistribution.scamTypes,
    unclassifiedScamTypeCount: scamDistribution.unclassifiedScamTypeCount,
    riskLevels: buildRiskLevelDistribution(riskInputs),
    sources: buildSourceAnalytics(metadata),
    timeline: { ...buildTimeline(timelineRows, days, now), timezone: 'UTC' as const },
    collector: {
      scope: 'CURRENT_PROCESS' as const,
      schedulerEnabled,
      mode: stats.mode,
      configuredSource: stats.configuredSource,
      isRunning: stats.isRunning,
      lastRun: stats.lastRun,
      nextRun: schedulerEnabled ? stats.nextRun : null,
      lastRunSummary: stats.lastRun ? {
        sources: stats.sourceResults.length,
        collected: stats.collectedCount,
        extracted: stats.extractedCount,
        relevant: stats.relevantCount,
        saved: stats.savedCount,
        duplicates: stats.duplicateCount,
        skipped: stats.skippedCount,
        failedSources: stats.sourceResults.filter((source) => source.status === 'FAILED').map((source) => source.source),
        unavailableSources: stats.sourceResults.filter((source) => source.status === 'EMPTY').map((source) => source.source),
      } : null,
    },
    limitations: [
      'Collector run history is not persisted.',
      'Duplicate metrics are available only for the latest in-memory run.',
      'Approval and rejection timestamps are not stored.',
      'Timeline status values are the current status of records created on each date.',
    ],
  };
}
