export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface RiskBreakdown {
  aiAnalysis: number;
  community: number;
  reports: number;
  sources: number;
  evidence: number;
  verification: number;
}

export interface RiskScoreInput {
  severity: string;
  status: string;
  aiAnalysis: unknown;
  votes: { voteType: string }[];
  reports: { status: string }[];
  sources: { sourceType: string; sourceUrl: string | null; description: string | null }[];
  evidenceCount: number;
}

export interface RiskScoreResult {
  riskScore: number;
  riskLevel: RiskLevel;
  riskBreakdown: RiskBreakdown;
}

function aiAnalysisScore(severity: string, aiAnalysis: unknown) {
  if (!aiAnalysis) return 0;
  if (severity === 'LOW') return 10;
  if (severity === 'HIGH') return 30;
  return 20;
}

function reportScore(approvedReports: number) {
  if (approvedReports >= 6) return 15;
  if (approvedReports >= 3) return 10;
  if (approvedReports >= 1) return 5;
  return 0;
}

function evidenceScore(count: number) {
  if (count >= 2) return 10;
  if (count === 1) return 5;
  return 0;
}

function sourceIdentity(source: RiskScoreInput['sources'][number]) {
  const aiProvider = source.description?.replace(/^AI Collector:\s*/i, '').trim();
  if (aiProvider && aiProvider !== source.description) {
    return `ai:${aiProvider.toLowerCase()}`;
  }

  if (source.sourceUrl) {
    try {
      return `url:${new URL(source.sourceUrl).hostname.toLowerCase()}`;
    } catch {
      return `url:${source.sourceUrl.trim().toLowerCase()}`;
    }
  }

  return `${source.sourceType.toLowerCase()}:${(source.description || '').trim().toLowerCase()}`;
}

function sourceScore(sources: RiskScoreInput['sources']) {
  const uniqueSources = new Set(sources.map(sourceIdentity));
  if (uniqueSources.size >= 3) return 15;
  if (uniqueSources.size === 2) return 10;
  if (uniqueSources.size === 1) return 5;
  return 0;
}

function riskLevel(score: number): RiskLevel {
  if (score >= 70) return 'VERY_HIGH';
  if (score >= 50) return 'HIGH';
  if (score >= 30) return 'MEDIUM';
  return 'LOW';
}

export function calculateRiskScore(input: RiskScoreInput): RiskScoreResult {
  const totalVotes = input.votes.length;
  const scamVotes = input.votes.filter((vote) => vote.voteType === 'SCAM').length;
  const community = totalVotes ? (scamVotes / totalVotes) * 25 : 0;
  const approvedReports = input.reports.filter((report) => report.status === 'APPROVED').length;
  const riskBreakdown: RiskBreakdown = {
    aiAnalysis: aiAnalysisScore(input.severity, input.aiAnalysis),
    community,
    reports: reportScore(approvedReports),
    sources: sourceScore(input.sources),
    evidence: evidenceScore(input.evidenceCount),
    verification: input.status === 'VERIFIED' ? 5 : 0,
  };
  const riskScore = Math.round(Object.values(riskBreakdown).reduce((total, value) => total + value, 0));

  return { riskScore, riskLevel: riskLevel(riskScore), riskBreakdown };
}
