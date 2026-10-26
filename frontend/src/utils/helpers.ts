export function detectEntityType(value: string): 'PHONE' | 'BANK' | 'EMAIL' | null {
  const trimmed = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'EMAIL';
  const compact = trimmed.replace(/\s/g, '');

  // A digits-only value can be either a phone number or a bank account.
  // Leave it untyped so the API searches both entity types instead of
  // accidentally excluding BANK results by classifying every number as PHONE.
  if (/^\d{6,20}$/.test(compact)) return null;
  if (/^[\d\-+().]{8,}$/.test(compact)) return 'PHONE';
  return null;
}

export function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Vừa xong';
  if (diffMins < 60) return `${diffMins} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

export const TYPE_ICONS: Record<string, string> = {
  PHONE: '📱',
  BANK: '🏦',
  EMAIL: '📧',
};

export const TYPE_LABELS: Record<string, string> = {
  PHONE: 'Số điện thoại',
  BANK: 'Tài khoản ngân hàng',
  EMAIL: 'Email',
};

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  VERIFIED: 'Đã xác minh',
  REJECTED: 'Đã từ chối',
};

export function getErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi'): string {
  const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return msg || fallback;
}
