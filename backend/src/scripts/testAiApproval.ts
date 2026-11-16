import 'dotenv/config';
import assert from 'node:assert/strict';
import { AiDataStatus, AiScore, EntityStatus, EntityType, Prisma } from '@prisma/client';
import { approveAiData } from '../controllers/admin.controller';
import { prisma } from '../config/database';
import { createEntityKey } from '../ai_collector/normalizer';

async function main() {
  const value = `099${Date.now().toString().slice(-7)}`;
  const aiAnalysis = {
    scamType: 'BANK_IMPERSONATION',
    reasons: ['Giả danh nhân viên ngân hàng', 'Yêu cầu cung cấp OTP'],
    evidenceSnippets: ['...giả danh nhân viên ngân hàng...', '...yêu cầu OTP...'],
    confidence: 91,
  };
  const aiData = await prisma.aiCollectedData.create({
    data: {
      type: EntityType.PHONE,
      value,
      dedupeKey: createEntityKey(EntityType.PHONE, value),
      content: `Cảnh báo số ${value} giả danh nhân viên ngân hàng, yêu cầu OTP.`,
      source: 'AI_APPROVAL_TEST',
      sourceUrl: null,
      aiScore: AiScore.HIGH,
      aiAnalysis: aiAnalysis as Prisma.InputJsonValue,
      status: AiDataStatus.PENDING,
      collectedAt: new Date(),
    },
  });

  let responseBody: { data: { status: AiDataStatus } } | undefined;
  const response = {
    status: () => response,
    json: (body: typeof responseBody) => { responseBody = body; },
  };
  let nextError: unknown;
  approveAiData(
    { params: { id: String(aiData.id) } } as never,
    response as never,
    (error: unknown) => { nextError = error; },
  );
  for (let attempt = 0; attempt < 20 && !responseBody && !nextError; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  if (nextError) throw nextError;
  assert.equal(responseBody?.data.status, AiDataStatus.APPROVED);

  const entity = await prisma.scamEntity.findUnique({ where: { type_value: { type: EntityType.PHONE, value } } });
  assert.equal(entity?.status, EntityStatus.VERIFIED);
  assert.deepEqual(entity?.aiAnalysis, aiAnalysis);
  assert.match(entity?.description || '', /OTP/);

  await prisma.scamEntity.deleteMany({ where: { type: EntityType.PHONE, value } });
  await prisma.aiCollectedData.delete({ where: { id: aiData.id } });
  console.log('AI approval flow passed: PENDING -> APPROVED -> VERIFIED entity');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
