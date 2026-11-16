import { spawnSync } from 'node:child_process';
import { isMigrationExecutionApproved } from '../ai_collector/migrationSafety';

function main() {
  if (!isMigrationExecutionApproved(process.env.AI_MIGRATIONS_APPROVED)) {
    console.log(JSON.stringify({
      level: 'info',
      event: 'prisma.migrate_deploy_skipped',
      reason: 'AI_MIGRATIONS_APPROVED is not true',
    }));
    return;
  }

  const executable = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(executable, ['prisma', 'migrate', 'deploy'], { stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'prisma.migrate_deploy_failed',
      errorName: result.error?.name || 'MigrationCommandFailed',
      exitCode: result.status,
    }));
    process.exitCode = 1;
  }
}

main();
