import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createReportPayload,
  getReportFieldErrors,
  validateReportForm,
} from '../src/utils/reportValidation.ts';

const baseForm = {
  type: 'PHONE',
  value: '0901234567',
  title: 'Cảnh báo giả mạo',
  description: 'Nội dung mô tả có đủ độ dài yêu cầu.',
  severity: 'MEDIUM',
  sourceType: '',
  sourceUrl: '',
  sourceDescription: '',
};

const reports = [
  baseForm,
  { ...baseForm, type: 'BANK', value: '123456789012' },
  { ...baseForm, type: 'EMAIL', value: 'canhbao@example.com' },
];
for (const report of reports) {
  assert.deepEqual(validateReportForm(report), {}, `${report.type} report should pass client validation`);
}

assert.deepEqual(createReportPayload(baseForm), {
  type: 'PHONE',
  value: '0901234567',
  title: 'Cảnh báo giả mạo',
  description: 'Nội dung mô tả có đủ độ dài yêu cầu.',
  severity: 'MEDIUM',
}, 'blank optional source fields must be omitted from the request');

const invalid = validateReportForm({
  ...baseForm,
  value: ' ',
  title: 'ab',
  description: 'ngắn',
  sourceType: 'WEBSITE',
  sourceUrl: 'javascript:alert(1)',
});
assert.equal(invalid.value, 'Vui lòng nhập số điện thoại');
assert.equal(invalid.title, 'Tiêu đề phải có ít nhất 3 ký tự');
assert.equal(invalid.description, 'Mô tả phải có ít nhất 10 ký tự');
assert.equal(invalid.sourceUrl, 'Đường dẫn nguồn phải là URL HTTP(S) hợp lệ');

const backendErrors = getReportFieldErrors({
  response: {
    data: {
      errors: [
        { path: 'title', msg: 'Tiêu đề phải từ 3-200 ký tự' },
        { path: 'description', msg: 'Mô tả phải có ít nhất 10 ký tự' },
        { path: 'sourceUrl', msg: 'Đường dẫn nguồn phải là URL HTTP(S) hợp lệ' },
      ],
    },
  },
});
assert.equal(backendErrors.title, 'Tiêu đề phải từ 3-200 ký tự');
assert.equal(backendErrors.description, 'Mô tả phải có ít nhất 10 ký tự');
assert.equal(backendErrors.sourceUrl, 'Đường dẫn nguồn phải là URL HTTP(S) hợp lệ');

const reportPage = await readFile(new URL('../src/pages/ReportPage.tsx', import.meta.url), 'utf8');
assert.match(reportPage, /getReportFieldErrors\(err\)/);
assert.match(reportPage, /<FieldError id="report-value-error"/);
assert.match(reportPage, /<FieldError id="report-title-error"/);
assert.match(reportPage, /<FieldError id="report-description-error"/);
assert.match(reportPage, /<FieldError id="report-source-url-error"/);

console.log(JSON.stringify({
  validReports: reports.map(({ type }) => type),
  optionalSourceOmitted: true,
  clientValidation: true,
  backendFieldErrorMapping: true,
  accessibleInlineErrors: true,
}));
