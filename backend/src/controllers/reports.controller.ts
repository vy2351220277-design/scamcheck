import { Response } from 'express';
import { EntityStatus, NotificationType, SourceType } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { getEntityRiskScore } from '../services/entityRisk.service';
import { notifyEntityFollowers, notifyRiskScoreChange } from '../services/notification.service';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';

export const createReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { entityId, title, content } = req.body;
  const userId = req.user!.id;

  const entity = await prisma.scamEntity.findUnique({ where: { id: entityId } });
  if (!entity) {
    throw new AppError(404, 'Không tìm thấy entity');
  }

  const report = await prisma.report.create({
    data: { userId, entityId, title, content },
    include: {
      user: { select: { id: true, username: true } },
      entity: { select: { id: true, type: true, value: true } },
    },
  });

  sendSuccess(res, report, 'Gửi báo cáo thành công', 201);
});

export const getMyReports = asyncHandler(async (req: AuthRequest, res: Response) => {
  const reports = await prisma.report.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    include: {
      entity: { select: { id: true, type: true, value: true, title: true } },
    },
  });
  sendSuccess(res, reports);
});

export const getEntityReports = asyncHandler(async (req: AuthRequest, res: Response) => {
  const entityId = parseId(req.params.entityId);
  const reports = await prisma.report.findMany({
    where: { entityId, status: 'APPROVED' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      content: true,
      createdAt: true,
      user: { select: { id: true, username: true } },
    },
  });
  sendSuccess(res, reports);
});

export const createEntityWithReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const {
    type,
    value,
    title,
    description,
    severity,
    reportTitle,
    reportContent,
    sourceType,
    sourceUrl,
    sourceDescription,
  } = req.body;
  const userId = req.user!.id;
  const normalizedValue = value.trim();

  const result = await prisma.$transaction(async (tx) => {
    let entity = await tx.scamEntity.findUnique({
      where: { type_value: { type, value: normalizedValue } },
    });
    const oldRisk = entity ? await getEntityRiskScore(tx, entity.id) : null;

    if (!entity) {
      entity = await tx.scamEntity.create({
        data: {
          type,
          value: normalizedValue,
          title,
          description,
          severity: severity || 'MEDIUM',
          status: EntityStatus.PENDING,
        },
      });
    }

    const report = await tx.report.create({
      data: {
        userId,
        entityId: entity.id,
        title: reportTitle || title,
        content: reportContent || description,
      },
    });

    if (sourceType) {
      const normalizedUrl = sourceUrl?.trim() || null;
      const normalizedDescription = sourceDescription?.trim() || null;
      const existingSource = await tx.source.findFirst({
        where: normalizedUrl
          ? { entityId: entity.id, sourceUrl: normalizedUrl }
          : {
            entityId: entity.id,
            sourceType: sourceType as SourceType,
            sourceUrl: null,
            description: normalizedDescription,
          },
      });

      if (!existingSource) {
        await tx.source.create({
          data: {
            entityId: entity.id,
            sourceType: sourceType as SourceType,
            sourceUrl: normalizedUrl,
            description: normalizedDescription,
          },
        });
        await notifyEntityFollowers(tx, {
          entityId: entity.id,
          type: NotificationType.SOURCE_ADDED,
        });
      }
    }

    if (oldRisk) {
      const newRisk = await getEntityRiskScore(tx, entity.id);
      if (newRisk) {
        await notifyRiskScoreChange(tx, entity.id, oldRisk.riskScore, newRisk.riskScore);
      }
    }

    return { entity, report };
  });

  sendSuccess(
    res,
    result,
    'Thông tin đã được gửi và đang chờ kiểm duyệt',
    201
  );
});
