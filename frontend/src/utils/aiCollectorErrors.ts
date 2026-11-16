import type { AiCollectorStatus, AiDataItem } from '../api';

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAiDataItem(value: unknown): value is AiDataItem {
  if (!isRecord(value)) return false;
  return typeof value.id === 'number'
    && ['PHONE', 'BANK', 'EMAIL'].includes(String(value.type))
    && typeof value.value === 'string'
    && typeof value.content === 'string'
    && typeof value.source === 'string'
    && ['LOW', 'MEDIUM', 'HIGH'].includes(String(value.aiScore))
    && ['PENDING', 'APPROVED', 'REJECTED'].includes(String(value.status))
    && typeof value.collectedAt === 'string'
    && typeof value.createdAt === 'string';
}

function isCollectorSourceResult(value: unknown): value is AiCollectorStatus['sourceResults'][number] {
  if (!isRecord(value)) return false;
  return typeof value.source === 'string'
    && ['SUCCESS', 'EMPTY', 'FAILED'].includes(String(value.status))
    && typeof value.collectedCount === 'number';
}

function isAiCollectorStatus(value: unknown): value is AiCollectorStatus {
  if (!isRecord(value)) return false;
  return ['MOCK', 'LIVE'].includes(String(value.mode))
    && ['mock', 'website', 'facebook', 'threads', 'all'].includes(String(value.configuredSource))
    && typeof value.isRunning === 'boolean'
    && typeof value.collectedCount === 'number'
    && typeof value.extractedCount === 'number'
    && typeof value.relevantCount === 'number'
    && typeof value.lowConfidenceCount === 'number'
    && typeof value.duplicateCount === 'number'
    && typeof value.errorCount === 'number'
    && typeof value.pendingCount === 'number'
    && typeof value.savedCount === 'number'
    && typeof value.skippedCount === 'number'
    && Array.isArray(value.sourceResults)
    && value.sourceResults.every(isCollectorSourceResult);
}

export function parseAdminAiDataResponse(response: unknown) {
  const body = isRecord(response) ? response.data : null;
  const payload = isRecord(body) ? body.data : null;
  const pagination = isRecord(payload) ? payload.pagination : null;

  if (!isRecord(payload)
    || !Array.isArray(payload.items)
    || !payload.items.every(isAiDataItem)
    || !isRecord(pagination)
    || typeof pagination.total !== 'number'
    || !Number.isFinite(pagination.total)) {
    throw new Error('API trả về dữ liệu AI không đúng định dạng.');
  }

  return { items: payload.items, total: pagination.total };
}

export function parseAiCollectorStatusResponse(response: unknown): AiCollectorStatus {
  const body = isRecord(response) ? response.data : null;
  const payload = isRecord(body) ? body.data : null;
  if (!isAiCollectorStatus(payload)) {
    throw new Error('API trả về trạng thái AI Collector không đúng định dạng.');
  }
  return payload;
}

export function getAiCollectorErrorMessage(error: unknown, fallback: string) {
  const details = isRecord(error) ? error : {};
  const response = isRecord(details.response) ? details.response : null;
  const status = response && typeof response.status === 'number' ? response.status : null;
  const code = typeof details.code === 'string' ? details.code : '';
  const responseData = response && isRecord(response.data) ? response.data : null;
  const serverMessage = responseData && typeof responseData.message === 'string'
    ? responseData.message
    : '';

  if (status === 401) return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403) return 'Tài khoản hiện tại không có quyền quản trị để truy cập chức năng này.';
  if (status === 429) return 'API đang giới hạn yêu cầu. Vui lòng đợi một chút rồi thử lại.';
  if (status !== null && status >= 500) {
    return `Máy chủ gặp lỗi khi xử lý yêu cầu (HTTP ${status})${serverMessage ? `: ${serverMessage}` : '.'}`;
  }
  if (status !== null) return serverMessage || `Yêu cầu thất bại (HTTP ${status}).`;
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return 'Yêu cầu hết thời gian chờ. Dịch vụ có thể đang khởi động; hãy thử lại.';
  }
  if (details.request) return 'Không thể kết nối tới API. Kiểm tra kết nối mạng hoặc thử lại sau.';
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
