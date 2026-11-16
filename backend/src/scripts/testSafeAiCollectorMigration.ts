import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getLegacyMigrationAction,
  isMigrationExecutionApproved,
} from '../ai_collector/migrationSafety';

const migrationPath = resolve(
  process.cwd(),
  'prisma/migrations/20261117045100_preserve_ai_collector_rows/migration.sql',
);
const migration = readFileSync(migrationPath, 'utf8');

assert.doesNotMatch(migration, /\bDELETE\s+FROM\s+"ai_collected_data"/i);
assert.doesNotMatch(migration, /\bTRUNCATE\b|\bDROP\s+TABLE\b/i);
assert.doesNotMatch(migration, /LEFT\s*\([^)]*content/i);
assert.doesNotMatch(migration, /SET\s+"content"\s*=/i);
assert.match(migration, /ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT/);
assert.match(migration, /NULLIF\(BTRIM\("dedupe_key"\), ''\)/);
assert.match(migration, /':legacy:' \|\| item\."id"::TEXT/);
assert.match(migration, /ranked AS \([\s\S]*?FROM candidate_keys\s*\)/i);
assert.match(migration, /ROW_NUMBER\(\) OVER \(PARTITION BY "dedupe_key" ORDER BY "id"\)/);
assert.match(migration, /replacement_key := 'legacy:'[\s\S]*?WHERE "dedupe_key" = replacement_key/);
assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "ai_collected_data_dedupe_key_key"/);
assert.equal(isMigrationExecutionApproved('true'), true);
assert.equal(isMigrationExecutionApproved('false'), false);
assert.equal(isMigrationExecutionApproved(undefined), false);

const safePendingState = {
  legacyMigrationState: 'pending' as const,
  aiDataTableExists: true,
  aiDataRowCount: 2n,
  legacyArtifactsExist: false,
  prerequisitesApplied: true,
  operatorApproved: false,
};
assert.equal(getLegacyMigrationAction(safePendingState), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  operatorApproved: true,
}), 'resolve_legacy');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyMigrationState: 'applied',
}), 'continue');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyMigrationState: 'failed',
  operatorApproved: true,
}), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyMigrationState: 'rolled_back',
  operatorApproved: true,
}), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyArtifactsExist: true,
  operatorApproved: true,
}), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  prerequisitesApplied: false,
  operatorApproved: true,
}), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyMigrationState: 'unknown',
}), 'block');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  legacyMigrationState: 'pending',
  aiDataRowCount: 0n,
  operatorApproved: false,
}), 'continue');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  aiDataTableExists: true,
  aiDataRowCount: 0n,
  legacyArtifactsExist: false,
}), 'continue');
assert.equal(getLegacyMigrationAction({
  ...safePendingState,
  aiDataTableExists: false,
  aiDataRowCount: 0n,
  legacyArtifactsExist: false,
  legacyMigrationState: 'unknown',
}), 'continue');

console.log('Safe AI data migration checks passed: no row deletion/truncation, unique legacy keys, and deploy guard.');
