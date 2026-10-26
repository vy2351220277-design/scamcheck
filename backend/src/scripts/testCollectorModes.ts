import assert from 'node:assert/strict';
import { prisma } from '../config/database';
import { getCollectorMode, getConfiguredCollectorSource } from '../ai_collector/config';
import { aiCollectorService } from '../ai_collector/service';

async function main() {
  const originalSource = process.env.AI_COLLECTOR_DEFAULT_SOURCE;

  process.env.AI_COLLECTOR_DEFAULT_SOURCE = 'mock';
  assert.equal(getConfiguredCollectorSource(), 'mock');
  assert.equal(getCollectorMode(getConfiguredCollectorSource()), 'MOCK');

  const firstRun = aiCollectorService.run('mock');
  const overlappingRun = aiCollectorService.run('mock');
  const [firstResult, overlappingResult] = await Promise.all([firstRun, overlappingRun]);

  assert.strictEqual(firstResult, overlappingResult, 'overlapping runs must join the active collector job');
  assert.equal(firstResult.stats.mode, 'MOCK');
  assert.ok(firstResult.stats.sourceResults.some((source) => source.source === 'MOCK'));

  process.env.AI_COLLECTOR_DEFAULT_SOURCE = 'website';
  assert.equal(getConfiguredCollectorSource(), 'website');
  assert.equal(getCollectorMode(getConfiguredCollectorSource()), 'LIVE');

  if (originalSource === undefined) delete process.env.AI_COLLECTOR_DEFAULT_SOURCE;
  else process.env.AI_COLLECTOR_DEFAULT_SOURCE = originalSource;

  console.log(JSON.stringify({
    mockMode: true,
    liveMode: true,
    overlapGuard: true,
    mockCollected: firstResult.stats.collectedCount,
    mockSaved: firstResult.stats.savedCount,
    mockDuplicates: firstResult.stats.duplicateCount,
  }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
