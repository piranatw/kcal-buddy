import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from './errors';

/** Manual "helmet-like" headers (no extra dependency). */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function securityHeaders(): RequestHandler {
  return (_req, res, next) => {
    res.removeHeader('X-Powered-By');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
    next();
  };
}

/** Constant-time string comparison (hashes first so length differences do not leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function extractBearer(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1].trim() : undefined;
}

/**
 * Mount on `/api`. Requires `Authorization: Bearer <token>` for everything except GET /api/status.
 * No-op when no token is configured.
 */
export function requireAccessToken(token: string | undefined): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!token) return next();
    if (req.method === 'GET' && req.path === '/status') return next();
    const provided = extractBearer(req.get('authorization'));
    if (!provided || !safeEqual(provided, token)) {
      return next(new AppError('unauthorized', 'Missing or invalid access token'));
    }
    next();
  };
}

export interface RateLimiterOptions {
  max: number;
  windowMs?: number;
  now?: () => number;
  /** Header-derived keys are untrusted unless `trust proxy` is configured; req.ip honours that setting. */
  keyOf?: (req: Request) => string;
  message?: string;
}

/** Fixed-window in-memory per-IP limiter. */
export function createRateLimiter(opts: RateLimiterOptions): RequestHandler {
  const windowMs = opts.windowMs ?? 60_000;
  const now = opts.now ?? Date.now;
  const keyOf = opts.keyOf ?? ((req) => req.ip ?? req.socket.remoteAddress ?? 'unknown');
  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = now();

  return (req, res, next) => {
    const t = now();
    if (t - lastSweep > windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      lastSweep = t;
    }
    const key = keyOf(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - t) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(new AppError('rate_limited', opts.message ?? 'Too many requests. Please wait a moment and try again.', { retryAfterSec }));
    }
    next();
  };
}
