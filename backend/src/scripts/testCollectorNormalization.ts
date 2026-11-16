import assert from 'node:assert/strict';
import { EntityType } from '@prisma/client';
import {
  createArticleKey,
  createEntityKey,
  normalizePhone,
  normalizeSocialAccount,
  normalizeUrl,
} from '../ai_collector/normalizer';
import { deduplicateSignals } from '../ai_collector/deduplicator';
import { legacySources, publicSources } from '../ai_collector/sources';
import { SourceType } from '@prisma/client';

assert.equal(normalizePhone('+84 (901) 234-567'), '0901234567');
assert.equal(normalizePhone('090 123 4567'), '0901234567');
assert.equal(
  createEntityKey(EntityType.PHONE, '+84 (901) 234-567'),
  createEntityKey(EntityType.PHONE, '0901234567'),
);
assert.equal(
  createEntityKey(EntityType.BANK, '12 345-6789'),
  createEntityKey(EntityType.BANK, '123456789'),
);
assert.equal(
  normalizeUrl('HTTPS://WWW.Example.com/Warning/?utm_source=newsletter&id=8#detail'),
  'example.com/warning?id=8',
);
assert.equal(
  createArticleKey('https://www.example.com/post/?utm_campaign=x'),
  createArticleKey('http://example.com/post'),
);
assert.equal(normalizeSocialAccount('@ScamCheck'), 'scamcheck');
assert.equal(normalizeSocialAccount('https://facebook.com/ScamCheck/'), 'scamcheck');
assert.equal(normalizeSocialAccount('https://x.com/ScamCheck/status/1234'), 'scamcheck');
assert.equal(normalizeSocialAccount('https://facebook.com/profile.php?id=1234'), '1234');

const signal = {
  id: 'phone-a',
  type: EntityType.PHONE,
  value: '+84 (901) 234-567',
  content: 'Cảnh báo lừa đảo.',
  context: 'Cảnh báo lừa đảo.',
  source: 'source-a',
  sourceType: SourceType.WEBSITE,
  sourceUrl: 'https://example.com/post?utm_source=a',
  collectedAt: new Date(),
  publishedAt: null,
  classification: 'RELEVANT' as const,
  reasons: ['Cảnh báo lừa đảo'],
  aiAnalysis: null,
};
const deduped = deduplicateSignals([
  signal,
  { ...signal, id: 'phone-b', value: '0901234567', source: 'source-b' },
]);
assert.equal(deduped.duplicateCount, 1);
assert.equal(deduped.signals.length, 1);
assert.ok(
  legacySources.filter((source) => source.enabled).length + publicSources.filter((source) => source.enabled).length >= 20,
  'at least 20 verified or legacy sources should be enabled',
);

console.log('Collector normalization and stable deduplication keys passed.');
