import assert from 'node:assert/strict';
import { buildEntityTimeline, EntityTimelineInput } from '../services/entityTimeline.service';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-08T00:00:00.000Z');

function base(overrides: Partial<EntityTimelineInput> = {}): EntityTimelineInput {
  return {
    createdAt,
    updatedAt,
    status: 'PENDING',
    aiAnalysis: null,
    votes: [],
    comments: [],
    reports: [],
    evidence: [],
    ...overrides,
  };
}

const empty = buildEntityTimeline(base());
assert.equal(empty.length, 1);
assert.equal(empty[0].type, 'ENTITY_CREATED');

const timeline = buildEntityTimeline(base({
  status: 'VERIFIED',
  aiAnalysis: { scamType: 'PHISHING', confidence: 91, reasons: ['hidden'], evidenceSnippets: ['secret'] },
  votes: [{ voteType: 'SCAM', createdAt: new Date('2026-01-02T00:00:00.000Z') }],
  comments: [{ createdAt: new Date('2026-01-03T00:00:00.000Z') }],
  reports: [
    { status: 'APPROVED', createdAt: new Date('2026-01-04T00:00:00.000Z') },
    { status: 'PENDING', createdAt: new Date('2026-01-05T00:00:00.000Z') },
    { status: 'REJECTED', createdAt: new Date('2026-01-06T00:00:00.000Z') },
  ],
  evidence: [{ createdAt: new Date('2026-01-07T00:00:00.000Z') }],
}));

assert.deepEqual(timeline.map((event) => event.type), [
  'AI_ANALYSIS',
  'ADMIN_APPROVED',
  'EVIDENCE_ADDED',
  'REPORT_SUBMITTED',
  'COMMENT',
  'VOTE',
  'ENTITY_CREATED',
]);
assert.equal(timeline.filter((event) => event.type === 'REPORT_SUBMITTED').length, 1);
assert.equal(timeline.find((event) => event.type === 'AI_ANALYSIS')?.description?.includes('PHISHING'), true);
assert.equal(timeline.find((event) => event.type === 'AI_ANALYSIS')?.description?.includes('91%'), true);
assert.ok(timeline.every((event, index) => index === 0 || event.timestamp <= timeline[index - 1].timestamp));
assert.ok(!JSON.stringify(timeline).includes('hidden'));
assert.ok(!JSON.stringify(timeline).includes('secret'));

const rejected = buildEntityTimeline(base({ status: 'REJECTED' }));
assert.equal(rejected.some((event) => event.type === 'ADMIN_REJECTED'), true);
assert.equal(rejected.some((event) => event.type === 'ADMIN_APPROVED'), false);

console.log('Entity timeline cases passed: empty, creation, vote, comment, evidence, AI, admin status, filtering, sorting, privacy');
