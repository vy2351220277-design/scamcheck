import { EntityType } from '@prisma/client';
import { extractSignals } from '../ai_collector/extractor';
import { normalizeValue } from '../ai_collector/normalizer';
import { CollectedItem } from '../ai_collector/types';

export type RelatedRelationType = 'REPORT_CONTEXT' | 'AI_SOURCE_CONTEXT' | 'SHARED_SOURCE_URL';

export interface RelatedEntityItem {
  id: number;
  type: EntityType;
  value: string;
  title: string;
  severity: string;
  status: string;
}

export interface RelatedEntityResult {
  entity: RelatedEntityItem;
  relationTypes: RelatedRelationType[];
  relationLabel: string;
  latestTimestamp: Date;
}

export interface RelatedEntitiesInput {
  currentEntity: { id: number; type: EntityType; value: string };
  candidates: RelatedEntityItem[];
  approvedReports: { content: string; createdAt: Date }[];
  approvedAiData: { content: string; source: string; sourceUrl: string | null; collectedAt: Date }[];
  currentSources: { sourceUrl: string | null; createdAt: Date }[];
  candidateSources: { entityId: number; sourceUrl: string | null; createdAt: Date }[];
}

const relationLabels: Record<RelatedRelationType, string> = {
  REPORT_CONTEXT: 'Cùng xuất hiện trong một báo cáo đã được duyệt',
  AI_SOURCE_CONTEXT: 'Cùng xuất hiện trong dữ liệu AI đã được duyệt',
  SHARED_SOURCE_URL: 'Cùng sử dụng một nguồn thông tin',
};

function extractCandidateKeys(content: string, source: string, sourceUrl: string | null, collectedAt: Date) {
  const item: CollectedItem = {
    id: `${source}:${sourceUrl || ''}:${collectedAt.toISOString()}`,
    content,
    source,
    sourceType: 'OTHER',
    sourceUrl,
    collectedAt,
  };
  return extractSignals([item]).map((signal) => `${signal.type}:${normalizeValue(signal.type, signal.value)}`);
}

function addRelation(
  relations: Map<number, { types: Set<RelatedRelationType>; latestTimestamp: Date }>,
  entityId: number,
  type: RelatedRelationType,
  timestamp: Date
) {
  const current = relations.get(entityId);
  if (!current) {
    relations.set(entityId, { types: new Set([type]), latestTimestamp: timestamp });
    return;
  }
  current.types.add(type);
  if (timestamp > current.latestTimestamp) current.latestTimestamp = timestamp;
}

export function buildRelatedEntities(input: RelatedEntitiesInput): RelatedEntityResult[] {
  const currentKey = `${input.currentEntity.type}:${normalizeValue(input.currentEntity.type, input.currentEntity.value)}`;
  const candidateByKey = new Map(input.candidates
    .filter((candidate) => candidate.status === 'VERIFIED' && candidate.type !== ('DOMAIN' as EntityType))
    .map((candidate) => [
    `${candidate.type}:${normalizeValue(candidate.type, candidate.value)}`,
    candidate,
    ]));
  const relations = new Map<number, { types: Set<RelatedRelationType>; latestTimestamp: Date }>();

  for (const report of input.approvedReports) {
    for (const key of extractCandidateKeys(report.content, 'approved-report', null, report.createdAt)) {
      const candidate = candidateByKey.get(key);
      if (candidate && key !== currentKey) addRelation(relations, candidate.id, 'REPORT_CONTEXT', report.createdAt);
    }
  }

  for (const aiData of input.approvedAiData) {
    const keys = extractCandidateKeys(aiData.content, aiData.source, aiData.sourceUrl, aiData.collectedAt);
    if (!keys.includes(currentKey)) continue;
    for (const key of keys) {
      const candidate = candidateByKey.get(key);
      if (candidate && key !== currentKey) addRelation(relations, candidate.id, 'AI_SOURCE_CONTEXT', aiData.collectedAt);
    }
  }

  const currentUrls = new Set(input.currentSources.map((source) => source.sourceUrl).filter((url): url is string => Boolean(url)));
  for (const source of input.candidateSources) {
    if (source.entityId === input.currentEntity.id || !source.sourceUrl || !currentUrls.has(source.sourceUrl)) continue;
    addRelation(relations, source.entityId, 'SHARED_SOURCE_URL', source.createdAt);
  }

  return Array.from(relations.entries())
    .map(([entityId, relation]) => {
      const entity = input.candidates.find((candidate) => candidate.id === entityId);
      if (!entity) return null;
      const relationTypes = Array.from(relation.types);
      return {
        entity,
        relationTypes,
        relationLabel: relationTypes.map((type) => relationLabels[type]).join('; '),
        latestTimestamp: relation.latestTimestamp,
      };
    })
    .filter((item): item is RelatedEntityResult => Boolean(item))
    .sort((left, right) => right.relationTypes.length - left.relationTypes.length
      || right.latestTimestamp.getTime() - left.latestTimestamp.getTime()
      || left.entity.id - right.entity.id);
}
