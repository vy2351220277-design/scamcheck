import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { AiDataStatus, EntityType } from '@prisma/client';
import { createApp } from '../app';
import { prisma } from '../config/database';
import {
  buildAnalyticsSummary,
  buildEntityTypeDistribution,
  buildRiskLevelDistribution,
  buildScamTypeDistribution,
  buildSourceAnalytics,
  buildTimeline,
} from '../services/adminAnalytics.service';
import { calculateRiskScore } from '../services/riskScore.service';
import { signToken } from '../utils/jwt';

function request(baseUrl: string, token: string, path = '/api/admin/analytics?days=7') {
  return fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

function containsSensitiveKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsSensitiveKey);
  return Object.entries(value as Record<string, unknown>).some(([key, nested]) => (
    ['passwordHash', 'token', 'apiKey', 'content', 'imagePath', 'sourceUrl'].includes(key) || containsSensitiveKey(nested)
  ));
}

async function main() {
  const emptySummary = buildAnalyticsSummary([]);
  assert.deepEqual(emptySummary, {
    totalStored: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    processedCount: 0,
    approvedShareOfTotal: 0,
    processedApprovalRate: 0,
  });

  const summary = buildAnalyticsSummary([
    { status: AiDataStatus.PENDING, _count: { _all: 6 } },
    { status: AiDataStatus.APPROVED, _count: { _all: 3 } },
    { status: AiDataStatus.REJECTED, _count: { _all: 1 } },
  ]);
  assert.equal(summary.totalStored, 10);
  assert.equal(summary.processedCount, 4);
  assert.equal(summary.approvedShareOfTotal, 30);
  assert.equal(summary.processedApprovalRate, 75);

  const entityTypes = buildEntityTypeDistribution([
    { type: EntityType.PHONE, _count: { _all: 6 } },
    { type: EntityType.EMAIL, _count: { _all: 4 } },
  ], 10);
  assert.deepEqual(entityTypes.map(({ type, count }) => [type, count]), [['PHONE', 6], ['BANK', 0], ['EMAIL', 4]]);

  const scam = buildScamTypeDistribution([
    { aiAnalysis: { scamType: 'PHISHING' } },
    { aiAnalysis: null },
    { aiAnalysis: { scamType: 'NOT_SUPPORTED' } },
    { aiAnalysis: 'malformed' },
  ], 4);
  assert.equal(scam.scamTypes.find((item) => item.type === 'PHISHING')?.count, 1);
  assert.equal(scam.unclassifiedScamTypeCount, 3);

  const sources = buildSourceAnalytics([
    { source: 'SOURCE_A, SOURCE_B, SOURCE_A', status: AiDataStatus.APPROVED },
    { source: 'SOURCE_A', status: AiDataStatus.PENDING },
    { source: 'SOURCE_B', status: AiDataStatus.REJECTED },
  ]);
  const sourceA = sources.find((item) => item.source === 'SOURCE_A');
  const sourceB = sources.find((item) => item.source === 'SOURCE_B');
  assert.deepEqual(sourceA, { source: 'SOURCE_A', total: 2, pending: 1, approved: 1, rejected: 0, approvedShareOfTotal: 50, processedApprovalRate: 100 });
  assert.deepEqual(sourceB, { source: 'SOURCE_B', total: 2, pending: 0, approved: 1, rejected: 1, approvedShareOfTotal: 50, processedApprovalRate: 50 });

  const now = new Date('2026-09-25T12:00:00.000Z');
  const timelineRows = [
    { createdAt: new Date('2026-09-19T02:00:00.000Z'), status: AiDataStatus.PENDING },
    { createdAt: new Date('2026-09-25T02:00:00.000Z'), status: AiDataStatus.APPROVED },
  ];
  const sevenDays = buildTimeline(timelineRows, 7, now);
  assert.equal(sevenDays.points.length, 7);
  assert.equal(sevenDays.points[0].date, '2026-09-19');
  assert.equal(sevenDays.points[0].currentPending, 1);
  assert.equal(sevenDays.points[6].date, '2026-09-25');
  assert.equal(sevenDays.points[6].currentApproved, 1);
  assert.ok(sevenDays.points.every((point, index, points) => index === 0 || points[index - 1].date < point.date));
  assert.equal(buildTimeline([], 30, now).points.length, 30);

  const riskInputs = [
    { severity: 'LOW', status: 'VERIFIED', aiAnalysis: null, votes: [], reports: [], sources: [], evidenceCount: 0 },
    {
      severity: 'HIGH',
      status: 'VERIFIED',
      aiAnalysis: { confidence: 90 },
      votes: [{ voteType: 'SCAM' }, { voteType: 'SCAM' }],
      reports: [{ status: 'APPROVED' }, { status: 'APPROVED' }, { status: 'APPROVED' }],
      sources: [
        { sourceType: 'WEBSITE', sourceUrl: 'https://one.example.test/a', description: null },
        { sourceType: 'WEBSITE', sourceUrl: 'https://two.example.test/b', description: null },
      ],
      evidenceCount: 2,
    },
  ];
  const riskLevels = buildRiskLevelDistribution(riskInputs);
  for (const input of riskInputs) {
    const expectedLevel = calculateRiskScore(input).riskLevel;
    assert.ok((riskLevels.find((item) => item.level === expectedLevel)?.count || 0) > 0);
  }
  assert.equal(riskLevels.reduce((total, item) => total + item.count, 0), 2);
  assert.equal(buildRiskLevelDistribution([]).reduce((total, item) => total + item.percentage, 0), 0);

  const [admin, user] = await Promise.all([
    prisma.user.findFirst({ where: { isActive: true, role: { name: 'ADMIN' } }, select: { id: true, role: { select: { name: true } } } }),
    prisma.user.findFirst({ where: { isActive: true, role: { name: 'USER' } }, select: { id: true, role: { select: { name: true } } } }),
  ]);
  assert.ok(admin && user, 'analytics integration test requires active ADMIN and USER accounts');

  const app = createApp({ rateLimitConfig: { api: { windowMs: 60_000, max: 1000 }, auth: { windowMs: 60_000, max: 1000 } } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const adminToken = signToken({ userId: admin.id, role: admin.role.name });
  const userToken = signToken({ userId: user.id, role: user.role.name });

  try {
    const unauthenticatedAiData = await fetch(`${baseUrl}/api/admin/ai-data?limit=1`);
    assert.equal(unauthenticatedAiData.status, 401);

    const forbidden = await request(baseUrl, userToken);
    assert.equal(forbidden.status, 403);
    const forbiddenAiData = await request(baseUrl, userToken, '/api/admin/ai-data?limit=1');
    assert.equal(forbiddenAiData.status, 403);

    const invalidDays = await request(baseUrl, adminToken, '/api/admin/analytics?days=14');
    assert.equal(invalidDays.status, 400);

    const response = await request(baseUrl, adminToken);
    const payload = await response.json() as { success: boolean; data: Record<string, unknown> & { summary: typeof summary; timeline: { days: number; points: unknown[] }; collector: { lastRunSummary: unknown } } };
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.data.summary.totalStored, await prisma.aiCollectedData.count());
    assert.equal(payload.data.timeline.days, 7);
    assert.equal(payload.data.timeline.points.length, 7);
    assert.equal(payload.data.collector.lastRunSummary, null);
    assert.equal(containsSensitiveKey(payload.data), false);
    const withoutCollector = { ...payload.data, collector: undefined };
    assert.doesNotMatch(JSON.stringify(withoutCollector), /duplicates/);

    const aiDataResponse = await request(baseUrl, adminToken, '/api/admin/ai-data?limit=1');
    const aiDataPayload = await aiDataResponse.json() as { data?: { items?: unknown[]; pagination?: { total?: number } } };
    assert.equal(aiDataResponse.status, 200);
    assert.ok(Array.isArray(aiDataPayload.data?.items));
    assert.equal(typeof aiDataPayload.data?.pagination?.total, 'number');

    const pendingAiDataResponse = await request(baseUrl, adminToken, '/api/admin/ai-data?status=PENDING&limit=1');
    const pendingAiDataPayload = await pendingAiDataResponse.json() as { data?: { items?: Array<{ status: string }> } };
    assert.equal(pendingAiDataResponse.status, 200);
    assert.ok(pendingAiDataPayload.data?.items?.every((item) => item.status === 'PENDING'));
    const invalidAiDataStatus = await request(baseUrl, adminToken, '/api/admin/ai-data?status=INVALID');
    assert.equal(invalidAiDataStatus.status, 400);
    const invalidAiDataPage = await request(baseUrl, adminToken, '/api/admin/ai-data?page=0');
    assert.equal(invalidAiDataPage.status, 400);

    const unauthenticatedCollectorStatus = await fetch(`${baseUrl}/api/ai-collector/status`);
    assert.equal(unauthenticatedCollectorStatus.status, 401);

    const collectorStatusResponse = await request(baseUrl, adminToken, '/api/ai-collector/status');
    assert.equal(collectorStatusResponse.status, 200);

    const thirtyDayResponse = await request(baseUrl, adminToken, '/api/admin/analytics?days=30');
    const thirtyDayPayload = await thirtyDayResponse.json() as { data: { timeline: { points: unknown[] } } };
    assert.equal(thirtyDayResponse.status, 200);
    assert.equal(thirtyDayPayload.data.timeline.points.length, 30);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }

  console.log(JSON.stringify({
    authorization: { anonymous: 401, user: 403, admin: 200 },
    emptyAndZeroSafe: true,
    summaryRates: true,
    entityAndScamTypes: true,
    riskDistribution: true,
    sourceCsvDeduplication: true,
    timeline: { sevenDays: true, thirtyDays: true, sortedAndZeroFilled: true },
    sensitiveFieldsExposed: false,
    collectorNeverRunSafe: true,
    regressions: { adminAiData: true, statusFilter: true, collectorStatus: true },
  }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
