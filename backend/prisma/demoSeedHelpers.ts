export async function createIfMissing<T>(
  findExisting: () => Promise<T | null>,
  create: () => Promise<T>,
): Promise<T> {
  const existing = await findExisting();
  return existing ?? create();
}

export function validateDemoSeedEnvironment(
  environment: NodeJS.ProcessEnv,
  databaseUrl: string,
): { databaseName: string } {
  const nodeEnvironment = environment.NODE_ENV || 'development';
  if (nodeEnvironment === 'production') {
    throw new Error('Demo seed is disabled when NODE_ENV=production.');
  }
  if (nodeEnvironment !== 'development' && nodeEnvironment !== 'demo') {
    throw new Error('Demo seed requires NODE_ENV=development or NODE_ENV=demo.');
  }
  if (
    environment.SCAMCHECK_DEMO_SEED_ENV !== 'development'
    && environment.SCAMCHECK_DEMO_SEED_ENV !== 'demo'
  ) {
    throw new Error('Set SCAMCHECK_DEMO_SEED_ENV to development or demo before seeding.');
  }

  let target: URL;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (target.protocol !== 'postgresql:' && target.protocol !== 'postgres:') {
    throw new Error('Demo seed requires a PostgreSQL DATABASE_URL.');
  }

  const databaseName = decodeURIComponent(target.pathname.replace(/^\/+/, ''));
  if (!target.hostname || !databaseName || databaseName.includes('/')) {
    throw new Error('DATABASE_URL must identify a database and host.');
  }

  const targetIdentity = `${target.hostname.toLowerCase()}${target.port ? `:${target.port}` : ''}/${databaseName}`;
  if (environment.SCAMCHECK_DEMO_SEED_CONFIRM !== targetIdentity) {
    throw new Error(
      `Database target is not confirmed. Set SCAMCHECK_DEMO_SEED_CONFIRM to the exact host/database identity: ${targetIdentity}`,
    );
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
  if (
    !localHosts.has(target.hostname.toLowerCase())
    && environment.SCAMCHECK_DEMO_SEED_REMOTE_CONFIRM !== targetIdentity
  ) {
    throw new Error(
      `Remote database requires a second confirmation. Set SCAMCHECK_DEMO_SEED_REMOTE_CONFIRM to: ${targetIdentity}`,
    );
  }

  return { databaseName };
}
