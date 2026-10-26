import { aiCollectorService } from './service';
import { getConfiguredCollectorSource } from './config';

const eightHoursMs = 8 * 60 * 60 * 1000;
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
  console.log(`[AI Collector] Scheduler started. intervalMs=${eightHoursMs} source=${source}`);

  timer = setInterval(() => {
    console.log('[AI Collector] Scheduled job triggered.');
    aiCollectorService.run(source)
      .catch((error) => console.error('AI Collector scheduled run failed:', error));
  }, eightHoursMs);

  aiCollectorService.run(source)
    .catch((error) => console.error('AI Collector initial run failed:', error));
}
