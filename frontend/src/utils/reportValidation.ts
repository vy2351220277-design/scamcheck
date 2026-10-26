export type ReportType = 'PHONE' | 'BANK' | 'EMAIL';

export interface ReportFormValues {
  type: string;
  value: string;
  title: string;
  description: string;
  severity: string;
  sourceType: string;
  sourceUrl: string;
  sourceDescription: string;
}

export type ReportField = keyof ReportFormValues;
export type ReportFieldErrors = Partial<Record<ReportField, string>>;

const validTypes = new Set<ReportType>(['PHONE', 'BANK', 'EMAIL']);
const validSeverities = new Set(['LOW', 'MEDIUM', 'HIGH']);
const validSourceTypes = new Set(['FACEBOOK', 'THREADS', 'WEBSITE', 'USER', 'OTHER']);

const valueLabels: Record<ReportType, string> = {
  PHONE: 'số điện thoại',
  BANK: 'tài khoản ngân hàng',
  EMAIL: 'email',
};

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateReportForm(form: ReportFormValues): ReportFieldErrors {
  const errors: ReportFieldErrors = {};

  if (!validTypes.has(form.type as ReportType)) {
    errors.type = 'Loại thông tin không hợp lệ';
  }

  if (!form.value.trim()) {
    const label = validTypes.has(form.type as ReportType)
      ? valueLabels[form.type as ReportType]
      : 'giá trị cần cảnh báo';
    errors.value = `Vui lòng nhập ${label}`;
  }

  const titleLength = form.title.trim().length;
  if (titleLength < 3) {
    errors.title = 'Tiêu đề phải có ít nhất 3 ký tự';
  } else if (titleLength > 200) {
    errors.title = 'Tiêu đề không được vượt quá 200 ký tự';
  }

  if (form.description.trim().length < 10) {
    errors.description = 'Mô tả phải có ít nhất 10 ký tự';
  }

  if (!validSeverities.has(form.severity)) {
    errors.severity = 'Mức độ nghiêm trọng không hợp lệ';
  }

  if (form.sourceType && !validSourceTypes.has(form.sourceType)) {
    errors.sourceType = 'Loại nguồn không hợp lệ';
  }

  if (form.sourceType && form.sourceUrl.trim() && !isHttpUrl(form.sourceUrl.trim())) {
    errors.sourceUrl = 'Đường dẫn nguồn phải là URL HTTP(S) hợp lệ';
  }

  if (form.sourceType && form.sourceDescription.trim().length > 500) {
    errors.sourceDescription = 'Mô tả nguồn không được vượt quá 500 ký tự';
  }

  return errors;
}

export function createReportPayload(form: ReportFormValues): Record<string, string> {
  const payload: Record<string, string> = {
    type: form.type,
    value: form.value.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    severity: form.severity,
  };

  if (form.sourceType) {
    payload.sourceType = form.sourceType;
    if (form.sourceUrl.trim()) payload.sourceUrl = form.sourceUrl.trim();
    if (form.sourceDescription.trim()) payload.sourceDescription = form.sourceDescription.trim();
  }

  return payload;
}

interface BackendValidationError {
  msg?: unknown;
  path?: unknown;
  param?: unknown;
}

const backendFieldMap: Record<string, ReportField> = {
  type: 'type',
  value: 'value',
  title: 'title',
  description: 'description',
  reportTitle: 'title',
  reportContent: 'description',
  severity: 'severity',
  sourceType: 'sourceType',
  sourceUrl: 'sourceUrl',
  sourceDescription: 'sourceDescription',
};

export function getReportFieldErrors(error: unknown): ReportFieldErrors {
  const responseErrors = (error as {
    response?: { data?: { errors?: BackendValidationError[] } };
  })?.response?.data?.errors;

  if (!Array.isArray(responseErrors)) return {};

  return responseErrors.reduce<ReportFieldErrors>((fieldErrors, item) => {
    const backendField = typeof item.path === 'string'
      ? item.path
      : typeof item.param === 'string'
        ? item.param
        : '';
    const field = backendFieldMap[backendField];
    if (field && !fieldErrors[field] && typeof item.msg === 'string') {
      fieldErrors[field] = item.msg;
    }
    return fieldErrors;
  }, {});
}
