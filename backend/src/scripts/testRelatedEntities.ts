import assert from 'node:assert/strict';
import { EntityType } from '@prisma/client';
import { buildRelatedEntities, RelatedEntitiesInput } from '../services/relatedEntities.service';

const date = (day: number) => new Date(`2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`);
const source = (sourceUrl: string | null, day = 1) => ({ sourceUrl, createdAt: date(day) });
const candidates = [
  { id: 2, type: EntityType.BANK, value: '123456789', title: 'Bank B', severity: 'HIGH', status: 'VERIFIED' },
  { id: 3, type: EntityType.EMAIL, value: 'test@example.com', title: 'Email C', severity: 'MEDIUM', status: 'VERIFIED' },
  { id: 4, type: EntityType.PHONE, value: '0900000000', title: 'Phone D', severity: 'LOW', status: 'VERIFIED' },
  { id: 5, type: EntityType.BANK, value: '999999999', title: 'Pending bank', severity: 'HIGH', status: 'PENDING' },
  { id: 6, type: EntityType.BANK, value: '888888888', title: 'Rejected bank', severity: 'HIGH', status: 'REJECTED' },
  { id: 7, type: 'DOMAIN' as EntityType, value: 'example.test', title: 'Domain', severity: 'HIGH', status: 'VERIFIED' },
];

function input(overrides: Partial<RelatedEntitiesInput> = {}): RelatedEntitiesInput {
  return {
    currentEntity: { id: 1, type: EntityType.PHONE, value: '0901234567' },
    candidates,
    approvedReports: [],
    approvedAiData: [],
    currentSources: [],
    candidateSources: [],
    ...overrides,
  };
}

assert.deepEqual(buildRelatedEntities(input()), []);
assert.equal(buildRelatedEntities(input({ approvedReports: [{ content: 'Cảnh báo 0901234567 liên quan STK 123456789.', createdAt: date(2) }] })).length, 1);
assert.deepEqual(buildRelatedEntities(input({ approvedReports: [{ content: '0901234567 và STK 123456789.', createdAt: date(2) }], candidates: candidates.map((candidate) => ({ ...candidate, status: candidate.id === 2 ? 'PENDING' : candidate.status })) })), []);
assert.deepEqual(buildRelatedEntities(input({ approvedReports: [{ content: '0901234567 và STK 999999999.', createdAt: date(2) }] })), []);

const aiRelation = buildRelatedEntities(input({ approvedAiData: [{ content: '0901234567 dùng cùng email test@example.com.', source: 'VTrust', sourceUrl: 'https://vtrust.test/a', collectedAt: date(3) }] }));
assert.equal(aiRelation[0].relationTypes[0], 'AI_SOURCE_CONTEXT');
assert.equal(aiRelation[0].entity.id, 3);

const shared = buildRelatedEntities(input({ currentSources: [source('https://source.test/a', 4)], candidateSources: [{ entityId: 2, ...source('https://source.test/a', 5) }] }));
assert.deepEqual(shared[0].relationTypes, ['SHARED_SOURCE_URL']);
assert.equal(shared[0].latestTimestamp.toISOString(), date(5).toISOString());
assert.deepEqual(buildRelatedEntities(input({ currentSources: [source('https://source.test/a')], candidateSources: [{ entityId: 2, ...source('https://source.test/b') }] })), []);
assert.deepEqual(buildRelatedEntities(input({ candidateSources: [{ entityId: 2, ...source(null) }] })), []);

const merged = buildRelatedEntities(input({
  approvedReports: [{ content: '0901234567 và STK 123456789.', createdAt: date(2) }],
  approvedAiData: [{ content: '0901234567 và STK 123456789.', source: 'VTrust', sourceUrl: null, collectedAt: date(3) }],
  currentSources: [source('https://source.test/a', 1)],
  candidateSources: [{ entityId: 2, ...source('https://source.test/a', 4) }, { entityId: 2, ...source('https://source.test/a', 5) }],
}));
assert.equal(merged.length, 1);
assert.deepEqual(merged[0].relationTypes.sort(), ['AI_SOURCE_CONTEXT', 'REPORT_CONTEXT', 'SHARED_SOURCE_URL'].sort());
assert.equal(merged[0].latestTimestamp.toISOString(), date(5).toISOString());
assert.equal(JSON.stringify(merged).includes('Cảnh báo'), false);
assert.equal(JSON.stringify(merged).includes('VTrust'), false);
assert.equal(JSON.stringify(merged).includes('DOMAIN'), false);

const sorted = buildRelatedEntities(input({
  approvedReports: [{ content: '0901234567 và STK 123456789.', createdAt: date(2) }, { content: '0901234567 và test@example.com.', createdAt: date(6) }],
}));
assert.deepEqual(sorted.map((item) => item.entity.id), [3, 2]);
assert.ok(sorted.every((item, index) => index === 0 || item.latestTimestamp <= sorted[index - 1].latestTimestamp));
assert.equal(buildRelatedEntities(input({ approvedReports: [{ content: '0901234567 và example.test.', createdAt: date(7) }] })).some((item) => item.entity.type === ('DOMAIN' as EntityType)), false);

console.log('Related entity cases passed: empty, context, status, source, merge, dedup, normalization, sorting, privacy, DOMAIN exclusion');
