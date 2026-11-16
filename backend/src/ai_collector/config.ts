import { CollectorMode, CollectorName } from './types';

const allowedSources: Array<CollectorName | 'all'> = ['mock', 'website', 'facebook', 'threads', 'all'];

export function getConfiguredCollectorSource(): CollectorName | 'all' {
  const configured = (process.env.AI_COLLECTOR_DEFAULT_SOURCE || 'mock').trim().toLowerCase();
  return allowedSources.includes(configured as CollectorName | 'all')
    ? configured as CollectorName | 'all'
    : 'mock';
}

export function getCollectorIntervalMs() {
  const configured = Number(process.env.AI_COLLECTOR_INTERVAL_HOURS || 8);
  if (!Number.isInteger(configured) || configured < 1 || configured > 168) {
    throw new Error('AI_COLLECTOR_INTERVAL_HOURS must be an integer from 1 to 168');
  }
  return configured * 60 * 60 * 1000;
}

export function getCollectorMode(source: CollectorName | 'all'): CollectorMode {
  return source === 'mock' ? 'MOCK' : 'LIVE';
}

export function isCollectorSource(value: unknown): value is CollectorName | 'all' {
  return typeof value === 'string' && allowedSources.includes(value as CollectorName | 'all');
}
