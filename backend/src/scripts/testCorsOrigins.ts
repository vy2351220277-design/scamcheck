import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

const productionOrigin = 'https://scamcheck-sooty.vercel.app';
const previewOrigin = 'https://scamcheck-git-fix-mobile-header-search-scamcheck1.vercel.app';

async function main() {
  process.env.NODE_ENV = 'development';
  process.env.JWT_SECRET = 'cors-test-secret';
  process.env.DATABASE_URL = 'postgresql://localhost:5432/scamcheck_cors_test';
  process.env.STORAGE_DRIVER = 'local';
  process.env.FRONTEND_URL = `${productionOrigin},${previewOrigin}`;

  const { createApp } = require('../app') as typeof import('../app');
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    for (const origin of [productionOrigin, previewOrigin]) {
      const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    }

    const preflight = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: previewOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), previewOrigin);
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    assert.match(preflight.headers.get('access-control-allow-methods') || '', /POST/);
    assert.match(preflight.headers.get('access-control-allow-headers') || '', /content-type/i);

    const unlisted = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://unlisted.example' },
    });
    assert.equal(unlisted.status, 200);
    assert.equal(unlisted.headers.get('access-control-allow-origin'), null);
    assert.notEqual(unlisted.headers.get('access-control-allow-origin'), '*');

    console.log('CORS origin allowlist and credentialed preflight checks passed.');
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
