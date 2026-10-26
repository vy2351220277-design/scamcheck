import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectEntityType } from '../src/utils/helpers.ts';

const [header, searchPage] = await Promise.all([
  readFile(new URL('../src/components/Header.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/SearchPage.tsx', import.meta.url), 'utf8'),
]);

assert.equal(detectEntityType('scam@example.com'), 'EMAIL');
assert.equal(detectEntityType('+84 (90) 123-4567'), 'PHONE');
assert.equal(detectEntityType('0901234567'), null, 'digits-only phone lookup must search all types');
assert.equal(detectEntityType('123456789'), null, 'digits-only bank lookup must search all types');
assert.doesNotMatch(header, /<NavLink\s+to=["']\/search["']/, 'header must not render a Search navigation item');
assert.match(searchPage, /<Navigate\s+to=["']\/["']\s+replace\s*\/>/, '/search without a usable query must redirect');
assert.doesNotMatch(searchPage, /<form\b/, 'SearchPage must not duplicate the HeaderSearch form');

console.log(JSON.stringify({
  navSearchRemoved: true,
  emptyQueryRedirect: true,
  duplicateFormRemoved: true,
  phoneBankEmailDetection: true,
}));
