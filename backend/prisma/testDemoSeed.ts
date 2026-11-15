import assert from 'node:assert/strict';
import { EntityType } from '@prisma/client';
import {
  DEMO_AI_DATA,
  DEMO_COMMENTS,
  DEMO_ENTITIES,
  DEMO_MARKER,
  DEMO_REPLIES,
  DEMO_USERS,
  DEMO_VOTES,
} from './demoSeedData';
import { createIfMissing, validateDemoSeedEnvironment } from './demoSeedHelpers';

async function main(): Promise<void> {
  assert.equal(DEMO_USERS.length, 20);
  assert.equal(DEMO_ENTITIES.length, 30);
  assert.equal(DEMO_ENTITIES.filter((entity) => entity.type === EntityType.PHONE).length, 10);
  assert.equal(DEMO_ENTITIES.filter((entity) => entity.type === EntityType.BANK).length, 10);
  assert.equal(DEMO_ENTITIES.filter((entity) => entity.type === EntityType.EMAIL).length, 10);
  assert.equal(new Set(DEMO_USERS.map((user) => user.email)).size, DEMO_USERS.length);
  assert.equal(new Set(DEMO_USERS.map((user) => user.username)).size, DEMO_USERS.length);
  assert.equal(new Set(DEMO_ENTITIES.map((entity) => `${entity.type}:${entity.value}`)).size, DEMO_ENTITIES.length);
  assert(DEMO_USERS.every((user) => user.email.endsWith('@scamcheck.test')));
  assert(DEMO_ENTITIES.every((entity) => entity.title.startsWith(`${DEMO_MARKER} `)));
  assert(DEMO_ENTITIES.every((entity) => entity.description.startsWith(`${DEMO_MARKER} `)));
  assert(DEMO_ENTITIES.filter((entity) => entity.type === EntityType.PHONE).every((entity) => entity.value.includes('•')));
  assert(DEMO_ENTITIES.filter((entity) => entity.type === EntityType.EMAIL).every((entity) => entity.value.endsWith('@example.test')));
  assert.equal(DEMO_COMMENTS.length, 60);
  assert(DEMO_COMMENTS.every((comment) => comment.content.startsWith(`${DEMO_MARKER} `)));
  assert.equal(DEMO_REPLIES.length, 30);
  assert(DEMO_REPLIES.every((reply) => reply.replyContent.startsWith(`${DEMO_MARKER} `)));
  assert.equal(DEMO_AI_DATA.length, 5);
  assert(DEMO_AI_DATA.every((item) => item.source === 'DEMO' && item.value.endsWith('@example.test')));
  assert(DEMO_VOTES.some(({ votes }) => votes.length === 0));
  assert(DEMO_VOTES.some(({ votes }) => votes.length > 0));
  assert(DEMO_VOTES.every(({ votes }) => new Set(votes.map(({ userIndex }) => userIndex)).size === votes.length));
  assert.deepEqual(
    new Set(DEMO_VOTES.flatMap(({ votes }) => votes.map(({ voteType }) => voteType))),
    new Set(['SCAM', 'SAFE', 'UNKNOWN']),
  );

  const confirmedTarget = {
    NODE_ENV: 'development',
    SCAMCHECK_DEMO_SEED_ENV: 'demo',
    SCAMCHECK_DEMO_SEED_CONFIRM: 'localhost:5432/scamcheck-demo',
  };
  assert.deepEqual(
    validateDemoSeedEnvironment(
      confirmedTarget,
      'postgresql://demo:unused@localhost:5432/scamcheck-demo?schema=public',
    ),
    { databaseName: 'scamcheck-demo' },
  );
  assert.throws(
    () => validateDemoSeedEnvironment({ ...confirmedTarget, NODE_ENV: 'production' }, 'postgresql://demo@localhost/scamcheck-demo'),
    /disabled when NODE_ENV=production/,
  );
  assert.throws(
    () => validateDemoSeedEnvironment({ ...confirmedTarget, SCAMCHECK_DEMO_SEED_CONFIRM: 'localhost:5432/other' }, 'postgresql://demo@localhost:5432/scamcheck-demo'),
    /Database target is not confirmed/,
  );
  assert.throws(
    () => validateDemoSeedEnvironment({
      NODE_ENV: 'demo',
      SCAMCHECK_DEMO_SEED_ENV: 'demo',
      SCAMCHECK_DEMO_SEED_CONFIRM: 'db.example.test/scamcheck-demo',
    }, 'postgresql://demo@db.example.test/scamcheck-demo'),
    /Remote database requires a second confirmation/,
  );

  let inserted = 0;
  const existing: { id: number } | null = null;
  const insertOnce = () => createIfMissing(
    async () => existing ?? (inserted ? { id: inserted } : null),
    async () => ({ id: ++inserted }),
  );
  assert.deepEqual(await insertOnce(), { id: 1 });
  assert.deepEqual(await insertOnce(), { id: 1 });
  assert.equal(inserted, 1, 'running the insert helper twice must not create duplicates');

  console.log('Demo seed data and safety checks passed.');
}

void main();
