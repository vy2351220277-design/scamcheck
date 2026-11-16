import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import {
  AiDataStatus,
  AiScore,
  EntityStatus,
  EntityType,
  NotificationType,
  RoleName,
  Severity,
} from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { followEntity, getWatchlist, unfollowEntity } from '../controllers/watchlist.controller';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../controllers/notifications.controller';
import { uploadEvidence } from '../controllers/evidence.controller';
import { createEntityWithReport, createReport } from '../controllers/reports.controller';
import { voteEntity } from '../controllers/entities.controller';
import { approveAiData, updateReportStatus } from '../controllers/admin.controller';
import { notifyEntityFollowers } from '../services/notification.service';
import { createEntityKey } from '../ai_collector/normalizer';

type Handler = (req: never, res: never, next: (error?: unknown) => void) => void;

function invoke(handler: Handler, request: Record<string, unknown>) {
  return new Promise<{ statusCode: number; body: any }>((resolve, reject) => {
    let statusCode = 200;
    const timeout = setTimeout(() => reject(new Error('Controller response timed out')), 5000);
    const response = {
      status(code: number) {
        statusCode = code;
        return response;
      },
      json(body: unknown) {
        clearTimeout(timeout);
        resolve({ statusCode, body });
        return response;
      },
    };
    handler(request as never, response as never, (error?: unknown) => {
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve({ statusCode, body: undefined });
    });
  });
}

async function main() {
  const stamp = Date.now();
  const prefix = `step5-${stamp}`;
  const role = await prisma.role.findUnique({ where: { name: RoleName.USER } });
  assert.ok(role, 'USER role must exist; run seed first');

  const users = await Promise.all(['a', 'b', 'c', 'd'].map((suffix) => prisma.user.create({
    data: {
      roleId: role.id,
      email: `${prefix}-${suffix}@scamcheck.test`,
      username: `${prefix}-${suffix}`.slice(0, 30),
      passwordHash: 'integration-test-only',
    },
  })));
  const [userA, userB, userC, userD] = users;
  const entityIds: number[] = [];
  const aiDataIds: number[] = [];
  const uploadedFiles: string[] = [];
  const pngBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

  const createEntity = async (suffix: string, overrides: Record<string, unknown> = {}) => {
    const entity = await prisma.scamEntity.create({
      data: {
        type: EntityType.PHONE,
        value: `${prefix}-${suffix}`,
        title: `Step 5 ${suffix}`,
        description: 'Integration test entity for Step 5 notifications.',
        status: EntityStatus.VERIFIED,
        severity: Severity.LOW,
        ...overrides,
      },
    });
    entityIds.push(entity.id);
    return entity;
  };

  try {
    const watchEntity = await createEntity('watchlist');
    const authA = { id: userA.id, role: 'USER', email: userA.email, username: userA.username };
    const authB = { id: userB.id, role: 'USER', email: userB.email, username: userB.username };

    await invoke(followEntity as Handler, { params: { id: String(watchEntity.id) }, body: { userId: userB.id }, user: authA });
    await invoke(followEntity as Handler, { params: { id: String(watchEntity.id) }, body: { userId: userB.id }, user: authA });
    assert.equal(await prisma.watchlist.count({ where: { userId: userA.id, entityId: watchEntity.id } }), 1);
    assert.equal(await prisma.watchlist.count({ where: { userId: userB.id, entityId: watchEntity.id } }), 0);

    const watchlistA = await invoke(getWatchlist as Handler, { query: {}, user: authA });
    const watchlistB = await invoke(getWatchlist as Handler, { query: {}, user: authB });
    assert.equal(watchlistA.body.data.items.length, 1);
    assert.equal(watchlistA.body.data.items[0].entity.id, watchEntity.id);
    assert.equal(typeof watchlistA.body.data.items[0].entity.riskScore, 'number');
    assert.equal(watchlistB.body.data.items.length, 0);
    await invoke(unfollowEntity as Handler, { params: { id: String(watchEntity.id) }, user: authA });
    await invoke(unfollowEntity as Handler, { params: { id: String(watchEntity.id) }, user: authA });
    assert.equal(await prisma.watchlist.count({ where: { userId: userA.id, entityId: watchEntity.id } }), 0);

    const throttleEntity = await createEntity('throttle');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: throttleEntity.id } });
    await prisma.$transaction(async (tx) => {
      await notifyEntityFollowers(tx, { entityId: throttleEntity.id, type: NotificationType.EVIDENCE_ADDED });
      await notifyEntityFollowers(tx, { entityId: throttleEntity.id, type: NotificationType.EVIDENCE_ADDED });
      await notifyEntityFollowers(tx, { entityId: throttleEntity.id, type: NotificationType.SOURCE_ADDED });
    });
    const throttled = await prisma.notification.groupBy({
      by: ['type'],
      where: { userId: userA.id, entityId: throttleEntity.id },
      _count: true,
    });
    assert.deepEqual(Object.fromEntries(throttled.map((item) => [item.type, item._count])), {
      EVIDENCE_ADDED: 1,
      SOURCE_ADDED: 1,
    });

    const reportEntity = await createEntity('report', { status: EntityStatus.PENDING });
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: reportEntity.id } });
    const pendingReport = await prisma.report.create({
      data: { userId: userB.id, entityId: reportEntity.id, title: 'Pending test report', content: 'Private report marker must never enter notification.', status: 'PENDING' },
    });
    assert.equal(await prisma.notification.count({ where: { entityId: reportEntity.id } }), 0);
    await invoke(updateReportStatus as Handler, { params: { id: String(pendingReport.id) }, body: { status: 'APPROVED' }, user: authA });
    const reportTypes = (await prisma.notification.findMany({ where: { userId: userA.id, entityId: reportEntity.id } })).map((item) => item.type);
    assert.ok(reportTypes.includes(NotificationType.REPORT_APPROVED));
    assert.ok(reportTypes.includes(NotificationType.ENTITY_VERIFIED));
    assert.ok(reportTypes.includes(NotificationType.RISK_SCORE_CHANGED));
    const approvedCount = reportTypes.length;
    await invoke(updateReportStatus as Handler, { params: { id: String(pendingReport.id) }, body: { status: 'APPROVED' }, user: authA });
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, entityId: reportEntity.id } }), approvedCount);

    const rejectedEntity = await createEntity('rejected-report');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: rejectedEntity.id } });
    const pendingResponse = await invoke(createReport as Handler, {
      body: { entityId: rejectedEntity.id, title: 'Pending report', content: 'Pending report content for event test.' },
      user: authB,
    });
    assert.equal(await prisma.notification.count({ where: { entityId: rejectedEntity.id } }), 0);
    await invoke(updateReportStatus as Handler, { params: { id: String(pendingResponse.body.data.id) }, body: { status: 'REJECTED' }, user: authA });
    assert.equal(await prisma.notification.count({ where: { entityId: rejectedEntity.id } }), 0);

    const evidenceEntity = await createEntity('evidence');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: evidenceEntity.id } });
    const evidenceUpload = await invoke(uploadEvidence as Handler, {
      body: { entityId: String(evidenceEntity.id), description: 'Evidence test' },
      file: { buffer: pngBuffer, mimetype: 'image/png', originalname: `${prefix}-evidence.png` },
      user: authB,
    });
    uploadedFiles.push(path.basename(evidenceUpload.body.data.imagePath));
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, entityId: evidenceEntity.id, type: NotificationType.EVIDENCE_ADDED } }), 1);

    const sourceEntity = await createEntity('source');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: sourceEntity.id } });
    const sourceRequest = {
      body: {
        type: sourceEntity.type,
        value: sourceEntity.value,
        title: sourceEntity.title,
        description: sourceEntity.description,
        reportTitle: 'Source report',
        reportContent: 'Source report content for integration testing.',
        sourceType: 'WEBSITE',
        sourceUrl: `https://example.test/${prefix}`,
        sourceDescription: 'Public source',
      },
      user: authB,
    };
    await invoke(createEntityWithReport as Handler, sourceRequest);
    await invoke(createEntityWithReport as Handler, sourceRequest);
    assert.equal(await prisma.source.count({ where: { entityId: sourceEntity.id, sourceUrl: sourceRequest.body.sourceUrl } }), 1);
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, entityId: sourceEntity.id, type: NotificationType.SOURCE_ADDED } }), 1);

    const aiEntity = await createEntity('ai', { status: EntityStatus.PENDING, aiAnalysis: null });
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: aiEntity.id } });
    const aiData = await prisma.aiCollectedData.create({
      data: {
        type: aiEntity.type,
        value: aiEntity.value,
        dedupeKey: createEntityKey(aiEntity.type, aiEntity.value),
        content: 'AI approved content for Step 5 integration testing.',
        source: `STEP5_${stamp}`,
        sourceUrl: `https://ai.example.test/${prefix}`,
        aiScore: AiScore.HIGH,
        aiAnalysis: { scamType: 'OTHER', reasons: ['Test reason'], evidenceSnippets: [], confidence: 80 },
        status: AiDataStatus.PENDING,
        collectedAt: new Date(),
      },
    });
    aiDataIds.push(aiData.id);
    await invoke(approveAiData as Handler, { params: { id: String(aiData.id) }, user: authA });
    const aiTypes = (await prisma.notification.findMany({ where: { userId: userA.id, entityId: aiEntity.id } })).map((item) => item.type);
    assert.ok(aiTypes.includes(NotificationType.AI_ANALYSIS_UPDATED));
    assert.ok(aiTypes.includes(NotificationType.SOURCE_ADDED));
    assert.ok(aiTypes.includes(NotificationType.ENTITY_VERIFIED));
    assert.ok(aiTypes.includes(NotificationType.RISK_SCORE_CHANGED));

    const riskUpEntity = await createEntity('risk-up');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: riskUpEntity.id } });
    await invoke(voteEntity as Handler, { params: { id: String(riskUpEntity.id) }, body: { voteType: 'SCAM' }, user: authA });
    const riskNotification = await prisma.notification.findFirst({
      where: { userId: userA.id, entityId: riskUpEntity.id, type: NotificationType.RISK_SCORE_CHANGED },
    });
    assert.ok(riskNotification);
    assert.match(riskNotification.message, /từ \d+ lên \d+/);
    assert.doesNotMatch(riskNotification.message.toLowerCase(), /chắc chắn lừa đảo/);

    const riskSmallEntity = await createEntity('risk-small');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: riskSmallEntity.id } });
    await prisma.vote.createMany({ data: [
      { userId: userB.id, entityId: riskSmallEntity.id, voteType: 'SCAM' },
      { userId: userC.id, entityId: riskSmallEntity.id, voteType: 'SAFE' },
      { userId: userD.id, entityId: riskSmallEntity.id, voteType: 'SAFE' },
    ] });
    await invoke(voteEntity as Handler, { params: { id: String(riskSmallEntity.id) }, body: { voteType: 'SCAM' }, user: { id: userC.id, role: 'USER', email: userC.email, username: userC.username } });
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, entityId: riskSmallEntity.id, type: NotificationType.RISK_SCORE_CHANGED } }), 0);

    const unfollowedEntity = await createEntity('unfollowed');
    await prisma.watchlist.create({ data: { userId: userA.id, entityId: unfollowedEntity.id } });
    await invoke(unfollowEntity as Handler, { params: { id: String(unfollowedEntity.id) }, user: authA });
    const unfollowedUpload = await invoke(uploadEvidence as Handler, {
      body: { entityId: String(unfollowedEntity.id) },
      file: { buffer: pngBuffer, mimetype: 'image/png', originalname: `${prefix}-after-unfollow.png` },
      user: authB,
    });
    uploadedFiles.push(path.basename(unfollowedUpload.body.data.imagePath));
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, entityId: unfollowedEntity.id } }), 0);

    const legacy = await prisma.notification.create({
      data: { userId: userA.id, title: 'Legacy system notification', message: 'Legacy content' },
    });
    assert.equal(legacy.type, NotificationType.SYSTEM);
    assert.equal(legacy.entityId, null);
    const foreign = await prisma.notification.create({
      data: { userId: userB.id, title: 'User B notification', message: 'Private to B' },
    });
    await assert.rejects(
      invoke(markNotificationRead as Handler, { params: { id: String(foreign.id) }, user: authA }),
      (error: any) => error?.statusCode === 404
    );
    assert.equal((await prisma.notification.findUnique({ where: { id: foreign.id } }))?.isRead, false);
    await invoke(markNotificationRead as Handler, { params: { id: String(legacy.id) }, user: authA });
    assert.equal((await prisma.notification.findUnique({ where: { id: legacy.id } }))?.isRead, true);
    await prisma.notification.updateMany({ where: { userId: userA.id }, data: { isRead: false } });
    await invoke(markAllNotificationsRead as Handler, { user: authA });
    assert.equal(await prisma.notification.count({ where: { userId: userA.id, isRead: false } }), 0);
    assert.equal((await prisma.notification.findUnique({ where: { id: foreign.id } }))?.isRead, false);

    const notificationResponse = await invoke(getNotifications as Handler, { query: { limit: '50' }, user: authA });
    assert.equal(notificationResponse.body.data.unreadCount, 0);
    const serialized = JSON.stringify(notificationResponse.body.data);
    assert.doesNotMatch(serialized, /passwordHash|token|Private report marker|raw evidence/i);
    assert.ok(notificationResponse.body.data.items.some((item: any) => item.id === legacy.id && item.type === 'SYSTEM'));
    assert.ok(notificationResponse.body.data.items.filter((item: any) => item.type !== 'SYSTEM').every((item: any) => item.entityId !== null));

    console.log('Step 5 integration cases passed: watchlist isolation/idempotency, event transitions, 60s type-scoped throttle, risk threshold, unread ownership, legacy safety, sensitive-data filtering.');
  } finally {
    await prisma.aiCollectedData.deleteMany({ where: { id: { in: aiDataIds } } });
    await prisma.scamEntity.deleteMany({ where: { id: { in: entityIds } } });
    await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
    await Promise.all(uploadedFiles.map((filename) => fs.unlink(path.join(env.uploadDir, filename)).catch(() => undefined)));
    assert.equal(await prisma.user.count({ where: { email: { startsWith: prefix } } }), 0);
    assert.equal(await prisma.scamEntity.count({ where: { value: { startsWith: prefix } } }), 0);
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
