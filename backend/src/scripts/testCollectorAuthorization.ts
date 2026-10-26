import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from '../app';
import { prisma } from '../config/database';
import { signToken } from '../utils/jwt';

async function main() {
  const [admin, regularUser] = await Promise.all([
    prisma.user.findFirst({ where: { isActive: true, role: { name: 'ADMIN' } }, select: { id: true, role: { select: { name: true } } } }),
    prisma.user.findFirst({ where: { isActive: true, role: { name: 'USER' } }, select: { id: true, role: { select: { name: true } } } }),
  ]);

  assert.ok(admin, 'authorization test requires an active ADMIN user');
  assert.ok(regularUser, 'authorization test requires an active USER user');

  const existingAiDataIds = new Set((await prisma.aiCollectedData.findMany({ select: { id: true } })).map((item) => item.id));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const port = (server.address() as AddressInfo).port;
  const endpoint = `http://127.0.0.1:${port}/api/ai-collector/run`;
  const request = (userId: number, role: string) => fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${signToken({ userId, role })}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ source: 'mock' }),
  });

  try {
    const userResponse = await request(regularUser.id, regularUser.role.name);
    assert.equal(userResponse.status, 403, 'regular USER must be forbidden from POST /api/ai-collector/run');

    const adminResponse = await request(admin.id, admin.role.name);
    const adminPayload = await adminResponse.json() as {
      success?: boolean;
      data?: { stats?: { mode?: string }; summary?: { collectedCount?: number } };
    };
    assert.equal(adminResponse.status, 200, 'ADMIN must be allowed to POST /api/ai-collector/run');
    assert.equal(adminPayload.success, true);
    assert.equal(adminPayload.data?.stats?.mode, 'MOCK');
    assert.equal(adminPayload.data?.summary?.collectedCount, 4);

    console.log(JSON.stringify({
      endpoint: '/api/ai-collector/run',
      adminStatus: adminResponse.status,
      userStatus: userResponse.status,
      mode: adminPayload.data?.stats?.mode,
      collected: adminPayload.data?.summary?.collectedCount,
    }));
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    const createdIds = (await prisma.aiCollectedData.findMany({ select: { id: true } }))
      .map((item) => item.id)
      .filter((id) => !existingAiDataIds.has(id));
    if (createdIds.length > 0) await prisma.aiCollectedData.deleteMany({ where: { id: { in: createdIds } } });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
