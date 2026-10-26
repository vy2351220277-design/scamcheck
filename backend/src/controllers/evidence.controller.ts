import { EntityStatus, NotificationType } from '@prisma/client';
import { Response } from 'express';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { detectImageType } from '../middleware/upload';
import { getEntityRiskScore } from '../services/entityRisk.service';
import { notifyEntityFollowers, notifyRiskScoreChange } from '../services/notification.service';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';
import { createEvidenceSignedUrl, deleteEvidenceFile, saveEvidenceFile } from '../services/evidenceStorage.service';

export const uploadEvidence = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { entityId, commentId, reportId, description } = req.body;
  const userId = req.user!.id;

  if (!req.file) {
    throw new AppError(400, 'Vui lòng upload file ảnh');
  }

  const parsedEntityId = parseInt(entityId, 10);
  const parsedCommentId = commentId ? parseInt(commentId, 10) : null;
  const parsedReportId = reportId ? parseInt(reportId, 10) : null;
  const detectedType = detectImageType(req.file.buffer);
  if (!detectedType) {
    throw new AppError(400, 'Nội dung file không phải ảnh JPEG, PNG, GIF hoặc WEBP hợp lệ');
  }

  const [entity, comment, report] = await Promise.all([
    prisma.scamEntity.findFirst({
      where: { id: parsedEntityId, status: EntityStatus.VERIFIED },
      select: { id: true },
    }),
    parsedCommentId
      ? prisma.comment.findUnique({ where: { id: parsedCommentId }, select: { entityId: true } })
      : Promise.resolve(null),
    parsedReportId
      ? prisma.report.findUnique({ where: { id: parsedReportId }, select: { entityId: true } })
      : Promise.resolve(null),
  ]);

  if (!entity) {
    throw new AppError(404, 'Không tìm thấy entity');
  }
  if (parsedCommentId && (!comment || comment.entityId !== parsedEntityId)) {
    throw new AppError(400, 'Bình luận không thuộc entity đã chọn');
  }
  if (parsedReportId && (!report || report.entityId !== parsedEntityId)) {
    throw new AppError(400, 'Báo cáo không thuộc entity đã chọn');
  }

  const filename = `${uuidv4()}${detectedType.extension}`;
  const imagePath = `/uploads/${filename}`;
  let fileWritten = false;

  try {
    await saveEvidenceFile(filename, req.file.buffer, detectedType.mimeType);
    fileWritten = true;

    const evidence = await prisma.$transaction(async (tx) => {
      const oldRisk = await getEntityRiskScore(tx, parsedEntityId);
      if (!oldRisk) {
        throw new AppError(404, 'Không tìm thấy entity');
      }

      const created = await tx.evidence.create({
        data: {
          userId,
          entityId: parsedEntityId,
          commentId: parsedCommentId,
          reportId: parsedReportId,
          imagePath,
          description: description || null,
        },
      });

      await notifyEntityFollowers(tx, {
        entityId: parsedEntityId,
        type: NotificationType.EVIDENCE_ADDED,
      });
      const newRisk = await getEntityRiskScore(tx, parsedEntityId);
      if (newRisk) {
        await notifyRiskScoreChange(tx, parsedEntityId, oldRisk.riskScore, newRisk.riskScore);
      }

      return created;
    });

    sendSuccess(res, evidence, 'Upload bằng chứng thành công', 201);
  } catch (error) {
    if (fileWritten) {
      await deleteEvidenceFile(imagePath).catch(() => undefined);
    }
    throw error;
  }
});

export const getEvidenceImage = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filename = Array.isArray(req.params.filename) ? '' : req.params.filename;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:jpe?g|png|gif|webp)$/i.test(filename)) {
    throw new AppError(404, 'Evidence image not found');
  }

  const imagePath = `/uploads/${filename}`;
  const evidence = await prisma.evidence.findFirst({
    where: { imagePath, entity: { status: EntityStatus.VERIFIED } },
    select: { imagePath: true },
  });
  if (!evidence) throw new AppError(404, 'Evidence image not found');

  if (env.storageDriver === 'supabase') {
    res.redirect(302, await createEvidenceSignedUrl(imagePath));
    return;
  }
  res.sendFile(path.join(env.uploadDir, filename));
});

export const getEntityEvidence = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const entityId = parseId(req.params.id);

    const entity = await prisma.scamEntity.findFirst({
      where: { id: entityId, status: EntityStatus.VERIFIED },
      select: { id: true },
    });
    if (!entity) {
      throw new AppError(404, 'Không tìm thấy thông tin');
    }

    const evidence = await prisma.evidence.findMany({
      where: {
        entityId,
        OR: [
          { imagePath: { endsWith: '.jpg' } },
          { imagePath: { endsWith: '.jpeg' } },
          { imagePath: { endsWith: '.png' } },
          { imagePath: { endsWith: '.gif' } },
          { imagePath: { endsWith: '.webp' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        imagePath: true,
        description: true,
        createdAt: true,
        user: { select: { id: true, username: true } },
      },
    });

    sendSuccess(res, evidence);
  }
);
