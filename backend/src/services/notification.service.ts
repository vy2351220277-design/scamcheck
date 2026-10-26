import { NotificationType, Prisma } from '@prisma/client';

export const NOTIFICATION_THROTTLE_MS = 60_000;

const notificationContent: Record<Exclude<NotificationType, 'SYSTEM'>, { title: string; message: string }> = {
  REPORT_APPROVED: {
    title: 'Báo cáo mới được duyệt',
    message: 'Thông tin bạn đang theo dõi vừa có thêm một báo cáo được duyệt.',
  },
  EVIDENCE_ADDED: {
    title: 'Bằng chứng mới',
    message: 'Thông tin bạn đang theo dõi vừa có thêm bằng chứng mới.',
  },
  AI_ANALYSIS_UPDATED: {
    title: 'Phân tích AI được cập nhật',
    message: 'AI vừa cập nhật phân tích cho thông tin bạn đang theo dõi.',
  },
  SOURCE_ADDED: {
    title: 'Nguồn tham khảo mới',
    message: 'Thông tin bạn đang theo dõi vừa có thêm nguồn tham khảo mới.',
  },
  ENTITY_VERIFIED: {
    title: 'Thông tin đã được xác minh',
    message: 'Thông tin bạn đang theo dõi vừa được quản trị viên xác minh.',
  },
  RISK_SCORE_CHANGED: {
    title: 'Điểm cảnh báo thay đổi',
    message: 'Điểm cảnh báo của thông tin bạn đang theo dõi vừa thay đổi.',
  },
};

interface NotifyFollowersInput {
  entityId: number;
  type: Exclude<NotificationType, 'SYSTEM'>;
  title?: string;
  message?: string;
}

export async function notifyEntityFollowers(
  tx: Prisma.TransactionClient,
  input: NotifyFollowersInput
) {
  const followers = await tx.watchlist.findMany({
    where: { entityId: input.entityId },
    select: { userId: true },
  });

  if (followers.length === 0) return 0;

  const userIds = followers.map((item) => item.userId);
  const throttleStart = new Date(Date.now() - NOTIFICATION_THROTTLE_MS);
  const recent = await tx.notification.findMany({
    where: {
      userId: { in: userIds },
      entityId: input.entityId,
      type: input.type,
      createdAt: { gte: throttleStart },
    },
    select: { userId: true },
  });
  const throttledUserIds = new Set(recent.map((item) => item.userId));
  const content = notificationContent[input.type];
  const data = followers
    .filter((item) => !throttledUserIds.has(item.userId))
    .map((item) => ({
      userId: item.userId,
      entityId: input.entityId,
      type: input.type,
      title: input.title || content.title,
      message: input.message || content.message,
    }));

  if (data.length === 0) return 0;
  const result = await tx.notification.createMany({ data });
  return result.count;
}

export async function notifyRiskScoreChange(
  tx: Prisma.TransactionClient,
  entityId: number,
  oldScore: number,
  newScore: number
) {
  if (Math.abs(newScore - oldScore) < 10) return 0;

  const direction = newScore > oldScore ? 'lên' : 'xuống';
  return notifyEntityFollowers(tx, {
    entityId,
    type: NotificationType.RISK_SCORE_CHANGED,
    message: `Điểm cảnh báo thay đổi từ ${oldScore} ${direction} ${newScore}.`,
  });
}
