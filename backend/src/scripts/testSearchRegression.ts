import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from '../app';
import { prisma } from '../config/database';

async function main() {
  const [phone, banks, email] = await Promise.all([
    prisma.scamEntity.findFirst({ where: { type: 'PHONE', status: 'VERIFIED' }, select: { id: true, type: true, value: true } }),
    prisma.scamEntity.findMany({ where: { type: 'BANK', status: 'VERIFIED' }, select: { id: true, type: true, value: true } }),
    prisma.scamEntity.findFirst({ where: { type: 'EMAIL', status: 'VERIFIED' }, select: { id: true, type: true, value: true } }),
  ]);
  const bank = banks.find((item) => /^\d{6,20}$/.test(item.value.replace(/\s/g, ''))) || banks[0] || null;
  const samples = [phone, bank, email];
  assert.ok(samples.every(Boolean), 'search regression requires one VERIFIED PHONE, BANK, and EMAIL entity');

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;

  try {
    const results = [];
    for (const sample of samples) {
      assert.ok(sample);
      const response = await fetch(`http://127.0.0.1:${port}/api/entities/search?q=${encodeURIComponent(sample.value)}`);
      const payload = await response.json() as { data?: { items?: Array<{ id: number; type: string; value: string }> } };
      assert.equal(response.status, 200, `${sample.type} search should succeed`);
      assert.ok(payload.data?.items?.some((item) => item.id === sample.id && item.type === sample.type), `${sample.type} result should be returned without a restrictive type filter`);
      results.push({ type: sample.type, query: sample.value, status: response.status });
    }
    console.log(JSON.stringify(results));
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
