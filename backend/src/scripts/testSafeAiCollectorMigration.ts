import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { shouldBlockLegacyDedupeMigration } from '../ai_collector/migrationSafety';

const migrationPath = resolve(
  process.cwd(),
  'prisma/migrations/20261117045100_preserve_ai_collector_rows/migration.sql',
);
const migration = readFileSync(migrationPath, 'utf8');

assert.doesNotMatch(migration, /\bDELETE\s+FROM\s+"ai_collected_data"/i);
assert.doesNotMatch(migration, /LEFT\s*\([^)]*content/i);
assert.match(migration, /ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT/);
assert.match(migration, /':legacy:' \|\| item\."id"::TEXT/);
assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "ai_collected_data_dedupe_key_key"/);

assert.equal(shouldBlockLegacyDedupeMigration({
  legacyMigrationApplied: false,
  aiDataTableExists: true,
  aiDataRowCount: 2n,
}), true);
assert.equal(shouldBlockLegacyDedupeMigration({
  legacyMigrationApplied: true,
  aiDataTableExists: true,
  aiDataRowCount: 2n,
}), false);
assert.equal(shouldBlockLegacyDedupeMigration({
  legacyMigrationApplied: false,
  aiDataTableExists: false,
  aiDataRowCount: 0n,
}), false);
assert.equal(shouldBlockLegacyDedupeMigration({
  legacyMigrationApplied: false,
  aiDataTableExists: true,
  aiDataRowCount: 0n,
}), false);

console.log('Safe AI data migration checks passed: no row deletion/truncation, unique legacy keys, and deploy guard.');
