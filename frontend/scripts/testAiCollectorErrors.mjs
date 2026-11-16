import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getAiCollectorErrorMessage, parseAdminAiDataResponse } from '../src/utils/aiCollectorErrors.ts';

const item = {
  id: 1,
  type: 'PHONE',
  value: '0901234567',
  content: 'Public warning',
  source: 'FIXTURE',
  aiScore: 'MEDIUM',
  status: 'PENDING',
  collectedAt: '2026-11-17T00:00:00.000Z',
  createdAt: '2026-11-17T00:00:00.000Z',
};

assert.deepEqual(
  parseAdminAiDataResponse({ data: { success: true, data: { items: [item], pagination: { total: 1 } } } }),
  { items: [item], total: 1 },
);
assert.deepEqual(
  parseAdminAiDataResponse({ data: { success: true, data: { items: [], pagination: { total: 0 } } } }),
  { items: [], total: 0 },
);
assert.throws(
  () => parseAdminAiDataResponse({ data: { success: true, data: { items: null } } }),
  /không đúng định dạng/,
);

assert.match(getAiCollectorErrorMessage({ response: { status: 401 } }, 'fallback'), /đăng nhập lại/);
assert.match(getAiCollectorErrorMessage({ response: { status: 403 } }, 'fallback'), /không có quyền/);
assert.match(getAiCollectorErrorMessage({ response: { status: 500, data: { message: 'Lỗi hệ thống' } } }, 'fallback'), /HTTP 500.*Lỗi hệ thống/);
assert.match(getAiCollectorErrorMessage({ response: { status: 404 } }, 'fallback'), /HTTP 404/);
assert.match(getAiCollectorErrorMessage({ response: { status: 429 } }, 'fallback'), /giới hạn yêu cầu/);
assert.match(getAiCollectorErrorMessage({ request: {} }, 'fallback'), /Không thể kết nối/);
assert.match(getAiCollectorErrorMessage({ code: 'ECONNABORTED' }, 'fallback'), /hết thời gian chờ/);

const [adminPage, apiClient, vercelConfig] = await Promise.all([
  readFile(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/api/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../vercel.json', import.meta.url), 'utf8').then(JSON.parse),
]);
assert.match(adminPage, /scanInFlight\.current\) return/);
assert.match(adminPage, /disabled=\{aiLoading\}>Thử lại/);
assert.match(adminPage, /title=\{aiFilter \? 'Không có dữ liệu AI phù hợp' : 'Chưa có dữ liệu AI'\}/);
assert.match(adminPage, /params\.status = filter/);
assert.match(adminPage, /onClick=\{\(\) => void loadAiData\(\)\}/);
assert.match(apiClient, /api\.get\('\/admin\/ai-data', \{ params, timeout: ADMIN_AI_REQUEST_TIMEOUT_MS \}\)/);
assert.ok(vercelConfig.rewrites.some(({ source, destination }) => source === '/(.*)' && destination === '/index.html'));
assert.ok(vercelConfig.rewrites.some(({ source, destination }) => source === '/api/:path*' && destination.includes('onrender.com/api/:path*')));

console.log(JSON.stringify({ validResponse: true, emptyResponse: true, malformedResponse: true, httpErrors: [401, 403, 404, 429, 500], network: true, timeout: true, retry: true, runLock: true, serverSideFilter: true, vercelRewrites: true }));
