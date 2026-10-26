import { Response } from 'express';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';

export const getEntityComments = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const entityId = parseId(req.params.id);
    const { page = '1', limit = '20' } = req.query;
    const pageNum = Math.max(1, parseInt(page as string, 10));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
    const skip = (pageNum - 1) * limitNum;

    const entity = await prisma.scamEntity.findUnique({ where: { id: entityId } });
    if (!entity) {
      throw new AppError(404, 'Không tìm thấy thông tin');
    }

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { entityId, status: 'APPROVED' },
        skip,
        take: limitNum,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, username: true } },
          replies: {
            orderBy: { createdAt: 'asc' },
            include: {
              user: { select: { id: true, username: true } },
            },
          },
          evidence: {
            select: { id: true, imagePath: true, description: true },
          },
        },
      }),
      prisma.comment.count({ where: { entityId, status: 'APPROVED' } }),
    ]);

    sendSuccess(res, {
      items: comments,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  }
);

export const createComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { entityId, content } = req.body;
  const userId = req.user!.id;

  const entity = await prisma.scamEntity.findUnique({ where: { id: entityId } });
  if (!entity) {
    throw new AppError(404, 'Không tìm thấy thông tin');
  }

  const comment = await prisma.comment.create({
    data: { userId, entityId, content },
    include: {
      user: { select: { id: true, username: true } },
      replies: true,
    },
  });

  sendSuccess(res, comment, 'Bình luận thành công', 201);
});

export const replyComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const commentId = parseId(req.params.id);
  const { content } = req.body;
  const userId = req.user!.id;

  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment) {
    throw new AppError(404, 'Không tìm thấy bình luận');
  }

  const reply = await prisma.commentReply.create({
    data: { commentId, userId, content },
    include: {
      user: { select: { id: true, username: true } },
    },
  });

  sendSuccess(res, reply, 'Trả lời thành công', 201);
});

export const reportComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const commentId = parseId(req.params.id);
  const { reason } = req.body;
  const userId = req.user!.id;

  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment) {
    throw new AppError(404, 'Không tìm thấy bình luận');
  }

  const report = await prisma.commentReport.create({
    data: { commentId, userId, reason },
  });

  sendSuccess(res, report, 'Báo cáo bình luận thành công', 201);
});
