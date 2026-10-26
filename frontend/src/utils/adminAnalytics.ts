export function safePercentage(value: number) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

export function formatAnalyticsPercentage(value: number) {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
}

export function timelineBarHeight(value: number, maximum: number) {
  if (value <= 0 || maximum <= 0 || !Number.isFinite(value) || !Number.isFinite(maximum)) return 0;
  return Math.max(8, Math.round((value / maximum) * 100));
}
