export function shouldBlockLegacyDedupeMigration(input: {
  legacyMigrationApplied: boolean;
  aiDataTableExists: boolean;
  aiDataRowCount: bigint;
}) {
  return !input.legacyMigrationApplied
    && input.aiDataTableExists
    && input.aiDataRowCount > 0n;
}
