export interface RateLimitRule {
  windowMs: number;
  max: number;
}

export interface AppRateLimitConfig {
  api: RateLimitRule;
  auth: RateLimitRule;
}

function positiveInteger(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRateLimitConfig(
  nodeEnv: string,
  values: NodeJS.ProcessEnv = process.env,
): AppRateLimitConfig {
  const production = nodeEnv === 'production';
  return {
    api: {
      windowMs: positiveInteger(values.API_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
      max: positiveInteger(values.API_RATE_LIMIT_MAX, production ? 300 : 1000),
    },
    auth: {
      windowMs: positiveInteger(values.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
      max: positiveInteger(values.AUTH_RATE_LIMIT_MAX, production ? 10 : 100),
    },
  };
}
