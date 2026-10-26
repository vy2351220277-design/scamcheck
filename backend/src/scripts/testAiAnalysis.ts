import assert from 'node:assert/strict';
import { AiScore, EntityType, SourceType } from '@prisma/client';
import { classifySignals } from '../ai_collector/classifier';
import { isPersistableSignal } from '../ai_collector/repository';
import { scoreSignals } from '../ai_collector/scorer';
import { ExtractedSignal } from '../ai_collector/types';

function signal(content: string, type: EntityType = EntityType.PHONE): ExtractedSignal {
  return {
    id: content,
    title: 'AI analysis test',
    content,
    context: content,
    source: 'AI_ANALYSIS_TEST',
    sourceType: SourceType.OTHER,
    sourceUrl: null,
    publishedAt: null,
    collectedAt: new Date(),
    type,
    value: type === EntityType.EMAIL ? 'test@example.com' : '0901234567',
  };
}

function analyze(content: string, type?: EntityType) {
  const classified = classifySignals([signal(content, type)])[0];
  const scored = scoreSignals([{ ...classified, sourceCount: 1 }])[0];
  return { classified, scored };
}

const bank = analyze('Cảnh báo số 0901234567 giả danh nhân viên ngân hàng, yêu cầu OTP.');
assert.equal(bank.classified.classification, 'RELEVANT');
assert.equal(bank.classified.aiAnalysis?.scamType, 'BANK_IMPERSONATION');
assert.equal(bank.scored.aiScore, AiScore.HIGH);
assert.ok(bank.classified.aiAnalysis?.reasons.some((reason) => /ngân hàng/i.test(reason)));
assert.ok(bank.classified.aiAnalysis?.reasons.some((reason) => /OTP/i.test(reason)));

const phishing = analyze('Email gửi link yêu cầu nhập mật khẩu ngân hàng.', EntityType.EMAIL);
assert.equal(phishing.classified.aiAnalysis?.scamType, 'PHISHING');

const job = analyze('Người này tuyển cộng tác viên online và yêu cầu chuyển tiền trước.');
assert.equal(job.classified.aiAnalysis?.scamType, 'JOB_SCAM');

const irrelevant = analyze('I changed my phone number to 0901234567.');
assert.equal(irrelevant.classified.classification, 'IRRELEVANT');
assert.equal(irrelevant.classified.aiAnalysis, null);

const uncertain = analyze('Thông tin về số 0901234567.');
assert.equal(uncertain.classified.classification, 'UNCERTAIN');
assert.equal(uncertain.classified.aiAnalysis, null);
assert.equal(isPersistableSignal(uncertain.scored), false);

const support = analyze('Email hỗ trợ: support@example.com', EntityType.EMAIL);
assert.equal(support.classified.classification, 'IRRELEVANT');
assert.equal(isPersistableSignal(support.scored), false);

const hotline = analyze('Hotline: 0901234567.');
assert.equal(hotline.classified.classification, 'IRRELEVANT');
assert.equal(isPersistableSignal(hotline.scored), false);

for (const result of [bank, phishing, job]) {
  assert.equal(isPersistableSignal(result.scored), true);
}

for (const result of [bank, phishing, job]) {
  const confidence = result.classified.aiAnalysis?.confidence;
  assert.ok(confidence !== undefined && confidence >= 0 && confidence <= 100);
}

console.log('AI analysis cases passed: bank, phishing, job, support, hotline, irrelevant, uncertain');
