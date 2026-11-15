import { Response } from 'express';
import { EntityStatus, EntityType } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';
import { calculateRiskScore } from '../services/riskScore.service';
import { getEntityRiskScore } from '../services/entityRisk.service';
import { notifyRiskScoreChange } from '../services/notification.service';
import { buildEntityTimeline } from '../services/entityTimeline.service';
import { buildRelatedEntities } from '../services/relatedEntities.service';

export function buildVoteSummary(votes: { voteType: string }[]) {
  const scam = votes.filter((v) => v.voteType === 'SCAM').length;
  const safe = votes.filter((v) => v.voteType === 'SAFE').length;
  const unknown = votes.filter((v) => v.voteType === 'UNKNOWN').length;
  const total = votes.length;
  return {
    scam,
    safe,
    unknown,
    total,
    scamPercent: total ? Math.round((scam / total) * 100) : 0,
    safePercent: total ? Math.round((safe / total) * 100) : 0,
    unknownPercent: total ? Math.round((unknown / total) * 100) : 0,
  };
}

const entityListInclude = {
  votes: { select: { voteType: true, userId: true } },
  evidence: {
    where: {
      OR: [
        { imagePath: { endsWith: '.jpg' } },
        { imagePath: { endsWith: '.jpeg' } },
        { imagePath: { endsWith: '.png' } },
        { imagePath: { endsWith: '.gif' } },
        { imagePath: { endsWith: '.webp' } },
      ],
    },
    take: 3,
    orderBy: { createdAt: 'desc' as const },
    select: { id: true, imagePath: true, description: true },
  },
  sources: {
    take: 2,
    select: { id: true, sourceType: true, sourceUrl: true, description: true },
  },
  reports: {
    take: 1,
    orderBy: { createdAt: 'asc' as const },
    select: { user: { select: { username: true, fullName: true } } },
  },
  _count: { select: { comments: true, reports: true, votes: true } },
};

function mapEntityListItem(
  entity: {
    id: number;
    type: string;
    value: string;
    title: string;
    description: string;
    status: string;
    severity: string;
    createdAt: Date;
    updatedAt: Date;
    votes: { voteType: string; userId: number }[];
    evidence: { id: number; imagePath: string; description: string | null }[];
    sources: { id: number; sourceType: string; sourceUrl: string | null; description: string | null }[];
    reports?: { user: { username: string; fullName: string | null } }[];
    _count: { comments: number; reports: number; votes: number };
  },
  userId?: number
) {
  const userVote = userId
    ? entity.votes.find((v) => v.userId === userId)?.voteType || null
    : null;
  return {
    id: entity.id,
    type: entity.type,
    value: entity.value,
    title: entity.title,
    description: entity.description,
    status: entity.status,
    severity: entity.severity,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    voteSummary: buildVoteSummary(entity.votes),
    userVote,
    evidence: entity.evidence,
    sources: entity.sources,
    reporter: entity.title.startsWith('[DEMO] ')
      && entity.reports?.[0]?.user.username.startsWith('demo_')
      ? entity.reports[0].user
      : undefined,
    _count: entity._count,
  };
}

export const getFeed = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { type, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where: Record<string, unknown> = { status: EntityStatus.VERIFIED };
  if (type && Object.values(EntityType).includes(type as EntityType)) {
    where.type = type;
  }

  const [entities, total] = await Promise.all([
    prisma.scamEntity.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: entityListInclude,
    }),
    prisma.scamEntity.count({ where }),
  ]);

  sendSuccess(res, {
    items: entities.map((e) => mapEntityListItem(e, req.user?.id)),
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

export const getTrending = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { sortBy = 'votes', type, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where: Record<string, unknown> = { status: EntityStatus.VERIFIED };
  if (type && Object.values(EntityType).includes(type as EntityType)) {
    where.type = type;
  }

  const orderByMap: Record<string, object> = {
    votes: { votes: { _count: 'desc' } },
    comments: { comments: { _count: 'desc' } },
    reports: { reports: { _count: 'desc' } },
    latest: { createdAt: 'desc' },
  };
  const orderBy = orderByMap[sortBy as string] || orderByMap.votes;

  const [entities, total] = await Promise.all([
    prisma.scamEntity.findMany({
      where,
      skip,
      take: limitNum,
      orderBy,
      include: entityListInclude,
    }),
    prisma.scamEntity.count({ where }),
  ]);

  sendSuccess(res, {
    items: entities.map((e) => mapEntityListItem(e, req.user?.id)),
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    sortBy,
  });
});

export const searchEntities = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { q, type, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  if (!q || (q as string).trim().length < 2) {
    throw new AppError(400, 'Từ khóa tìm kiếm phải có ít nhất 2 ký tự');
  }

  const where: Record<string, unknown> = {
    value: { contains: (q as string).trim(), mode: 'insensitive' },
    status: EntityStatus.VERIFIED,
  };

  if (type && Object.values(EntityType).includes(type as EntityType)) {
    where.type = type;
  }

  const [entities, total] = await Promise.all([
    prisma.scamEntity.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { updatedAt: 'desc' },
      include: {
        votes: { select: { voteType: true, userId: true } },
        reports: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: { user: { select: { username: true, fullName: true } } },
        },
        _count: { select: { comments: true, reports: true } },
      },
    }),
    prisma.scamEntity.count({ where }),
  ]);

  const results = entities.map((e) => mapEntityListItem(
    { ...e, evidence: [], sources: [], _count: { ...e._count, votes: e.votes.length } },
    req.user?.id
  ));

  sendSuccess(res, {
    items: results,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

export const getEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);

  const [entity, verifiedEntities, approvedAiData, watchlistEntry] = await Promise.all([
    prisma.scamEntity.findFirst({
      where: { id, status: EntityStatus.VERIFIED },
      include: {
      votes: { select: { voteType: true, userId: true, createdAt: true } },
      sources: true,
      evidence: {
        where: {
          OR: [
            { imagePath: { endsWith: '.jpg' } },
            { imagePath: { endsWith: '.jpeg' } },
            { imagePath: { endsWith: '.png' } },
            { imagePath: { endsWith: '.gif' } },
            { imagePath: { endsWith: '.webp' } },
          ],
        },
        select: {
          id: true,
          imagePath: true,
          description: true,
          createdAt: true,
        },
      },
      comments: { where: { status: 'APPROVED' }, select: { createdAt: true } },
      reports: { select: { content: true, status: true, createdAt: true } },
        _count: { select: { comments: true, reports: true } },
      },
    }),
    prisma.scamEntity.findMany({
      where: { status: EntityStatus.VERIFIED },
      select: {
        id: true,
        type: true,
        value: true,
        title: true,
        severity: true,
        status: true,
        sources: { select: { sourceUrl: true, createdAt: true } },
      },
    }),
    prisma.aiCollectedData.findMany({
      where: { status: 'APPROVED' },
      select: { content: true, source: true, sourceUrl: true, collectedAt: true },
    }),
    req.user
      ? prisma.watchlist.findUnique({
        where: { userId_entityId: { userId: req.user.id, entityId: id } },
        select: { id: true },
      })
      : Promise.resolve(null),
  ]);

  if (!entity) {
    throw new AppError(404, 'Không tìm thấy thông tin');
  }

  const userVote = req.user
    ? entity.votes.find((v) => v.userId === req.user!.id)
    : null;
  const risk = calculateRiskScore({
    severity: entity.severity,
    status: entity.status,
    aiAnalysis: entity.aiAnalysis,
    votes: entity.votes,
    reports: entity.reports,
    sources: entity.sources,
    evidenceCount: entity.evidence.length,
  });
  const timeline = buildEntityTimeline({
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    status: entity.status,
    aiAnalysis: entity.aiAnalysis,
    votes: entity.votes,
    comments: entity.comments,
    reports: entity.reports,
    evidence: entity.evidence,
  });
  const relatedEntities = buildRelatedEntities({
    currentEntity: { id: entity.id, type: entity.type, value: entity.value },
    candidates: verifiedEntities,
    approvedReports: entity.reports,
    approvedAiData,
    currentSources: entity.sources,
    candidateSources: verifiedEntities.flatMap((candidate) => candidate.sources.map((source) => ({
      entityId: candidate.id,
      sourceUrl: source.sourceUrl,
      createdAt: source.createdAt,
    }))),
  });
  const { comments: _comments, reports: _reports, ...publicEntity } = entity;

  sendSuccess(res, {
    ...publicEntity,
    voteSummary: buildVoteSummary(entity.votes),
    userVote: userVote?.voteType || null,
    ...risk,
    timeline,
    relatedEntities,
    isFollowed: Boolean(watchlistEntry),
    votes: undefined,
  });
});

export const createEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { type, value, title, description, severity } = req.body;

  const existing = await prisma.scamEntity.findUnique({
    where: { type_value: { type, value } },
  });
  if (existing) {
    throw new AppError(409, 'Thông tin này đã tồn tại trong hệ thống');
  }

  const entity = await prisma.scamEntity.create({
    data: {
      type,
      value: value.trim(),
      title,
      description,
      severity: severity || 'MEDIUM',
      status: EntityStatus.PENDING,
    },
  });

  sendSuccess(res, entity, 'Đăng thông tin thành công, đang chờ duyệt', 201);
});

export const voteEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const entityId = parseId(req.params.id);
  const { voteType } = req.body;
  const userId = req.user!.id;

  const result = await prisma.$transaction(async (tx) => {
    const entity = await tx.scamEntity.findFirst({
      where: { id: entityId, status: EntityStatus.VERIFIED },
      select: { id: true },
    });
    if (!entity) {
      throw new AppError(404, 'Không tìm thấy thông tin');
    }

    const oldRisk = await getEntityRiskScore(tx, entityId);
    if (!oldRisk) {
      throw new AppError(404, 'Không tìm thấy thông tin');
    }

    const vote = await tx.vote.upsert({
      where: { userId_entityId: { userId, entityId } },
      update: { voteType },
      create: { userId, entityId, voteType },
    });

    const allVotes = await tx.vote.findMany({
      where: { entityId },
      select: { voteType: true },
    });

    const newRisk = await getEntityRiskScore(tx, entityId);
    if (newRisk) {
      await notifyRiskScoreChange(tx, entityId, oldRisk.riskScore, newRisk.riskScore);
    }

    return { vote, allVotes };
  });

  sendSuccess(res, {
    vote: result.vote,
    voteSummary: buildVoteSummary(result.allVotes),
  });
});
