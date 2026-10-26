import assert from 'node:assert/strict';
import { calculateRiskScore, RiskScoreInput } from '../services/riskScore.service';

const ai = { scamType: 'BANK_IMPERSONATION', reasons: [], evidenceSnippets: [], confidence: 91 };

function input(overrides: Partial<RiskScoreInput> = {}): RiskScoreInput {
  return {
    severity: 'HIGH',
    status: 'VERIFIED',
    aiAnalysis: ai,
    votes: [{ voteType: 'SCAM' }, { voteType: 'SCAM' }, { voteType: 'SCAM' }, { voteType: 'SCAM' }],
    reports: Array.from({ length: 6 }, () => ({ status: 'APPROVED' })),
    sources: [
      { sourceType: 'WEBSITE', sourceUrl: 'https://vtrust.example/one', description: 'AI Collector: VTrust' },
      { sourceType: 'WEBSITE', sourceUrl: 'https://tracuu.example', description: 'AI Collector: TraCuuSo' },
      { sourceType: 'WEBSITE', sourceUrl: 'https://onetouch.example', description: 'AI Collector: ONETOUCH' },
    ],
    evidenceCount: 2,
    ...overrides,
  };
}

const maximum = calculateRiskScore(input());
assert.equal(maximum.riskScore, 100);
assert.equal(maximum.riskLevel, 'VERY_HIGH');

const low = calculateRiskScore(input({
  severity: 'LOW',
  status: 'PENDING',
  votes: [],
  reports: [],
  sources: [{ sourceType: 'WEBSITE', sourceUrl: 'https://vtrust.example', description: 'AI Collector: VTrust' }],
  evidenceCount: 0,
}));
assert.equal(low.riskScore, 15);
assert.equal(low.riskLevel, 'LOW');
assert.equal(low.riskBreakdown.community, 0);

const mediumVotes = calculateRiskScore(input({
  votes: [{ voteType: 'SCAM' }, { voteType: 'SAFE' }],
  reports: Array.from({ length: 3 }, () => ({ status: 'APPROVED' })),
  sources: input().sources.slice(0, 2),
  evidenceCount: 1,
}));
assert.equal(mediumVotes.riskBreakdown.community, 12.5);
assert.equal(mediumVotes.riskScore, 73);
assert.equal(mediumVotes.riskLevel, 'VERY_HIGH');

const duplicateProviders = calculateRiskScore(input({
  sources: Array.from({ length: 10 }, (_, index) => ({
    sourceType: 'WEBSITE',
    sourceUrl: `https://vtrust.example/article-${index}`,
    description: 'AI Collector: VTrust',
  })),
}));
assert.equal(duplicateProviders.riskBreakdown.sources, 5);

const mostlyScam = calculateRiskScore(input({
  votes: Array.from({ length: 5 }, (_, index) => ({ voteType: index < 4 ? 'SCAM' : 'SAFE' })),
}));
const mostlySafe = calculateRiskScore(input({
  votes: [{ voteType: 'SCAM' }, ...Array.from({ length: 4 }, () => ({ voteType: 'SAFE' }))],
}));
assert.ok(mostlyScam.riskScore > mostlySafe.riskScore);

const pending = calculateRiskScore(input({ status: 'PENDING' }));
const verified = calculateRiskScore(input({ status: 'VERIFIED' }));
assert.equal(verified.riskBreakdown.verification, 5);
assert.equal(pending.riskBreakdown.verification, 0);

console.log('Risk score cases passed: 100, 15, 73, no vote, duplicate provider, vote change, pending, verified');
