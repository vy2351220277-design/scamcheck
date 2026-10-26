import { Response } from 'express';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { calculateRiskScore } from '../services/riskScore.service';
import { AppError, asyncHandler, parseId, sendSuccess } from '../utils/helpers';

export const followEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const entityId = parseId(req.params.id);
  const userId = req.user!.id;
  const entity = await prisma.scamEntity.findFirst({
    where: { id: entityId, status: 'VERIFIED' },
    select: { id: true },
  });

  if (!entity) {
    throw new AppError(404, 'Không tìm thấy thông tin');
  }

  const watchlist = await prisma.watchlist.upsert({
    where: { userId_entityId: { userId, entityId } },
    update: {},
    create: { userId, entityId },
    select: { id: true, entityId: true, createdAt: true },
  });

  sendSuccess(res, { ...watchlist, isFollowed: true }, 'Đang theo dõi thông tin này');
});

export const unfollowEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const entityId = parseId(req.params.id);
  const userId = req.user!.id;

  await prisma.watchlist.deleteMany({ where: { userId, entityId } });
  sendSuccess(res, { entityId, isFollowed: false }, 'Đã bỏ theo dõi');
});

export const getWatchlist = asyncHandler(async (req: AuthRequest, res: Response) => {
  const pageNum = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limitNum = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
  const skip = (pageNum - 1) * limitNum;
  const where = { userId: req.user!.id };

  const [watchlist, total] = await Promise.all([
    prisma.watchlist.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        entity: {
          select: {
            id: true,
            type: true,
            value: true,
            title: true,
            status: true,
            severity: true,
            aiAnalysis: true,
            votes: { select: { voteType: true } },
            reports: { select: { status: true } },
            sources: {
              select: { sourceType: true, sourceUrl: true, description: true },
            },
            _count: { select: { evidence: true } },
          },
        },
      },
    }),
    prisma.watchlist.count({ where }),
  ]);

  const items = watchlist.map((item) => {
    const risk = calculateRiskScore({
      severity: item.entity.severity,
      status: item.entity.status,
      aiAnalysis: item.entity.aiAnalysis,
      votes: item.entity.votes,
      reports: item.entity.reports,
      sources: item.entity.sources,
      evidenceCount: item.entity._count.evidence,
    });
    const { aiAnalysis: _aiAnalysis, votes: _votes, reports: _reports, sources: _sources, _count, ...entity } = item.entity;
    return { id: item.id, followedAt: item.createdAt, entity: { ...entity, ...risk } };
  });

  sendSuccess(res, {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});
