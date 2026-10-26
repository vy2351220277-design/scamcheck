import assert from 'node:assert/strict';
import { SourceType } from '@prisma/client';
import { classifySignals } from '../ai_collector/classifier';
import { OneTouchAdapter } from '../ai_collector/collectors/one_touch_adapter';
import { Fetcher } from '../ai_collector/collectors/website_source_adapter';
import { deduplicateSignals } from '../ai_collector/deduplicator';
import { extractSignals } from '../ai_collector/extractor';
import { oneTouchBenignFixtureHtml, websiteFixtureRobots } from '../ai_collector/fixtures/website_fixtures';
import { isPersistableSignal } from '../ai_collector/repository';
import { scoreSignals } from '../ai_collector/scorer';
import { CollectedItem } from '../ai_collector/types';

function item(content: string, id = content): CollectedItem {
  return {
    id,
    title: 'Collector relevance test',
    content,
    source: 'RELEVANCE_TEST',
    sourceType: SourceType.WEBSITE,
    sourceUrl: 'fixture://relevance-test',
    publishedAt: null,
    collectedAt: new Date(),
  };
}

function runPipeline(items: CollectedItem[]) {
  const extracted = extractSignals(items);
  const classified = classifySignals(extracted);
  const relevant = classified.filter((signal) => signal.classification === 'RELEVANT');
  const deduped = deduplicateSignals(relevant);
  const scored = scoreSignals(deduped.signals);
  const saveCandidates = scored.filter(isPersistableSignal);
  return { extracted, classified, relevant, saveCandidates };
}

async function main() {
  const cases = [
    { name: 'support email', content: 'Email hỗ trợ: support@example.com', expectedSaved: 0 },
    { name: 'hotline', content: 'Hotline: 0901234567', expectedSaved: 0 },
    { name: 'scam phone', content: 'Cảnh báo số 0901234567 giả danh công an yêu cầu chuyển tiền', expectedSaved: 1 },
    { name: 'scam email', content: 'Email scam@example.com gửi link giả mạo đăng nhập', expectedSaved: 1 },
    { name: 'insufficient context', content: 'Thông tin số điện thoại 0901234567', expectedSaved: 0 },
    { name: 'unrelated page warning', content: `Cảnh báo lừa đảo chung trên website. ${'Nội dung đào tạo an toàn thông tin. '.repeat(8)} Hotline: 0901234567`, expectedSaved: 0 },
  ];

  for (const testCase of cases) {
    const result = runPipeline([item(testCase.content, testCase.name)]);
    assert.ok(result.extracted.length > 0, `${testCase.name} should still be extracted`);
    assert.equal(result.saveCandidates.length, testCase.expectedSaved, `${testCase.name} persistence decision`);
  }

  const oneTouchFetcher: Fetcher = async (url) => ({
    ok: true,
    status: 200,
    contentType: url.endsWith('/robots.txt') ? 'text/plain' : 'text/html',
    text: async () => url.endsWith('/robots.txt') ? websiteFixtureRobots : oneTouchBenignFixtureHtml,
  });

  const oneTouchItems = await new OneTouchAdapter(oneTouchFetcher).collect();
  const oneTouch = runPipeline(oneTouchItems);
  assert.ok(oneTouch.extracted.length >= 3, 'OneTouch benign fixture should extract its contact details');
  assert.equal(oneTouch.relevant.length, 0, 'OneTouch benign contacts must not be relevant');
  assert.equal(oneTouch.saveCandidates.length, 0, 'OneTouch benign contacts must not be saved');

  console.log(JSON.stringify({
    cases: cases.map(({ name, expectedSaved }) => ({ name, saved: expectedSaved })),
    oneTouch: {
      extracted: oneTouch.extracted.length,
      relevant: oneTouch.relevant.length,
      saved: oneTouch.saveCandidates.length,
    },
  }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
