export type LegacyMigrationState = 'applied' | 'pending' | 'failed' | 'rolled_back' | 'unknown';

export type LegacyMigrationAction = 'continue' | 'resolve_legacy' | 'block';

export function isMigrationExecutionApproved(value: string | undefined) {
  return value === 'true';
}

export function getLegacyMigrationAction(input: {
  legacyMigrationState: LegacyMigrationState;
  aiDataTableExists: boolean;
  aiDataRowCount: bigint;
  legacyArtifactsExist: boolean;
  prerequisitesApplied: boolean;
  operatorApproved: boolean;
}): LegacyMigrationAction {
  const {
    legacyMigrationState,
    aiDataTableExists,
    aiDataRowCount,
    legacyArtifactsExist,
    prerequisitesApplied,
    operatorApproved,
  } = input;

  if (legacyMigrationState === 'applied') return 'continue';
  if (legacyMigrationState === 'failed' || legacyMigrationState === 'rolled_back') return 'block';
  if (!aiDataTableExists) return 'continue';
  if (legacyMigrationState !== 'pending' || legacyArtifactsExist || !prerequisitesApplied) return 'block';
  if (aiDataRowCount === 0n) return 'continue';
  if (operatorApproved) return 'resolve_legacy';
  return 'block';
}
