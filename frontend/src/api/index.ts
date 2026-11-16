import api from './client';

const ADMIN_AI_REQUEST_TIMEOUT_MS = 90000;

export interface User {
  id: number;
  email: string;
  username: string;
  fullName?: string;
  role: { name: string };
}

export interface VoteSummary {
  scam: number;
  safe: number;
  unknown: number;
  total: number;
  scamPercent?: number;
  safePercent?: number;
  unknownPercent?: number;
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface RiskBreakdown {
  aiAnalysis: number;
  community: number;
  reports: number;
  sources: number;
  evidence: number;
  verification: number;
}

export interface TimelineEvent {
  type: string;
  timestamp: string;
  title: string;
  description?: string;
  metadata?: Record<string, string | number>;
}

export interface RelatedEntityItem {
  entity: { id: number; type: 'PHONE' | 'BANK' | 'EMAIL'; value: string; title: string; severity: string; status: string };
  relationTypes: string[];
  relationLabel: string;
  latestTimestamp: string;
}

export interface EvidenceItem {
  id: number;
  imagePath: string;
  description?: string | null;
}

export interface SourceItem {
  id: number;
  sourceType: string;
  sourceUrl?: string | null;
  description?: string | null;
}

export interface ScamEntity {
  id: number;
  type: 'PHONE' | 'BANK' | 'EMAIL';
  value: string;
  title: string;
  description: string;
  status: string;
  severity: string;
  aiAnalysis?: AiAnalysis | null;
  riskScore?: number;
  riskLevel?: RiskLevel;
  riskBreakdown?: RiskBreakdown;
  timeline?: TimelineEvent[];
  relatedEntities?: RelatedEntityItem[];
  voteSummary?: VoteSummary;
  userVote?: string | null;
  reporter?: { username: string; fullName: string | null };
  isFollowed?: boolean;
  evidence?: EvidenceItem[];
  sources?: SourceItem[];
  _count?: { comments: number; reports: number; votes?: number };
  createdAt: string;
  updatedAt?: string;
}

export type NotificationType =
  | 'SYSTEM'
  | 'REPORT_APPROVED'
  | 'EVIDENCE_ADDED'
  | 'AI_ANALYSIS_UPDATED'
  | 'SOURCE_ADDED'
  | 'ENTITY_VERIFIED'
  | 'RISK_SCORE_CHANGED';

export interface NotificationItem {
  id: number;
  entityId: number | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface WatchlistItem {
  id: number;
  followedAt: string;
  entity: Pick<ScamEntity, 'id' | 'type' | 'value' | 'title' | 'status' | 'severity' | 'riskScore' | 'riskLevel'>;
}

export interface AiAnalysis {
  scamType: string;
  reasons: string[];
  evidenceSnippets: string[];
  confidence: number;
}

export interface AiCollectorStatus {
  mode: 'MOCK' | 'LIVE';
  configuredSource: 'mock' | 'website' | 'facebook' | 'threads' | 'all';
  activeSource: 'mock' | 'website' | 'facebook' | 'threads' | 'all' | null;
  lastRun: string | null;
  nextRun: string | null;
  isRunning: boolean;
  collectedCount: number;
  extractedCount: number;
  relevantCount: number;
  lowConfidenceCount: number;
  duplicateCount: number;
  errorCount: number;
  pendingCount: number;
  savedCount: number;
  skippedCount: number;
  sourceResults: Array<{
    source: string;
    enabled?: boolean;
    status: 'SUCCESS' | 'EMPTY' | 'FAILED';
    collectedCount: number;
    pagesSucceeded?: number;
    pagesFailed?: number;
    httpStatusCounts?: Record<string, number>;
    error?: string;
  }>;
}

export interface AiCollectorRunResult {
  stats: AiCollectorStatus;
  summary: {
    sourceCount: number;
    collectedCount: number;
    extractedCount: number;
    relevantCount: number;
    lowConfidenceCount: number;
    pagesSucceeded: number;
    pagesFailed: number;
    savedCount: number;
    duplicateCount: number;
    errorCount: number;
    skippedCount: number;
    failedSources: AiCollectorStatus['sourceResults'];
    unavailableSources: AiCollectorStatus['sourceResults'];
  };
}

export interface AiDataItem {
  id: number;
  type: 'PHONE' | 'BANK' | 'EMAIL';
  value: string;
  content: string;
  source: string;
  sourceUrl?: string | null;
  aiScore: 'LOW' | 'MEDIUM' | 'HIGH';
  aiAnalysis?: AiAnalysis | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  collectedAt: string;
  createdAt: string;
}

export interface AdminAiAnalytics {
  summary: {
    totalStored: number;
    pending: number;
    approved: number;
    rejected: number;
    processedCount: number;
    approvedShareOfTotal: number;
    processedApprovalRate: number;
  };
  entityTypes: Array<{ type: 'PHONE' | 'BANK' | 'EMAIL'; count: number; percentage: number }>;
  scamTypes: Array<{ type: string; count: number; percentage: number }>;
  unclassifiedScamTypeCount: number;
  riskLevels: Array<{ level: RiskLevel; count: number; percentage: number }>;
  sources: Array<{
    source: string;
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    approvedShareOfTotal: number;
    processedApprovalRate: number;
  }>;
  timeline: {
    days: 7 | 30;
    timezone: 'UTC';
    points: Array<{
      date: string;
      created: number;
      currentPending: number;
      currentApproved: number;
      currentRejected: number;
    }>;
  };
  collector: {
    scope: 'CURRENT_PROCESS';
    schedulerEnabled: boolean;
    mode: 'MOCK' | 'LIVE';
    configuredSource: 'mock' | 'website' | 'facebook' | 'threads' | 'all';
    isRunning: boolean;
    lastRun: string | null;
    nextRun: string | null;
    lastRunSummary: null | {
      sources: number;
      collected: number;
      extracted: number;
      relevant: number;
      saved: number;
      duplicates: number;
      skipped: number;
      failedSources: string[];
      unavailableSources: string[];
    };
  };
  limitations: string[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const authApi = {
  register: (data: { email: string; username: string; password: string; fullName?: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const entitiesApi = {
  feed: (params?: { page?: number; limit?: number; type?: string }) =>
    api.get('/entities/feed', { params }),
  trending: (params?: { sortBy?: string; type?: string; page?: number; limit?: number }) =>
    api.get('/entities/trending', { params }),
  search: (q: string, type?: string, page?: number, options?: { signal?: AbortSignal }) =>
    api.get('/entities/search', { params: { q, type, page }, ...options }),
  getById: (id: number) => api.get(`/entities/${id}`),
  create: (data: Record<string, string>) => api.post('/entities', data),
  vote: (id: number, voteType: string) =>
    api.post(`/entities/${id}/vote`, { voteType }),
  follow: (id: number) => api.post(`/entities/${id}/follow`),
  unfollow: (id: number) => api.delete(`/entities/${id}/follow`),
};

export const reportsApi = {
  createWithEntity: (data: Record<string, string>) =>
    api.post('/reports/with-entity', data),
  getMine: () => api.get('/reports/mine'),
  getByEntity: (entityId: number) => api.get(`/reports/entity/${entityId}`),
};

export const commentsApi = {
  getByEntity: (entityId: number, page?: number) =>
    api.get(`/comments/entity/${entityId}`, { params: { page } }),
  create: (entityId: number, content: string) =>
    api.post('/comments', { entityId, content }),
  reply: (commentId: number, content: string) =>
    api.post(`/comments/${commentId}/reply`, { content }),
  report: (commentId: number, reason: string) =>
    api.post(`/comments/${commentId}/report`, { reason }),
};

export const evidenceApi = {
  upload: (formData: FormData) =>
    api.post('/evidence', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getByEntity: (entityId: number) =>
    api.get(`/evidence/entity/${entityId}`),
};

export const notificationsApi = {
  get: (params?: { page?: number; limit?: number }) => api.get('/notifications', { params }),
  markRead: (id: number) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
};

export const watchlistApi = {
  get: (params?: { page?: number; limit?: number }) => api.get('/watchlist', { params }),
};

export const adminApi = {
  dashboard: () => api.get('/admin/dashboard'),
  analytics: (days: 7 | 30) => api.get('/admin/analytics', { params: { days } }),
  getUsers: () => api.get('/admin/users'),
  getEntities: (params?: Record<string, string>) =>
    api.get('/admin/entities', { params }),
  updateEntityStatus: (id: number, data: Record<string, string>) =>
    api.patch(`/admin/entities/${id}/status`, data),
  getReports: (params?: Record<string, string>) =>
    api.get('/admin/reports', { params }),
  updateReportStatus: (id: number, status: string) =>
    api.patch(`/admin/reports/${id}/status`, { status }),
  getComments: () => api.get('/admin/comments'),
  getAiData: (params?: Record<string, string>) =>
    api.get('/admin/ai-data', { params, timeout: ADMIN_AI_REQUEST_TIMEOUT_MS }),
  approveAiData: (id: number) => api.post(`/admin/ai-data/${id}/approve`),
  rejectAiData: (id: number) => api.post(`/admin/ai-data/${id}/reject`),
};

export const aiCollectorApi = {
  getStatus: () => api.get('/ai-collector/status', { timeout: ADMIN_AI_REQUEST_TIMEOUT_MS }),
  run: () => api.post('/ai-collector/run'),
};
