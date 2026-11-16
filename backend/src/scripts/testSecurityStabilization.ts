import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { AddressInfo } from 'net';
import { AiDataStatus, AiScore, EntityStatus, EntityType, Prisma, RoleName, SourceType } from '@prisma/client';
import { createApp } from '../app';
import { validateJwtSecret, env } from '../config/env';
import { prisma } from '../config/database';
import { signToken } from '../utils/jwt';
import { AiCollectorRepository } from '../ai_collector/repository';
import { ScoredSignal } from '../ai_collector/types';
import { createEntityKey } from '../ai_collector/normalizer';
import { findCleanupCandidates, runLegacyPendingCleanup } from './cleanupLegacyPendingAiData';

const pngBuffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

async function listen() {
  const app = createApp({
    rateLimitConfig: {
      api: { windowMs: 60_000, max: 1000 },
      auth: { windowMs: 60_000, max: 1000 },
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}

function authHeader(user: { id: number; role: { name: RoleName } }) {
  return { Authorization: `Bearer ${signToken({ userId: user.id, role: user.role.name })}` };
}

function imageForm(entityId: number, content: Buffer, filename: string, type = 'image/png', links: { commentId?: number; reportId?: number } = {}) {
  const form = new FormData();
  form.append('entityId', String(entityId));
  if (links.commentId) form.append('commentId', String(links.commentId));
  if (links.reportId) form.append('reportId', String(links.reportId));
  form.append('image', new Blob([content], { type }), filename);
  return form;
}

async function main() {
  assert.equal(validateJwtSecret('development', 'your-super-secret-jwt-key-change-in-production'), 'your-super-secret-jwt-key-change-in-production');
  assert.throws(
    () => validateJwtSecret('production', 'your-super-secret-jwt-key-change-in-production'),
    /Unsafe JWT_SECRET for production/,
  );
  assert.equal(validateJwtSecret('production', 'H7u!p9Qz#2Lm$8Rx@4Nv&6Ka*1Wt%5Bc'), 'H7u!p9Qz#2Lm$8Rx@4Nv&6Ka*1Wt%5Bc');

  const [userRole, admin] = await Promise.all([
    prisma.role.findUnique({ where: { name: RoleName.USER } }),
    prisma.user.findFirst({ where: { isActive: true, role: { name: RoleName.ADMIN } }, include: { role: true } }),
  ]);
  assert.ok(userRole && admin, 'security regression requires seeded USER and ADMIN roles');

  const prefix = `security-${Date.now()}`;
  const user = await prisma.user.create({
    data: {
      roleId: userRole.id,
      email: `${prefix}@scamcheck.test`,
      username: prefix.slice(0, 30),
      passwordHash: 'security-regression-only',
    },
    include: { role: true },
  });
  const entityIds: number[] = [];
  const aiDataIds: number[] = [];
  const uploadedFiles: string[] = [];
  const createEntity = async (suffix: string, status: EntityStatus) => {
    const entity = await prisma.scamEntity.create({
      data: {
        type: EntityType.PHONE,
        value: `${prefix}-${suffix}`,
        title: `Security ${suffix}`,
        description: 'Security stabilization integration test entity.',
        status,
      },
    });
    entityIds.push(entity.id);
    return entity;
  };

  const server = await listen();
  const userHeaders = authHeader(user);
  const adminHeaders = authHeader(admin);

  try {
    const pending = await createEntity('pending', EntityStatus.PENDING);
    const rejected = await createEntity('rejected', EntityStatus.REJECTED);
    const verified = await createEntity('verified', EntityStatus.VERIFIED);
    const other = await createEntity('other', EntityStatus.VERIFIED);

    for (const entity of [pending, rejected]) {
      const response = await fetch(`${server.baseUrl}/api/entities/${entity.id}`);
      assert.equal(response.status, 404, `${entity.status} entity detail must not be public`);
    }
    assert.equal((await fetch(`${server.baseUrl}/api/entities/${verified.id}`)).status, 200);
    assert.equal((await fetch(`${server.baseUrl}/api/evidence/entity/${pending.id}`)).status, 404);
    assert.equal((await fetch(`${server.baseUrl}/api/evidence`, {
      method: 'POST', headers: userHeaders, body: imageForm(pending.id, pngBuffer, 'pending.png'),
    })).status, 404);
    assert.equal((await fetch(`${server.baseUrl}/uploads/demo-evidence.svg`)).status, 404);
    assert.equal((await fetch(`${server.baseUrl}/uploads/active-content.html`)).status, 404);
    assert.equal((await fetch(`${server.baseUrl}/api/entities/${pending.id}/follow`, { method: 'POST', headers: userHeaders })).status, 404);
    assert.equal((await fetch(`${server.baseUrl}/api/entities/${rejected.id}/vote`, {
      method: 'POST',
      headers: { ...userHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ voteType: 'SCAM' }),
    })).status, 404);

    const accepted = await fetch(`${server.baseUrl}/api/evidence`, {
      method: 'POST',
      headers: userHeaders,
      body: imageForm(verified.id, pngBuffer, 'payload.html'),
    });
    assert.equal(accepted.status, 201);
    const acceptedBody = await accepted.json() as { data: { id: number; imagePath: string } };
    assert.match(acceptedBody.data.imagePath, /^[\/]uploads[\/]\S+\.png$/);
    const acceptedFilename = path.basename(acceptedBody.data.imagePath);
    uploadedFiles.push(acceptedFilename);
    assert.deepEqual((await fs.readFile(path.join(env.uploadDir, acceptedFilename))).subarray(0, 8), pngBuffer.subarray(0, 8));

    for (const [filename, content] of [
      ['fake.html', '<html><script>alert(1)</script></html>'],
      ['fake.js', 'fetch("/api/admin/users")'],
      ['fake.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
    ] as const) {
      const response = await fetch(`${server.baseUrl}/api/evidence`, {
        method: 'POST',
        headers: userHeaders,
        body: imageForm(verified.id, Buffer.from(content), filename, 'image/png'),
      });
      assert.equal(response.status, 400, `${filename} with fake image MIME must be rejected`);
    }

    const oversized = await fetch(`${server.baseUrl}/api/evidence`, {
      method: 'POST',
      headers: userHeaders,
      body: imageForm(verified.id, Buffer.alloc(env.maxFileSize + 1, 0x41), 'oversized.png'),
    });
    assert.equal(oversized.status, 413);

    const [foreignComment, foreignReport] = await Promise.all([
      prisma.comment.create({ data: { userId: user.id, entityId: other.id, content: 'Foreign comment for evidence integrity.' } }),
      prisma.report.create({ data: { userId: user.id, entityId: other.id, title: 'Foreign report', content: 'Foreign report for evidence integrity.' } }),
    ]);
    const crossComment = await fetch(`${server.baseUrl}/api/evidence`, {
      method: 'POST', headers: userHeaders, body: imageForm(verified.id, pngBuffer, 'comment.png', 'image/png', { commentId: foreignComment.id }),
    });
    const crossReport = await fetch(`${server.baseUrl}/api/evidence`, {
      method: 'POST', headers: userHeaders, body: imageForm(verified.id, pngBuffer, 'report.png', 'image/png', { reportId: foreignReport.id }),
    });
    assert.equal(crossComment.status, 400);
    assert.equal(crossReport.status, 400);

    const approvedValue = `09${Date.now().toString().slice(-8)}`;
    const approvedAnalysis = {
      scamType: 'PHISHING', reasons: ['Approved reason'], evidenceSnippets: ['Approved evidence'], confidence: 90,
    };
    const approved = await prisma.aiCollectedData.create({
      data: {
        type: EntityType.PHONE,
        value: approvedValue,
        dedupeKey: createEntityKey(EntityType.PHONE, approvedValue),
        content: 'Approved immutable content.',
        source: 'APPROVED_SOURCE',
        sourceUrl: 'https://example.test/approved',
        aiScore: AiScore.HIGH,
        aiAnalysis: approvedAnalysis,
        status: AiDataStatus.APPROVED,
        collectedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    aiDataIds.push(approved.id);
    const duplicateSignal: ScoredSignal = {
      id: 'approved-duplicate',
      type: EntityType.PHONE,
      value: approvedValue,
      title: 'Duplicate',
      content: 'Mutable incoming collector content.',
      context: 'Cảnh báo lừa đảo giả mạo yêu cầu chuyển tiền.',
      source: 'NEW_SOURCE',
      sourceType: SourceType.WEBSITE,
      sourceUrl: 'https://example.test/new',
      publishedAt: null,
      collectedAt: new Date(),
      classification: 'RELEVANT',
      reasons: ['Có cảnh báo lừa đảo'],
      aiAnalysis: { scamType: 'OTHER', reasons: ['New reason'], evidenceSnippets: ['New evidence'], confidence: 80 },
      aiScore: AiScore.MEDIUM,
      sourceCount: 1,
    };
    const duplicateResult = await new AiCollectorRepository().savePending([duplicateSignal]);
    assert.equal(duplicateResult.duplicateCount, 1);
    const approvedAfter = await prisma.aiCollectedData.findUniqueOrThrow({ where: { id: approved.id } });
    assert.equal(approvedAfter.content, approved.content);
    assert.match(approvedAfter.source, /NEW_SOURCE/);
    assert.match(approvedAfter.sourceUrl || '', /example\.test\/new/);
    assert.equal(approvedAfter.occurrenceCount, approved.occurrenceCount + 1);
    assert.ok(approvedAfter.lastSeenAt.getTime() >= approved.collectedAt.getTime());
    assert.equal(approvedAfter.aiScore, approved.aiScore);
    assert.deepEqual(approvedAfter.aiAnalysis, approved.aiAnalysis);
    assert.equal(approvedAfter.collectedAt.getTime(), approved.collectedAt.getTime());

    const ingestionValue = `08${Date.now().toString().slice(-8)}`;
    const ingestionBase = {
      type: 'PHONE', value: ingestionValue, content: 'Collector ingestion security test content.', source: 'INGESTION_TEST', sourceUrl: 'https://example.test/ingestion',
    };
    const rejectedIngestion = await fetch(`${server.baseUrl}/api/ai-collector/data`, {
      method: 'POST',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ingestionBase, classification: 'UNCERTAIN', aiScore: 'LOW', aiAnalysis: null }),
    });
    assert.equal(rejectedIngestion.status, 400);
    assert.equal(await prisma.aiCollectedData.count({ where: { type: EntityType.PHONE, value: ingestionValue } }), 0);

    const acceptedIngestion = await fetch(`${server.baseUrl}/api/ai-collector/data`, {
      method: 'POST',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...ingestionBase,
        classification: 'RELEVANT',
        aiScore: 'MEDIUM',
        aiAnalysis: { scamType: 'OTHER', reasons: ['Clear scam context'], evidenceSnippets: ['Evidence context'], confidence: 80 },
      }),
    });
    assert.equal(acceptedIngestion.status, 201);
    const ingested = await prisma.aiCollectedData.findFirstOrThrow({ where: { type: EntityType.PHONE, value: ingestionValue } });
    aiDataIds.push(ingested.id);

    const beforeDryRun = await prisma.aiCollectedData.findMany({
      where: { status: AiDataStatus.PENDING }, select: { id: true, status: true }, orderBy: { id: 'asc' },
    });
    const dryRun = await runLegacyPendingCleanup({ apply: false, log: () => undefined });
    const afterDryRun = await prisma.aiCollectedData.findMany({
      where: { id: { in: beforeDryRun.map((record) => record.id) } }, select: { id: true, status: true }, orderBy: { id: 'asc' },
    });
    assert.deepEqual(afterDryRun, beforeDryRun);
    assert.equal(dryRun.updatedCount, 0);

    const oneTouchCandidates = findCleanupCandidates([
      { id: 29, type: 'EMAIL', value: 'hotro_onetouch@mic.gov.vn', source: 'ONE_TOUCH', aiScore: AiScore.LOW, aiAnalysis: null },
      { id: 30, type: 'PHONE', value: '0904540490', source: 'ONE_TOUCH', aiScore: AiScore.LOW, aiAnalysis: null },
      { id: 31, type: 'PHONE', value: '0914616081', source: 'ONE_TOUCH', aiScore: AiScore.LOW, aiAnalysis: null },
    ]);
    assert.equal(oneTouchCandidates.length, 3);

    const malformedJson = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    assert.equal(malformedJson.status, 400);
    const unknown = await fetch(`${server.baseUrl}/api/not-a-route`);
    assert.equal(unknown.status, 404);
    assert.equal((await unknown.json() as { success: boolean }).success, false);

    console.log(JSON.stringify({
      secretSafety: true,
      upload: { validSignature: 201, fakeActiveContent: 400, oversized: 413 },
      moderation: { pending: 404, rejected: 404, verified: 200 },
      evidenceIntegrity: true,
      approvedDuplicateImmutable: true,
      ingestionGate: true,
      cleanupDryRun: { flagged: dryRun.candidates.length, mutated: false, oneTouchFlagged: oneTouchCandidates.length },
      apiErrors: { malformedJson: 400, unknownRoute: 404 },
    }));
  } finally {
    await prisma.aiCollectedData.deleteMany({ where: { id: { in: aiDataIds } } });
    await prisma.scamEntity.deleteMany({ where: { id: { in: entityIds } } });
    await prisma.user.deleteMany({ where: { id: user.id } });
    await Promise.all(uploadedFiles.map((filename) => fs.unlink(path.join(env.uploadDir, filename)).catch(() => undefined)));
    await server.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
