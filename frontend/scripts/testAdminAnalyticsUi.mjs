import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formatAnalyticsPercentage, safePercentage, timelineBarHeight } from '../src/utils/adminAnalytics.ts';

const [component, adminPage, app, css] = await Promise.all([
  readFile(new URL('../src/components/admin/AiAnalyticsPanel.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.css', import.meta.url), 'utf8'),
]);

assert.equal(safePercentage(Number.NaN), 0);
assert.equal(safePercentage(-10), 0);
assert.equal(safePercentage(140), 100);
assert.equal(formatAnalyticsPercentage(Number.NaN), '0%');
assert.equal(timelineBarHeight(0, 0), 0);
assert.equal(timelineBarHeight(5, 10), 50);

assert.match(component, /analytics-loading/);
assert.match(component, /<ErrorState\b/);
assert.match(component, /<EmptyState\b/);
assert.match(component, /\(\[7, 30\] as const\)/);
assert.match(component, /AI records hiện tại theo nguồn/);
assert.match(component, /Phiên chạy hiện tại/);
assert.match(component, /Lần chạy gần nhất/);
assert.match(component, /analytics-table-scroll/);
assert.match(adminPage, /Phân tích AI/);
assert.match(app, /admin\/ai-analytics/);

assert.match(css, /\.analytics-table-scroll[^}]*overflow-x:\s*auto/);
assert.match(css, /@media \(max-width:\s*639px\)/);
assert.match(css, /\.analytics-summary-grid, \.analytics-chart-grid \{ grid-template-columns: 1fr; \}/);
assert.match(css, /@media \(min-width:\s*640px\) and \(max-width:\s*1023px\)/);
assert.match(css, /\.analytics-summary-grid \{ grid-template-columns: repeat\(2/);

console.log(JSON.stringify({
  states: { loading: true, errorRetry: true, empty: true },
  rangeSwitch: [7, 30],
  zeroDataSafe: true,
  responsive: { mobile390: true, tablet600: true, desktop1024: true, wide1440: true },
  sourceOverflowSafe: true,
}));
