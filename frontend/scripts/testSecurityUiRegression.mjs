import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeAiAnalysis, safeHttpUrl } from '../src/utils/contentSafety.ts';

const trending = readFileSync(new URL('../src/pages/TrendingPage.tsx', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8');
const confirmDialog = readFileSync(new URL('../src/components/ui/ConfirmDialog.tsx', import.meta.url), 'utf8');
const watchlist = readFileSync(new URL('../src/pages/WatchlistPage.tsx', import.meta.url), 'utf8');
const entityCard = readFileSync(new URL('../src/components/EntityCard.tsx', import.meta.url), 'utf8');

assert.deepEqual(normalizeAiAnalysis({}), {
  scamType: 'OTHER',
  reasons: [],
  evidenceSnippets: [],
  confidence: 0,
});
assert.deepEqual(normalizeAiAnalysis({
  scamType: 123,
  reasons: ['valid', null, ''],
  evidenceSnippets: 'invalid',
  confidence: 150,
}), {
  scamType: 'OTHER',
  reasons: ['valid'],
  evidenceSnippets: [],
  confidence: 100,
});
assert.equal(normalizeAiAnalysis(null), null);

assert.equal(safeHttpUrl('https://example.test/source'), 'https://example.test/source');
assert.equal(safeHttpUrl('http://example.test/source'), 'http://example.test/source');
assert.equal(safeHttpUrl('javascript:alert(1)'), null);
assert.equal(safeHttpUrl('data:text/html,test'), null);
assert.equal(safeHttpUrl('mock://collector'), null);

assert.match(trending, /const loadTrending = useCallback/);
assert.match(trending, /onRetry=\{\(\) => void loadTrending\(\)\}/);
assert.doesNotMatch(trending, /setSortBy\(sortBy\)/);

assert.match(admin, /if \(!pendingAction \|\| actionLoading\) return/);
assert.match(admin, /if \(reviewActionKey\) return/);
assert.match(admin, /disabled=\{Boolean\(reviewActionKey\)\}/);
assert.match(admin, /loading=\{actionLoading\}/);
assert.match(confirmDialog, /disabled=\{loading\}/);
assert.match(admin, /normalizeAiAnalysis/);

assert.doesNotMatch(watchlist, /to=["']\/search["']/);
assert.match(watchlist, /to=["']\/["']/);
assert.match(entityCard, /safeHttpUrl/);
assert.match(admin, /safeSourceUrl/);

console.log('Frontend security/demo regression passed: retry, malformed AI fallback, guarded admin action, safe CTA, and HTTP(S)-only source links.');
