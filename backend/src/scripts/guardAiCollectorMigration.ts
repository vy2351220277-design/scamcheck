import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { shouldBlockLegacyDedupeMigration } from '../ai_collector/migrationSafety';

const LEGACY_MIGRATION = '20261117045000_collector_dedup_and_articles';
const prisma = new PrismaClient();

async function main() {
  const [migrationTable] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('public."_prisma_migrations"') IS NOT NULL AS "exists"
  `;
  let legacyMigrationApplied = false;

  if (migrationTable.exists) {
    const migrations = await prisma.$queryRaw<Array<{ finished_at: Date | null }>>`
      SELECT "finished_at"
      FROM "_prisma_migrations"
      WHERE "migration_name" = ${LEGACY_MIGRATION}
      ORDER BY "started_at" DESC
      LIMIT 1
    `;
    legacyMigrationApplied = migrations.some((migration) => migration.finished_at !== null);
  }

  const [aiDataTable] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('public.ai_collected_data') IS NOT NULL AS "exists"
  `;
  let aiDataRowCount = 0n;

  if (aiDataTable.exists) {
    const [result] = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) AS "count" FROM "ai_collected_data"
    `;
    aiDataRowCount = result.count;
  }

  if (shouldBlockLegacyDedupeMigration({
    legacyMigrationApplied,
    aiDataTableExists: aiDataTable.exists,
    aiDataRowCount,
  })) {
    throw new Error(
      `Blocked Prisma deployment: ${LEGACY_MIGRATION} is pending while ai_collected_data contains rows. `
      + 'Back up the database, inspect migration status, then mark the legacy migration as applied only '
      + 'to use the row-preserving replacement migration before retrying deployment.',
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'AI data migration guard failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
