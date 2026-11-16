import { Response } from 'express';
import {
  EntityStatus,
  ReportStatus,
  CommentStatus,
  AiDataStatus,
  AiScore,
  EntityType,
  SourceType,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';
import { createContentHash, createEntityKey, normalizeValue } from '../ai_collector/normalizer';
import { queryAiDataPage } from '../services/adminAiData.service';
import { getEntityRiskScore } from '../services/entityRisk.service';
import { notifyEntityFollowers, notifyRiskScoreChange } from '../services/notification.service';
import { getAdminAiAnalytics } from '../services/adminAnalytics.service';

function getSafePrismaErrorDetails(error: unknown) {
  if (!(error instanceof Error)) return { name: 'UnknownError' };

  const candidate = error as Error & { code?: unknown; meta?: unknown };
  const details: Record<string, unknown> = { name: candidate.name };
  if (typeof candidate.code === 'string') details.code = candidate.code;
  if (candidate.meta && typeof candidate.meta === 'object') {
    const meta = candidate.meta as Record<string, unknown>;
    const safeMeta: Record<string, string | string[]> = {};
    for (const key of ['modelName', 'table', 'column', 'constraint', 'target']) {
      const value = meta[key];
      if (typeof value === 'string') safeMeta[key] = value;
      else if (Array.isArray(value) && value.every((part) => typeof part === 'string')) {
        safeMeta[key] = value;
      }
    }
    if (Object.keys(safeMeta).length > 0) details.meta = safeMeta;
  }
  return details;
}

function mergeAiText(existing: string, incoming: string) {
  const parts = new Set(
    `${existing}\n\n---\n\n${incoming}`
      .split(/\n\n---\n\n/g)
      .map((part) => part.trim())
      .filter(Boolean)
  );
  return Array.from(parts).join('\n\n---\n\n').slice(0, 12000);
}

function mergeNullableCsv(existing: string | null, incoming?: string | null) {
  const values = new Set([...(existing || '').split(','), ...(incoming || '').split(',')]
    .map((item) => item.trim())
    .filter(Boolean));
  return Array.from(values).join(', ') || null;
}

function sourceTypeFromAiData(source: string, sourceUrl?: string | null) {
  const text = `${source} ${sourceUrl || ''}`.toLowerCase();
  if (text.includes('facebook.com')) return SourceType.FACEBOOK;
  if (text.includes('threads.net')) return SourceType.THREADS;
  if (sourceUrl?.startsWith('http')) return SourceType.WEBSITE;
  return SourceType.OTHER;
}

async function ensureAiDataSource(
  tx: Prisma.TransactionClient,
  entityId: number,
  aiData: {
    source: string;
    sourceUrl: string | null;
  }
) {
  const urls = (aiData.sourceUrl || '').split(',').map((item) => item.trim()).filter(Boolean);
  const sourceUrls = urls.length ? urls : [null];
  const sources = [];
  let createdCount = 0;

  for (const sourceUrl of sourceUrls) {
    const description = `AI Collector: ${aiData.source}`;
    const sourceType = sourceTypeFromAiData(aiData.source, sourceUrl);
    const existingSource = await tx.source.findFirst({
      where: sourceUrl
        ? { entityId, sourceUrl }
        : { entityId, sourceUrl: null, description },
    });

    if (existingSource) {
      sources.push(existingSource);
      continue;
    }

    sources.push(await tx.source.create({
      data: {
        entityId,
        sourceType,
        sourceUrl,
        description,
      },
    }));
    createdCount += 1;
  }

  return { sources, createdCount };
}

// ─── Dashboard ───────────────────────────────────────────────────────────────

export const getDashboard = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const [
    totalUsers,
    totalEntities,
    pendingEntities,
    totalReports,
    pendingReports,
    totalComments,
    pendingAiData,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.scamEntity.count(),
    prisma.scamEntity.count({ where: { status: EntityStatus.PENDING } }),
    prisma.report.count(),
    prisma.report.count({ where: { status: ReportStatus.PENDING } }),
    prisma.comment.count(),
    prisma.aiCollectedData.count({ where: { status: AiDataStatus.PENDING } }),
  ]);

  sendSuccess(res, {
    totalUsers,
    totalEntities,
    pendingEntities,
    totalReports,
    pendingReports,
    totalComments,
    pendingAiData,
  });
});

export const getAiAnalytics = asyncHandler(async (req: AuthRequest, res: Response) => {
  const days = Number(req.query.days || 7) as 7 | 30;
  sendSuccess(res, await getAdminAiAnalytics(days));
});

// ─── Users ───────────────────────────────────────────────────────────────────

export const getUsers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        isActive: true,
        createdAt: true,
        role: { select: { name: true } },
      },
    }),
    prisma.user.count(),
  ]);

  sendSuccess(res, {
    items: users,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

export const updateUserStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const { isActive } = req.body;

  const user = await prisma.user.update({
    where: { id },
    data: { isActive },
    select: { id: true, username: true, isActive: true },
  });

  sendSuccess(res, user, 'Cập nhật trạng thái user thành công');
});

// ─── Entities ────────────────────────────────────────────────────────────────

export const getEntities = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { status, type, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (type) where.type = type;

  const [entities, total] = await Promise.all([
    prisma.scamEntity.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { votes: true, comments: true, reports: true } } },
    }),
    prisma.scamEntity.count({ where }),
  ]);

  sendSuccess(res, {
    items: entities,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

export const deleteEntity = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  await prisma.scamEntity.delete({ where: { id } });
  sendSuccess(res, null, 'Xóa entity thành công');
});

// ─── Reports ─────────────────────────────────────────────────────────────────

export const getReports = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { status, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where = status ? { status: status as ReportStatus } : {};

  const [reports, total] = await Promise.all([
    prisma.report.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
        entity: { select: { id: true, type: true, value: true, title: true } },
      },
    }),
    prisma.report.count({ where }),
  ]);

  sendSuccess(res, {
    items: reports,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

// ─── Comments ────────────────────────────────────────────────────────────────

export const getComments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { status, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where = status ? { status: status as CommentStatus } : {};

  const [comments, total] = await Promise.all([
    prisma.comment.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
        entity: { select: { id: true, type: true, value: true } },
        _count: { select: { replies: true } },
      },
    }),
    prisma.comment.count({ where }),
  ]);

  sendSuccess(res, {
    items: comments,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

export const updateCommentStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const { status } = req.body;

  const comment = await prisma.comment.update({
    where: { id },
    data: { status },
  });

  sendSuccess(res, comment, 'Cập nhật bình luận thành công');
});

export const deleteComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  await prisma.comment.delete({ where: { id } });
  sendSuccess(res, null, 'Xóa bình luận thành công');
});

// ─── Evidence ────────────────────────────────────────────────────────────────

export const getEvidence = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [evidence, total] = await Promise.all([
    prisma.evidence.findMany({
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
        entity: { select: { id: true, type: true, value: true } },
      },
    }),
    prisma.evidence.count(),
  ]);

  sendSuccess(res, {
    items: evidence,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

// ─── Votes ───────────────────────────────────────────────────────────────────

export const getVotes = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { entityId, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const where = entityId ? { entityId: parseInt(entityId as string, 10) } : {};

  const [votes, total] = await Promise.all([
    prisma.vote.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
        entity: { select: { id: true, type: true, value: true } },
      },
    }),
    prisma.vote.count({ where }),
  ]);

  sendSuccess(res, {
    items: votes,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  });
});

// ─── AI Collected Data ───────────────────────────────────────────────────────

export const getAiData = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { status, page = '1', limit = '20' } = req.query;
  const pageNum = Number(page);
  const limitNum = Number(limit);

  try {
    const data = await queryAiDataPage({
      findMany: (args) => prisma.aiCollectedData.findMany(args),
      count: (args) => prisma.aiCollectedData.count(args),
    }, {
      status: status as AiDataStatus | undefined,
      page: pageNum,
      limit: limitNum,
    });
    sendSuccess(res, data);
  } catch (error) {
    const details = getSafePrismaErrorDetails(error);
    console.error(JSON.stringify({
      level: 'error',
      event: 'admin.ai_data_query_failed',
      method: req.method,
      path: req.path,
      adminUserId: req.user?.id,
      status: status || null,
      page: pageNum,
      limit: limitNum,
      error: details,
    }));
    throw error;
  }
});

export const rejectAiData = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);

  const aiData = await prisma.aiCollectedData.findUnique({ where: { id } });
  if (!aiData) {
    throw new AppError(404, 'Không tìm thấy dữ liệu AI');
  }
  if (aiData.status !== AiDataStatus.PENDING) {
    throw new AppError(409, 'Dữ liệu AI đã được xử lý');
  }

  const updated = await prisma.aiCollectedData.update({
    where: { id },
    data: { status: AiDataStatus.REJECTED },
  });

  sendSuccess(res, updated, 'Từ chối dữ liệu AI thành công');
});

async function persistAiData(req: AuthRequest, res: Response) {
  const { type, value, content, source, sourceUrl, aiScore, aiAnalysis, collectedAt } = req.body;
  const entityType = type as EntityType;
  const normalizedValue = normalizeValue(entityType, value);
  const dedupeKey = createEntityKey(entityType, normalizedValue);
  const seenAt = collectedAt ? new Date(collectedAt) : new Date();
  const existing = await prisma.aiCollectedData.findUnique({ where: { dedupeKey } });

  if (existing) {
    const reviewed = existing.status !== AiDataStatus.PENDING;
    const mergedContent = reviewed ? existing.content : mergeAiText(existing.content, content);
    const data = await prisma.aiCollectedData.update({
      where: { id: existing.id },
      data: {
        source: mergeNullableCsv(existing.source, source) || existing.source,
        sourceUrl: mergeNullableCsv(existing.sourceUrl, sourceUrl),
        lastSeenAt: seenAt,
        occurrenceCount: { increment: 1 },
        ...(reviewed ? {} : {
          content: mergedContent,
          contentHash: createContentHash(mergedContent),
          aiScore: aiScore || existing.aiScore,
          ...(aiAnalysis !== undefined && { aiAnalysis: aiAnalysis as Prisma.InputJsonValue }),
          collectedAt: seenAt,
        }),
      },
    });

    sendSuccess(res, data, reviewed
      ? 'Dữ liệu đã được duyệt hoặc từ chối trước đó; chỉ cập nhật nguồn và lần xuất hiện gần nhất'
      : 'Dữ liệu AI đã được gom trùng');
    return;
  }

  const data = await prisma.aiCollectedData.create({
    data: {
      type: entityType,
      value: normalizedValue,
      dedupeKey,
      contentHash: createContentHash(content),
      content,
      source,
      sourceUrl: sourceUrl || null,
      aiScore: aiScore || 'MEDIUM',
      aiAnalysis: aiAnalysis ? aiAnalysis as Prisma.InputJsonValue : Prisma.JsonNull,
      collectedAt: seenAt,
      lastSeenAt: seenAt,
      status: AiDataStatus.PENDING,
    },
  });

  sendSuccess(res, data, 'Nhận dữ liệu AI thành công', 201);
}

export const createAiData = asyncHandler(persistAiData);

export const ingestAiData = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { classification, aiScore, aiAnalysis } = req.body;
  const validAnalysis = aiAnalysis
    && typeof aiAnalysis === 'object'
    && Number(aiAnalysis.confidence) >= 50
    && Array.isArray(aiAnalysis.reasons)
    && aiAnalysis.reasons.length > 0
    && Array.isArray(aiAnalysis.evidenceSnippets)
    && aiAnalysis.evidenceSnippets.length > 0;

  if (classification !== 'RELEVANT' || aiScore === AiScore.LOW || !validAnalysis) {
    throw new AppError(400, 'Dữ liệu collector không đạt relevance gate');
  }

  await persistAiData(req, res);
});

// ─── Comment Reports ───────────────────────────────────────────────────────────

export const getCommentReports = asyncHandler(async (req: AuthRequest, res: Response) => {
  const reports = await prisma.commentReport.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, username: true } },
      comment: {
        select: {
          id: true,
          content: true,
          user: { select: { username: true } },
        },
      },
    },
  });
  sendSuccess(res, reports);
});

export const updateCommentReportStatus = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const id = parseId(req.params.id);
    const { status } = req.body;

    const report = await prisma.commentReport.update({
      where: { id },
      data: { status },
    });

    sendSuccess(res, report, 'Cập nhật báo cáo bình luận thành công');
  }
);

export const updateEntityStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const { status, severity } = req.body;

  const entity = await prisma.$transaction(async (tx) => {
    const current = await tx.scamEntity.findUnique({ where: { id } });
    if (!current) throw new AppError(404, 'Không tìm thấy entity');
    const oldRisk = await getEntityRiskScore(tx, id);

    const updated = await tx.scamEntity.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(severity && { severity }),
      },
    });

    if (status === EntityStatus.VERIFIED && current.status !== EntityStatus.VERIFIED) {
      await notifyEntityFollowers(tx, { entityId: id, type: NotificationType.ENTITY_VERIFIED });
    }

    const newRisk = await getEntityRiskScore(tx, id);
    if (oldRisk && newRisk) {
      await notifyRiskScoreChange(tx, id, oldRisk.riskScore, newRisk.riskScore);
    }
    return updated;
  });

  sendSuccess(res, entity, 'Cập nhật entity thành công');
});

export const updateReportStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const { status } = req.body;

  const report = await prisma.$transaction(async (tx) => {
    const current = await tx.report.findUnique({ where: { id } });
    if (!current) throw new AppError(404, 'Không tìm thấy báo cáo');
    const oldRisk = await getEntityRiskScore(tx, current.entityId);
    const entityBefore = await tx.scamEntity.findUnique({
      where: { id: current.entityId },
      select: { status: true },
    });
    const updated = await tx.report.update({ where: { id }, data: { status } });
    const approvedTransition = current.status !== ReportStatus.APPROVED
      && status === ReportStatus.APPROVED;

    if (approvedTransition) {
      await tx.scamEntity.update({
        where: { id: current.entityId },
        data: { status: EntityStatus.VERIFIED },
      });
      await notifyEntityFollowers(tx, {
        entityId: current.entityId,
        type: NotificationType.REPORT_APPROVED,
      });
      if (entityBefore?.status !== EntityStatus.VERIFIED) {
        await notifyEntityFollowers(tx, {
          entityId: current.entityId,
          type: NotificationType.ENTITY_VERIFIED,
        });
      }
    }

    const newRisk = await getEntityRiskScore(tx, current.entityId);
    if (oldRisk && newRisk) {
      await notifyRiskScoreChange(tx, current.entityId, oldRisk.riskScore, newRisk.riskScore);
    }
    return updated;
  });

  sendSuccess(res, report, 'Cập nhật báo cáo thành công');
});

export const deleteEvidence = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  await prisma.$transaction(async (tx) => {
    const evidence = await tx.evidence.findUnique({ where: { id }, select: { entityId: true } });
    if (!evidence) throw new AppError(404, 'Không tìm thấy bằng chứng');
    const oldRisk = await getEntityRiskScore(tx, evidence.entityId);
    await tx.evidence.delete({ where: { id } });
    const newRisk = await getEntityRiskScore(tx, evidence.entityId);
    if (oldRisk && newRisk) {
      await notifyRiskScoreChange(tx, evidence.entityId, oldRisk.riskScore, newRisk.riskScore);
    }
  });
  sendSuccess(res, null, 'Xóa bằng chứng thành công');
});

export const approveAiData = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const aiData = await prisma.aiCollectedData.findUnique({ where: { id } });
  if (!aiData) throw new AppError(404, 'Không tìm thấy dữ liệu AI');
  if (aiData.status !== AiDataStatus.PENDING) {
    throw new AppError(409, 'Dữ liệu AI đã được xử lý');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const approvedAiData = await tx.aiCollectedData.update({
      where: { id },
      data: { status: AiDataStatus.APPROVED },
    });
    const existingEntity = await tx.scamEntity.findUnique({
      where: { type_value: { type: aiData.type, value: aiData.value } },
    });
    const oldRisk = existingEntity
      ? await getEntityRiskScore(tx, existingEntity.id)
      : null;

    const entity = existingEntity
      ? await tx.scamEntity.update({
        where: { id: existingEntity.id },
        data: {
          status: EntityStatus.VERIFIED,
          severity: aiData.aiScore,
          aiAnalysis: aiData.aiAnalysis ?? Prisma.JsonNull,
          description: existingEntity.description.includes(aiData.content)
            ? existingEntity.description
            : `${existingEntity.description}\n\n---\n\n${aiData.content}`,
        },
      })
      : await tx.scamEntity.create({
        data: {
          type: aiData.type,
          value: aiData.value,
          title: `AI: ${aiData.value}`,
          description: aiData.content,
          status: EntityStatus.VERIFIED,
          severity: aiData.aiScore,
          aiAnalysis: aiData.aiAnalysis ?? Prisma.JsonNull,
        },
      });

    const sourceResult = await ensureAiDataSource(tx, entity.id, aiData);
    if (existingEntity) {
      await notifyEntityFollowers(tx, {
        entityId: entity.id,
        type: NotificationType.AI_ANALYSIS_UPDATED,
      });
      if (existingEntity.status !== EntityStatus.VERIFIED) {
        await notifyEntityFollowers(tx, {
          entityId: entity.id,
          type: NotificationType.ENTITY_VERIFIED,
        });
      }
    }
    if (sourceResult.createdCount > 0) {
      await notifyEntityFollowers(tx, {
        entityId: entity.id,
        type: NotificationType.SOURCE_ADDED,
      });
    }

    const newRisk = await getEntityRiskScore(tx, entity.id);
    if (oldRisk && newRisk) {
      await notifyRiskScoreChange(tx, entity.id, oldRisk.riskScore, newRisk.riskScore);
    }
    return approvedAiData;
  });

  sendSuccess(res, updated, 'Duyệt dữ liệu AI thành công');
});
