import app from './app';
import { env } from './config/env';
import { startAiCollectorScheduler } from './ai_collector/scheduler';

app.listen(env.port, '0.0.0.0', () => {
  console.log(`SCAMCHECK API listening on port ${env.port}`);
  console.log(`Environment: ${env.nodeEnv}`);
  startAiCollectorScheduler();
});
