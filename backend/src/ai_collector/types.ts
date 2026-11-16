import { AiScore, EntityType, SourceType } from '@prisma/client';

export type CollectorName = 'facebook' | 'threads' | 'website' | 'mock';
export type CollectorMode = 'MOCK' | 'LIVE';
export type CollectorSourceStatus = 'SUCCESS' | 'EMPTY' | 'FAILED';
export type Classification = 'RELEVANT' | 'IRRELEVANT' | 'UNCERTAIN';
export type ScamType =
  | 'BANK_IMPERSONATION'
  | 'POLICE_IMPERSONATION'
  | 'INVESTMENT_SCAM'
  | 'JOB_SCAM'
  | 'SHOPPING_SCAM'
  | 'PRIZE_SCAM'
  | 'PHISHING'
  | 'ROMANCE_SCAM'
  | 'SMS_SCAM'
  | 'OTHER';

export interface AiAnalysis {
  scamType: ScamType;
  reasons: string[];
  evidenceSnippets: string[];
  confidence: number;
}

export interface CollectedItem {
  id: string;
  title?: string;
  content: string;
  source: string;
  sourceType: SourceType;
  sourceUrl?: string | null;
  publishedAt?: Date | null;
  collectedAt: Date;
}

export interface CollectorAdapter {
  name: CollectorName;
  collect(): Promise<CollectedItem[]>;
}

export interface CollectorSourceResult {
  source: string;
  enabled?: boolean;
  status: CollectorSourceStatus;
  collectedCount: number;
  pagesSucceeded?: number;
  pagesFailed?: number;
  httpStatusCounts?: Record<string, number>;
  error?: string;
}

export interface ExtractedSignal extends CollectedItem {
  type: EntityType;
  value: string;
  context: string;
}

export interface ClassifiedSignal extends ExtractedSignal {
  classification: Classification;
  reasons: string[];
  aiAnalysis: AiAnalysis | null;
}

export interface ScoredSignal extends ClassifiedSignal {
  aiScore: AiScore;
  sourceCount: number;
}

export interface CollectorRunStats {
  mode: CollectorMode;
  configuredSource: CollectorName | 'all';
  activeSource: CollectorName | 'all' | null;
  lastRun: Date | null;
  nextRun: Date | null;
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
  sourceResults: CollectorSourceResult[];
}

export interface CollectorRunResult {
  stats: CollectorRunStats;
  collected: CollectedItem[];
  extracted: ExtractedSignal[];
  classified: ClassifiedSignal[];
  saved: ScoredSignal[];
}
