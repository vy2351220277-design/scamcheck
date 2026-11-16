import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  getLegacyMigrationAction,
  isMigrationExecutionApproved,
  LegacyMigrationState,
} from '../ai_collector/migrationSafety';

const LEGACY_MIGRATION = '20261117045000_collector_dedup_and_articles';
const ROW_PRESERVING_MIGRATION = '20261117045100_preserve_ai_collector_rows';
const PREREQUISITE_MIGRATIONS = [
  '20260818100000_init',
  '20260908031613_add_ai_analysis',
  '20260921100000_add_watchlist_notifications',
];
const APPROVAL_VARIABLE = 'AI_DATA_PRESERVE_MIGRATION_APPROVED';
const prisma = new PrismaClient();

function getMigrationState(records: Array<{ finished_at: Date | null; rolled_back_at: Date | null }>): LegacyMigrationState {
  if (records.some((record) => record.finished_at !== null)) return 'applied';
  if (records.length === 0) return 'pending';

  const latest = records[0];
  return latest.rolled_back_at !== null ? 'rolled_back' : 'failed';
}

async function main() {
  const [migrationTable] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('"_prisma_migrations"') IS NOT NULL AS "exists"
  `;
  const migrationNames = [LEGACY_MIGRATION, ROW_PRESERVING_MIGRATION, ...PREREQUISITE_MIGRATIONS];
  const migrationRecords = migrationTable.exists
    ? await prisma.$queryRaw<Array<{
    migration_name: string;
    finished_at: Date | null;
    rolled_back_at: Date | null;
    started_at: Date;
  }>>`
      SELECT "migration_name", "finished_at", "rolled_back_at", "started_at"
      FROM "_prisma_migrations"
      WHERE "migration_name" IN (${Prisma.join(migrationNames)})
      ORDER BY "started_at" DESC
    `
    : [];
  const recordsByName = new Map<string, typeof migrationRecords>();
  for (const record of migrationRecords) {
    const records = recordsByName.get(record.migration_name) || [];
    records.push(record);
    recordsByName.set(record.migration_name, records);
  }
  const legacyRecords = recordsByName.get(LEGACY_MIGRATION) || [];
  const replacementRecords = recordsByName.get(ROW_PRESERVING_MIGRATION) || [];
  const legacyMigrationState = migrationTable.exists
    ? getMigrationState(legacyRecords)
    : 'unknown';
  const replacementMigrationState = migrationTable.exists
    ? getMigrationState(replacementRecords)
    : 'unknown';
  const prerequisiteStates = Object.fromEntries(PREREQUISITE_MIGRATIONS.map((name) => [
    name,
    migrationTable.exists
      ? getMigrationState(recordsByName.get(name) || [])
      : 'unknown',
  ]));
  const prerequisitesApplied = Object.values(prerequisiteStates).every((state) => state === 'applied');

  const [aiDataTable] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('ai_collected_data') IS NOT NULL AS "exists"
  `;
  const [articlesTable] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('ai_collected_articles') IS NOT NULL AS "exists"
  `;
  const requiredArticleColumns = ['url_key', 'url', 'source', 'processed_at', 'last_seen_at'];
  const existingArticleColumns = articlesTable.exists
    ? await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT "column_name"
      FROM information_schema.columns
      WHERE "table_schema" = current_schema() AND "table_name" = 'ai_collected_articles'
    `
    : [];
  const missingArticleColumns = articlesTable.exists
    ? requiredArticleColumns.filter((column) => !existingArticleColumns.some((item) => item.column_name === column))
    : requiredArticleColumns;
  let aiDataRowCount = 0n;

  if (aiDataTable.exists) {
    const [result] = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) AS "count" FROM "ai_collected_data"
    `;
    aiDataRowCount = result.count;
  }

  let existingAiDataColumns: Array<{ column_name: string; data_type: string; is_nullable: string }> = [];
  if (aiDataTable.exists) {
    const columns = await prisma.$queryRaw<Array<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>>`
      SELECT "column_name", "data_type", "is_nullable"
      FROM information_schema.columns
      WHERE "table_schema" = current_schema() AND "table_name" = 'ai_collected_data'
    `;
    existingAiDataColumns = columns;
  }
  const legacyColumns = ['dedupe_key', 'content_hash', 'last_seen_at', 'occurrence_count'];
  const existingColumnNames = existingAiDataColumns.map(({ column_name }) => column_name);
  const legacyArtifactsExist = legacyColumns.some((column) => existingColumnNames.includes(column))
    || articlesTable.exists;
  const repairableColumns = new Set([
    ...legacyColumns,
    'ai_analysis',
  ]);
  const requiredBaseColumns = [
    'id',
    'type',
    'value',
    'content',
    'source',
    'source_url',
    'ai_score',
    'status',
    'collected_at',
    'created_at',
  ];
  const missingBaseColumns = aiDataTable.exists
    ? requiredBaseColumns.filter((column) => !existingColumnNames.includes(column))
    : [];
  const missingAiColumns = aiDataTable.exists
    ? [...requiredBaseColumns, ...repairableColumns].filter((column) => !existingColumnNames.includes(column))
    : [...requiredBaseColumns, ...repairableColumns];

  const action = getLegacyMigrationAction({
    legacyMigrationState,
    aiDataTableExists: aiDataTable.exists,
    aiDataRowCount,
    legacyArtifactsExist,
    prerequisitesApplied,
    operatorApproved: process.env[APPROVAL_VARIABLE] === 'true',
  });
  const migrationsApproved = isMigrationExecutionApproved(process.env.AI_MIGRATIONS_APPROVED);

  console.log(JSON.stringify({
    level: 'info',
    event: 'prisma.ai_collector_migration_diagnostic',
    legacyMigration: LEGACY_MIGRATION,
    legacyMigrationState,
    replacementMigration: ROW_PRESERVING_MIGRATION,
    replacementMigrationState,
    prerequisiteStates,
    aiDataTableExists: aiDataTable.exists,
    aiDataRowCount: aiDataRowCount.toString(),
    legacyArtifactsExist,
    aiDataColumnsPresent: existingAiDataColumns,
    missingAiColumns,
    missingBaseColumns,
    articlesTableExists: articlesTable.exists,
    aiCollectedArticleColumnsPresent: existingArticleColumns.map(({ column_name }) => column_name),
    missingArticleColumns,
    migrationsApproved,
    action,
  }));

  if ((aiDataTable.exists && missingBaseColumns.length > 0)
    || (legacyMigrationState === 'applied' && !aiDataTable.exists)) {
    throw new Error(
      'Migration guard stopped deployment: the existing AI table does not match the base schema. '
      + 'Review the read-only migration diagnostic before changing the database.',
    );
  }

  if (action === 'block') {
    throw new Error(
      'Migration guard stopped deployment. Review the migration diagnostic and Render logs; '
      + 'do not run the legacy migration when AI data exists.',
    );
  }

  if (articlesTable.exists && missingArticleColumns.length > 0) {
    throw new Error(
      'Migration guard stopped deployment: ai_collected_articles exists with an incomplete schema. '
      + 'Review the read-only migration diagnostic before changing the database.',
    );
  }

  if (replacementMigrationState === 'applied' && (
    !aiDataTable.exists
    || missingAiColumns.length > 0
    || !articlesTable.exists
    || missingArticleColumns.length > 0
  )) {
    throw new Error(
      'Migration guard stopped deployment: an applied replacement migration does not match the live schema. '
      + 'Review the read-only migration diagnostic before changing the database.',
    );
  }

  if (!migrationsApproved && (
    !aiDataTable.exists
    || replacementMigrationState !== 'applied'
    || missingAiColumns.length > 0
    || !articlesTable.exists
  )) {
    throw new Error(
      'Migration guard stopped deployment because the database schema is not verified as current. '
      + 'Review the diagnostic and approve a migration only after backup and production checks.',
    );
  }

  if (action === 'resolve_legacy') {
    if (!migrationsApproved) {
      throw new Error(
        'Migration guard stopped deployment: AI_MIGRATIONS_APPROVED must be true before resolving a migration.',
      );
    }

    const executable = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const result = spawnSync(
      executable,
      ['prisma', 'migrate', 'resolve', '--applied', LEGACY_MIGRATION],
      { stdio: 'inherit' },
    );
    if (result.error || result.status !== 0) {
      throw new Error('Could not safely resolve the legacy migration; deployment stopped.');
    }
    console.log(JSON.stringify({
      level: 'warn',
      event: 'prisma.ai_collector_legacy_migration_resolved',
      migration: LEGACY_MIGRATION,
      replacement: '20261117045100_preserve_ai_collector_rows',
    }));
  }
}

main()
  .catch((error: unknown) => {
    const candidate = error instanceof Error ? error as Error & { code?: unknown } : null;
    console.error(JSON.stringify({
      level: 'error',
      event: 'prisma.ai_collector_migration_guard_failed',
      errorName: candidate?.name || 'UnknownError',
      errorCode: typeof candidate?.code === 'string' ? candidate.code : undefined,
    }));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
