import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app';
import { getRateLimitConfig } from '../config/rateLimit';
import { prisma } from '../config/database';

async function listen(app: ReturnType<typeof createApp>) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

function close(server: Server) {
  return new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

function login(baseUrl: string, email: string, password: string) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

async function main() {
  const roleSnapshot = await prisma.user.findMany({
    where: { email: { in: ['admin@scamcheck.vn', 'demo.user@scamcheck.test'] } },
    orderBy: { email: 'asc' },
    select: { email: true, role: { select: { name: true } } },
  });
  assert.equal(roleSnapshot.length, 2, 'rate-limit regression requires seeded admin and demo users');

  const developmentConfig = getRateLimitConfig('development', {});
  assert.equal(developmentConfig.auth.windowMs, 15 * 60 * 1000);
  assert.equal(developmentConfig.auth.max, 100);
  assert.equal(developmentConfig.api.max, 1000);

  const developmentApp = createApp({ rateLimitConfig: developmentConfig });
  assert.equal(developmentApp.get('trust proxy'), false, 'development must keep Express safe default IP handling');
  const development = await listen(developmentApp);
  try {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await login(development.baseUrl, 'admin@scamcheck.vn', 'admin123');
      assert.equal(response.status, 200, `development login ${attempt + 1} must not be rate limited`);
      const payload = await response.json() as { data?: { user?: { role?: { name?: string } } } };
      assert.equal(payload.data?.user?.role?.name, 'ADMIN');
    }

    const invalidResponse = await login(development.baseUrl, 'admin@scamcheck.vn', 'wrong-password');
    const invalidPayload = await invalidResponse.json() as { message?: string };
    assert.equal(invalidResponse.status, 401, 'wrong password must retain the existing auth response');
    assert.equal(invalidPayload.message, 'Email hoặc mật khẩu không đúng');

    const userResponse = await login(development.baseUrl, 'demo.user@scamcheck.test', 'demo1234');
    const userPayload = await userResponse.json() as { data?: { user?: { role?: { name?: string } } } };
    assert.equal(userResponse.status, 200);
    assert.equal(userPayload.data?.user?.role?.name, 'USER');
  } finally {
    await close(development.server);
  }

  const productionDefaults = getRateLimitConfig('production', {});
  assert.equal(productionDefaults.auth.windowMs, 15 * 60 * 1000);
  assert.equal(productionDefaults.auth.max, 10);
  assert.equal(productionDefaults.api.max, 300);

  const productionApp = createApp({
    rateLimitConfig: {
      ...productionDefaults,
      auth: { ...productionDefaults.auth, max: 3 },
    },
  });
  assert.equal(productionApp.get('trust proxy'), false, 'trust proxy must not be enabled implicitly');
  const production = await listen(productionApp);
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await login(production.baseUrl, 'admin@scamcheck.vn', 'wrong-password');
      assert.equal(response.status, 401);
    }

    const limitedResponse = await login(production.baseUrl, 'admin@scamcheck.vn', 'wrong-password');
    const limitedPayload = await limitedResponse.json() as { success?: boolean; message?: string };
    assert.equal(limitedResponse.status, 429);
    assert.equal(limitedPayload.success, false);
    assert.equal(limitedPayload.message, 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.');
    assert.ok(limitedResponse.headers.get('retry-after'), '429 response must preserve Retry-After');

    const healthResponse = await fetch(`${production.baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200, 'auth limiter must not consume or block the global API quota');
  } finally {
    await close(production.server);
  }

  const rolesAfter = await prisma.user.findMany({
    where: { email: { in: ['admin@scamcheck.vn', 'demo.user@scamcheck.test'] } },
    orderBy: { email: 'asc' },
    select: { email: true, role: { select: { name: true } } },
  });
  assert.deepEqual(rolesAfter, roleSnapshot, 'login and rate limiting must not change user/admin roles');

  console.log(JSON.stringify({
    development: { consecutiveLogins: 20, rateLimited: false, authMax: developmentConfig.auth.max },
    production: { configuredDefaultMax: productionDefaults.auth.max, testedMax: 3, statusAfterLimit: 429, retryAfter: true },
    auth: { validAdmin: 200, validUser: 200, invalidPassword: 401, rolesUnchanged: true },
    globalApiIndependent: true,
    trustProxy: false,
  }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
