import express from 'express';
import { describe, expect, it } from 'vitest';
import { AppError, toApiError } from './errors';
import { createRateLimiter, extractBearer, requireAccessToken, safeEqual, securityHeaders } from './security';
import { listen } from './testUtils';

function buildApp(token?: string, rateMax?: number, now?: () => number) {
  const app = express();
  app.use(securityHeaders());
  app.use('/api', requireAccessToken(token));
  if (rateMax) app.use('/api/limited', createRateLimiter({ max: rateMax, now }));
  app.get('/api/status', (_q, r) => void r.json({ ok: true }));
  app.get('/api/secret', (_q, r) => void r.json({ ok: true }));
  app.get('/api/limited', (_q, r) => void r.json({ ok: true }));
  app.use(((err: unknown, _q: unknown, res: express.Response, _n: unknown) => {
    const e = err as AppError;
    res.status(e.status).json(toApiError(e));
  }) as express.ErrorRequestHandler);
  return app;
}

describe('security helpers', () => {
  it('safeEqual / extractBearer', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(extractBearer('Bearer tok')).toBe('tok');
    expect(extractBearer('bearer  tok ')).toBe('tok');
    expect(extractBearer('Basic x')).toBeUndefined();
    expect(extractBearer(undefined)).toBeUndefined();
  });

  it('auth middleware protects everything but GET /api/status', async () => {
    const { url, close } = await listen(buildApp('s3cret'));
    try {
      expect((await fetch(`${url}/api/status`)).status).toBe(200);
      const r = await fetch(`${url}/api/secret`);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ ok: false, error: { code: 'unauthorized', message: 'Missing or invalid access token' } });
      expect((await fetch(`${url}/api/secret`, { headers: { authorization: 'Bearer wrong' } })).status).toBe(401);
      expect((await fetch(`${url}/api/secret`, { headers: { authorization: 'Bearer s3cret' } })).status).toBe(200);
    } finally {
      await close();
    }
  });

  it('is open when no token is configured and sets security headers', async () => {
    const { url, close } = await listen(buildApp(undefined));
    try {
      const r = await fetch(`${url}/api/secret`);
      expect(r.status).toBe(200);
      expect(r.headers.get('x-content-type-options')).toBe('nosniff');
      expect(r.headers.get('referrer-policy')).toBe('no-referrer');
      expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(r.headers.get('x-powered-by')).toBeNull();
    } finally {
      await close();
    }
  });

  it('rate limiter blocks after max and resets after the window', async () => {
    let t = 1_000_000;
    const { url, close } = await listen(buildApp(undefined, 2, () => t));
    try {
      expect((await fetch(`${url}/api/limited`)).status).toBe(200);
      expect((await fetch(`${url}/api/limited`)).status).toBe(200);
      const r = await fetch(`${url}/api/limited`);
      expect(r.status).toBe(429);
      const body = (await r.json()) as { error: { code: string; retryAfterSec: number } };
      expect(body.error.code).toBe('rate_limited');
      expect(body.error.retryAfterSec).toBeGreaterThan(0);
      expect(r.headers.get('retry-after')).toBeTruthy();
      t += 61_000;
      expect((await fetch(`${url}/api/limited`)).status).toBe(200);
    } finally {
      await close();
    }
  });
});
