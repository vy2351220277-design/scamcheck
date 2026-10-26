export type TimelineEventType =
  | 'ENTITY_CREATED'
  | 'VOTE'
  | 'COMMENT'
  | 'REPORT_SUBMITTED'
  | 'EVIDENCE_ADDED'
  | 'AI_ANALYSIS'
  | 'ADMIN_APPROVED'
  | 'ADMIN_REJECTED';

export interface TimelineEvent {
  type: TimelineEventType;
  timestamp: Date;
  title: string;
  description?: string;
  metadata?: Record<string, string | number>;
}

export interface EntityTimelineInput {
  createdAt: Date;
  updatedAt: Date;
  status: string;
  aiAnalysis: unknown;
  votes: { voteType: string; createdAt: Date }[];
  comments: { createdAt: Date }[];
  reports: { status: string; createdAt: Date }[];
  evidence: { createdAt: Date }[];
}

function aiDetails(aiAnalysis: unknown) {
  if (!aiAnalysis || typeof aiAnalysis !== 'object') return null;
  const analysis = aiAnalysis as { scamType?: unknown; confidence?: unknown };
  if (typeof analysis.scamType !== 'string' || typeof analysis.confidence !== 'number') return null;
  return { scamType: analysis.scamType, confidence: Math.max(0, Math.min(100, Math.round(analysis.confidence))) };
}

export function buildEntityTimeline(input: EntityTimelineInput): TimelineEvent[] {
  const timeline: TimelineEvent[] = [{
    type: 'ENTITY_CREATED',
    timestamp: input.createdAt,
    title: 'Tạo thông tin cảnh báo',
    description: 'Thông tin cảnh báo được tạo trên SCAMCHECK',
  }];

  for (const vote of input.votes) {
    const voteLabels: Record<string, string> = {
      SCAM: 'Lừa đảo',
      SAFE: 'An toàn',
      UNKNOWN: 'Chưa có thông tin',
    };
    timeline.push({
      type: 'VOTE',
      timestamp: vote.createdAt,
      title: 'Có người dùng bình chọn',
      description: voteLabels[vote.voteType] || 'Có bình chọn mới',
    });
  }

  timeline.push(...input.comments.map((comment) => ({
    type: 'COMMENT' as const,
    timestamp: comment.createdAt,
    title: 'Có bình luận mới',
  })));

  timeline.push(...input.reports
    .filter((report) => report.status === 'APPROVED')
    .map((report) => ({
      type: 'REPORT_SUBMITTED' as const,
      timestamp: report.createdAt,
      title: 'Có báo cáo mới',
      description: 'Báo cáo đã được duyệt để hiển thị',
    })));

  timeline.push(...input.evidence.map((evidence) => ({
    type: 'EVIDENCE_ADDED' as const,
    timestamp: evidence.createdAt,
    title: 'Có bằng chứng mới',
  })));

  const analysis = aiDetails(input.aiAnalysis);
  if (analysis) {
    timeline.push({
      type: 'AI_ANALYSIS',
      timestamp: input.updatedAt,
      title: 'AI đã phân tích',
      description: `AI phân tích loại cảnh báo ${analysis.scamType}, độ tin cậy của phân tích ${analysis.confidence}%`,
      metadata: analysis,
    });
  }

  if (input.status === 'VERIFIED') {
    timeline.push({
      type: 'ADMIN_APPROVED',
      timestamp: input.updatedAt,
      title: 'Cảnh báo được quản trị viên xác minh',
    });
  }

  if (input.status === 'REJECTED') {
    timeline.push({
      type: 'ADMIN_REJECTED',
      timestamp: input.updatedAt,
      title: 'Báo cáo bị từ chối',
    });
  }

  return timeline.sort((left, right) => right.timestamp.getTime() - left.timestamp.getTime());
}
