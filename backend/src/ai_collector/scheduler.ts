import { aiCollectorService } from './service';
import { getCollectorIntervalMs, getConfiguredCollectorSource } from './config';

let timer: NodeJS.Timeout | null = null;

export function startAiCollectorScheduler() {
  if (timer) {
    console.log('[AI Collector] Scheduler already started.');
    return;
  }

  if (process.env.AI_COLLECTOR_SCHEDULER_ENABLED !== 'true') {
    console.log('[AI Collector] Scheduler disabled. Set AI_COLLECTOR_SCHEDULER_ENABLED=true to enable automatic runs.');
    return;
  }

  const source = getConfiguredCollectorSource();
  const intervalMs = getCollectorIntervalMs();
  console.log(`[AI Collector] Scheduler started. intervalMs=${intervalMs} source=${source}`);

  timer = setInterval(() => {
    console.log('[AI Collector] Scheduled job triggered.');
    aiCollectorService.run(source)
      .catch((error) => console.error('AI Collector scheduled run failed:', error));
  }, intervalMs);

  aiCollectorService.run(source)
    .catch((error) => console.error('AI Collector initial run failed:', error));
}
