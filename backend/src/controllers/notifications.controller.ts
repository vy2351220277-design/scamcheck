import { Response } from 'express';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler, sendSuccess, parseId } from '../utils/helpers';

export const getNotifications = asyncHandler(async (req: AuthRequest, res: Response) => {
  const pageNum = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limitNum = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
  const skip = (pageNum - 1) * limitNum;
  const userId = req.user!.id;

  const [notifications, unreadCount, total] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limitNum,
      select: {
        id: true,
        entityId: true,
        type: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.notification.count({ where: { userId } }),
  ]);

  sendSuccess(res, {
    items: notifications,
    unreadCount,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

export const markNotificationRead = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const result = await prisma.notification.updateMany({
    where: { id, userId: req.user!.id },
    data: { isRead: true },
  });

  if (result.count === 0) {
    throw new AppError(404, 'Không tìm thấy thông báo');
  }

  sendSuccess(res, null, 'Đã đánh dấu đã đọc');
});

export const markAllNotificationsRead = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await prisma.notification.updateMany({
    where: { userId: req.user!.id, isRead: false },
    data: { isRead: true },
  });

  sendSuccess(res, { updatedCount: result.count }, 'Đã đánh dấu tất cả là đã đọc');
});
