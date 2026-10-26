import { Prisma } from '@prisma/client';
import { calculateRiskScore, RiskScoreResult } from './riskScore.service';

export async function getEntityRiskScore(
  tx: Prisma.TransactionClient,
  entityId: number
): Promise<RiskScoreResult | null> {
  const entity = await tx.scamEntity.findUnique({
    where: { id: entityId },
    select: {
      severity: true,
      status: true,
      aiAnalysis: true,
      votes: { select: { voteType: true } },
      reports: { select: { status: true } },
      sources: {
        select: { sourceType: true, sourceUrl: true, description: true },
      },
      _count: { select: { evidence: true } },
    },
  });

  if (!entity) return null;

  return calculateRiskScore({
    severity: entity.severity,
    status: entity.status,
    aiAnalysis: entity.aiAnalysis,
    votes: entity.votes,
    reports: entity.reports,
    sources: entity.sources,
    evidenceCount: entity._count.evidence,
  });
}
