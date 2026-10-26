import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createEntityWithReportValidation } from '../validators';
import { validate } from '../utils/helpers';

interface ValidationErrorBody {
  success: boolean;
  message?: string;
  errors?: Array<{ path?: string; msg?: string }>;
}

async function main() {
  const app = express();
  app.use(express.json());
  app.post('/validate', validate(createEntityWithReportValidation), (_req, res) => {
    res.json({ success: true });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const submit = async (body: Record<string, string>) => {
    const response = await fetch(`${baseUrl}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { response, body: await response.json() as ValidationErrorBody };
  };

  try {
    const validReports = [
      { type: 'PHONE', value: '0901234567' },
      { type: 'BANK', value: '123456789012' },
      { type: 'EMAIL', value: 'canhbao@example.com' },
    ];

    for (const report of validReports) {
      const result = await submit({
        ...report,
        title: 'Cảnh báo giả mạo',
        description: 'Nội dung mô tả có đủ độ dài yêu cầu.',
        severity: 'MEDIUM',
      });
      assert.equal(result.response.status, 200, `${report.type} report should pass validation`);
    }

    const blankOptionalSource = await submit({
      type: 'PHONE',
      value: '0901234567',
      title: 'Cảnh báo giả mạo',
      description: 'Nội dung mô tả có đủ độ dài yêu cầu.',
      severity: 'MEDIUM',
      sourceType: '',
      sourceUrl: '',
      sourceDescription: '',
    });
    assert.equal(blankOptionalSource.response.status, 200, 'blank optional source fields should be accepted');

    const invalid = await submit({
      type: 'PHONE',
      value: '',
      title: 'ab',
      description: 'ngắn',
      severity: 'MEDIUM',
      sourceType: 'WEBSITE',
      sourceUrl: 'javascript:alert(1)',
    });
    assert.equal(invalid.response.status, 400);
    const errors = new Map(invalid.body.errors?.map((error) => [error.path, error.msg]));
    assert.equal(errors.get('value'), 'Giá trị không được để trống');
    assert.equal(errors.get('title'), 'Tiêu đề phải từ 3-200 ký tự');
    assert.equal(errors.get('description'), 'Mô tả phải có ít nhất 10 ký tự');
    assert.equal(errors.get('sourceUrl'), 'Đường dẫn nguồn phải là URL HTTP(S) hợp lệ');

    console.log(JSON.stringify({
      validReports: validReports.map(({ type }) => type),
      blankOptionalSource: true,
      fieldErrors: [...errors.keys()],
      httpSourceUrlOnly: true,
    }));
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
