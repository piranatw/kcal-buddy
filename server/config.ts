// Environment-derived configuration. Pure function of the env object so tests can pass their own.
export interface ServerConfig {
  port: number;
  host: string | undefined;
  accessToken: string | undefined;
  maxImageMb: number;
  analyzeRateLimitPerMin: number;
  /** SERVE_DIST=false disables static serving; undefined means "auto". */
  serveDist: boolean | undefined;
  production: boolean;
  trustProxy: string | undefined;
  /** CRON_SECRET (>= 16 chars) enables GET/POST /api/push/tick for an external free cron service. */
  cronSecret: string | undefined;
}

function posNumber(v: string | undefined, fallback: number): number {
  const n = v === undefined || v.trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const token = env.APP_ACCESS_TOKEN?.trim();
  return {
    port: Math.floor(posNumber(env.PORT, 8787)),
    host: env.HOST?.trim() || undefined,
    accessToken: token ? token : undefined,
    maxImageMb: posNumber(env.MAX_IMAGE_MB, 8),
    analyzeRateLimitPerMin: Math.floor(posNumber(env.ANALYZE_RATE_LIMIT_PER_MIN, 20)),
    serveDist: env.SERVE_DIST?.trim().toLowerCase() === 'false' ? false : env.SERVE_DIST?.trim().toLowerCase() === 'true' ? true : undefined,
    production: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY?.trim() || undefined,
    cronSecret: env.CRON_SECRET?.trim() && env.CRON_SECRET.trim().length >= 16 ? env.CRON_SECRET.trim() : undefined,
  };
}
