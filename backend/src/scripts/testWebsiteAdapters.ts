import assert from 'node:assert/strict';
import { AiScore, EntityType, SourceType } from '@prisma/client';
import { prisma } from '../config/database';
import { classifySignals } from '../ai_collector/classifier';
import { deduplicateSignals } from '../ai_collector/deduplicator';
import { extractSignals } from '../ai_collector/extractor';
import { AiCollectorRepository, isPersistableSignal } from '../ai_collector/repository';
import { scoreSignals } from '../ai_collector/scorer';
import { CheckAdUyTinAdapter } from '../ai_collector/collectors/check_ad_uy_tin_adapter';
import { AnToanThongTinAdapter } from '../ai_collector/collectors/an_toan_thong_tin_adapter';
import { ChongLuaDao247Adapter } from '../ai_collector/collectors/chong_lua_dao_247_adapter';
import { ScamVNAdapter } from '../ai_collector/collectors/scam_vn_adapter';
import { VTrustAdapter } from '../ai_collector/collectors/vtrust_adapter';
import { TinNhiemMangAdapter } from '../ai_collector/collectors/tin_nhiem_mang_adapter';
import { TraCuuSoAdapter } from '../ai_collector/collectors/tra_cuu_so_adapter';
import { TraCuuSoLaAdapter } from '../ai_collector/collectors/tra_cuu_so_la_adapter';
import { TraCuuSDTAdapter } from '../ai_collector/collectors/tra_cuu_sdt_adapter';
import { OneTouchAdapter } from '../ai_collector/collectors/one_touch_adapter';
import { Fetcher } from '../ai_collector/collectors/website_source_adapter';
import { oneTouchBenignFixtureHtml, websiteFixtureHtml, websiteFixtureRobots } from '../ai_collector/fixtures/website_fixtures';
import { ScoredSignal } from '../ai_collector/types';

const fixtureFetcher: Fetcher = async (url) => ({
  ok: true,
  status: 200,
  contentType: url.endsWith('/robots.txt') ? 'text/plain' : 'text/html',
  text: async () => url.endsWith('/robots.txt') ? websiteFixtureRobots : websiteFixtureHtml,
});

async function main() {
  const adapters = [
    ['SCAM_VN', new ScamVNAdapter(fixtureFetcher)],
    ['AN_TOAN_THONG_TIN', new AnToanThongTinAdapter(fixtureFetcher)],
    ['VTRUST', new VTrustAdapter(fixtureFetcher)],
    ['CHECKADUYTIN', new CheckAdUyTinAdapter(fixtureFetcher)],
    ['CHONG_LUA_DAO_247', new ChongLuaDao247Adapter(fixtureFetcher)],
    ['TIN_NHIEM_MANG', new TinNhiemMangAdapter(fixtureFetcher)],
    ['TRA_CUU_SO', new TraCuuSoAdapter(fixtureFetcher)],
    ['TRA_CUU_SO_LA', new TraCuuSoLaAdapter(fixtureFetcher)],
    ['TRA_CUU_SDT', new TraCuuSDTAdapter(fixtureFetcher)],
    ['ONE_TOUCH', new OneTouchAdapter(fixtureFetcher)],
  ] as const;
  const collected = [];
  for (const [name, adapter] of adapters) {
    const items = await adapter.collect();
    assert.ok(items.length > 0, `${name} fixture should collect an item`);
    assert.ok(items.every((item) => item.source === name), `${name} source metadata should be preserved`);
    assert.ok(items.every((item) => (item.title || '').length <= 200), `${name} title should be bounded`);
    assert.ok(items.every((item) => item.content.length <= 1000), `${name} content should be bounded`);
    assert.ok(items.every((item) => !/navigation|footer|sidebar|menu/i.test(item.content)), `${name} chrome should be removed`);
    assert.equal(adapter.getLastRunStatus(), 'AVAILABLE', `${name} fixture should remain available`);
    collected.push(...items);
  }

  const unavailableAdapter = new ScamVNAdapter(async () => { throw new Error('fixture source unavailable'); });
  const unavailableItems = await unavailableAdapter.collect();
  assert.equal(unavailableItems.length, 0, 'an unavailable source should not crash the collector');
  assert.equal(unavailableAdapter.getLastRunStatus(), 'UNAVAILABLE');

  const extracted = extractSignals(collected);
  assert.ok(extracted.some((signal) => signal.type === EntityType.PHONE && signal.value === '0901234567'));
  assert.ok(extracted.some((signal) => signal.type === EntityType.EMAIL && signal.value === 'scam.fixture@example.test'));
  assert.ok(extracted.some((signal) => signal.type === EntityType.BANK && signal.value === '123456789'));

  const classified = classifySignals(extracted);
  assert.ok(classified.some((signal) => signal.classification === 'RELEVANT'));
  const deduped = deduplicateSignals(classified.filter((signal) => signal.classification === 'RELEVANT'));
  assert.ok(deduped.duplicateCount > 0, 'shared fixture signals should deduplicate');
  const scored = scoreSignals(deduped.signals);
  assert.ok(scored.every((signal) => Object.values(AiScore).includes(signal.aiScore)));
  assert.ok(scored.every(isPersistableSignal), 'website fixture scam signals should pass the persistence gate');

  const oneTouchBenign = new OneTouchAdapter(async (url) => ({
    ok: true,
    status: 200,
    contentType: url.endsWith('/robots.txt') ? 'text/plain' : 'text/html',
    text: async () => url.endsWith('/robots.txt') ? websiteFixtureRobots : oneTouchBenignFixtureHtml,
  }));
  const oneTouchItems = await oneTouchBenign.collect();
  const oneTouchExtracted = extractSignals(oneTouchItems);
  const oneTouchClassified = classifySignals(oneTouchExtracted);
  const oneTouchRelevant = oneTouchClassified.filter((signal) => signal.classification === 'RELEVANT');
  assert.ok(oneTouchExtracted.length >= 3, 'OneTouch contact fixture should still be extracted');
  assert.equal(oneTouchRelevant.length, 0, 'OneTouch contact fixture must have no relevant scam signals');

  const testSignal: ScoredSignal = {
    id: 'fixture-save-test',
    type: EntityType.PHONE,
    value: '0999999998',
    title: 'Fixture test signal',
    content: 'Fixture test: Canh bao so 0999999998 lua dao.',
    context: 'Canh bao so 0999999998 lua dao.',
    source: 'FIXTURE_TEST',
    sourceType: SourceType.WEBSITE,
    sourceUrl: 'fixture://website-test',
    collectedAt: new Date(),
    publishedAt: null,
    classification: 'RELEVANT',
    reasons: ['lua dao'],
    aiAnalysis: {
      scamType: 'OTHER',
      reasons: ['Có nội dung cảnh báo lừa đảo'],
      evidenceSnippets: ['...Canh bao so 0999999998 lua dao...'],
      confidence: 78,
    },
    aiScore: AiScore.MEDIUM,
    sourceCount: 1,
  };
  const repository = new AiCollectorRepository();
  await prisma.aiCollectedData.deleteMany({ where: { source: { contains: 'FIXTURE_TEST' } } });
  const saved = await repository.savePending([testSignal]);
  const pending = await prisma.aiCollectedData.findFirst({ where: { source: { contains: 'FIXTURE_TEST' }, value: testSignal.value } });
  assert.equal(saved.savedCount, 1);
  assert.equal(pending?.status, 'PENDING');

  const lowWithoutEvidence = { ...testSignal, id: 'fixture-low-test', value: '0999999997', classification: 'UNCERTAIN' as const, reasons: [], aiAnalysis: null, aiScore: AiScore.LOW };
  const blocked = await repository.savePending([lowWithoutEvidence]);
  const blockedPending = await prisma.aiCollectedData.findFirst({ where: { source: { contains: 'FIXTURE_TEST' }, value: lowWithoutEvidence.value } });
  assert.equal(blocked.savedCount, 0);
  assert.equal(blockedPending, null, 'repository must reject LOW signals without clear scam evidence');
  await prisma.aiCollectedData.deleteMany({ where: { source: { contains: 'FIXTURE_TEST' } } });

  console.log(JSON.stringify({ adapters: adapters.length, collected: collected.length, extracted: extracted.length, relevant: classified.filter((item) => item.classification === 'RELEVANT').length, duplicates: deduped.duplicateCount, oneTouchBenign: { extracted: oneTouchExtracted.length, relevant: oneTouchRelevant.length, saved: 0 }, pendingSave: true, lowWithoutEvidenceBlocked: true }));
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
