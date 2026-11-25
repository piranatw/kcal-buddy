import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyzeMealResponse, ApiError, StatusResponse } from '../shared/api';
import { createGeminiProvider } from './ai/gemini';
import { createApp } from './app';
import { loadConfig } from './config';
import { PushService } from './push/service';
import { PushStore } from './push/store';
import { GOOD_MODEL_JSON, TINY_PNG_B64, geminiOk, jsonResponse, listen } from './testUtils';

const closers: Array<() => Promise<void>> = [];
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'kcal-app-'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  for (const c of closers.splice(0)) await c();
  await rm(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

async function start(opts: { env?: Record<string, string>; apiKey?: string; fetchImpl?: typeof fetch; vapid?: boolean; distDir?: string } = {}) {
  const config = loadConfig({ ...(opts.env ?? {}) } as NodeJS.ProcessEnv);
  const provider = createGeminiProvider({ apiKey: opts.apiKey, model: 'gemini-test', fetchImpl: opts.fetchImpl });
  const push = new PushService({
    store: new PushStore(path.join(dir, 'push.json')),
    vapid: opts.vapid ? { publicKey: 'PUBKEY', privateKey: 'PRIV', subject: 'mailto:a@b.co' } : null,
    sender: async () => {},
  });
  const app = createApp({ provider, push, config, distDir: opts.distDir ?? path.join(dir, 'no-dist') });
  const s = await listen(app);
  closers.push(s.close);
  return s;
}

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const imageBody = { image: { mimeType: 'image/png', dataBase64: TINY_PNG_B64 }, language: 'en' };

describe('Express app end to end', () => {
  it('GET /api/status reports configuration', async () => {
    const a = await start();
    const s = (await (await fetch(`${a.url}/api/status`)).json()) as StatusResponse;
    expect(s).toEqual({ ok: true, ai: { provider: 'gemini', model: 'gemini-test', configured: false }, push: { configured: false }, authRequired: false });

    const b = await start({ apiKey: 'k', vapid: true, env: { APP_ACCESS_TOKEN: 'tok' } });
    const s2 = (await (await fetch(`${b.url}/api/status`)).json()) as StatusResponse;
    expect(s2.ai.configured).toBe(true);
    expect(s2.push).toEqual({ configured: true, publicKey: 'PUBKEY' });
    expect(s2.authRequired).toBe(true);
    expect(JSON.stringify(s2)).not.toContain('PRIV');
  });

  it('returns missing_api_key without calling Gemini', async () => {
    const fetchImpl = vi.fn();
    const a = await start({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await post(`${a.url}/api/analyze-meal`, imageBody);
    expect(r.status).toBe(503);
    expect(((await r.json()) as ApiError).error.code).toBe('missing_api_key');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('analyzes a meal using an injected fetch', async () => {
    const fetchImpl = vi.fn(async () => geminiOk(GOOD_MODEL_JSON));
    const a = await start({ apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await post(`${a.url}/api/analyze-meal`, { ...imageBody, userNote: 'no egg' });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const body = (await r.json()) as AnalyzeMealResponse;
    expect(body.ok).toBe(true);
    expect(body.provider).toBe('gemini');
    expect(body.model).toBe('gemini-test');
    expect(body.analysis.totals.kcal).toBe(730);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('maps provider errors onto the ApiError shape', async () => {
    const a = await start({ apiKey: 'k', fetchImpl: (async () => jsonResponse(429, { error: { message: 'q', details: [{ '@type': 'x.RetryInfo', retryDelay: '7s' }] } })) as unknown as typeof fetch });
    const r = await post(`${a.url}/api/analyze-meal`, imageBody);
    expect(r.status).toBe(429);
    expect(r.headers.get('retry-after')).toBe('7');
    expect(await r.json()).toMatchObject({ ok: false, error: { code: 'rate_limited', retryAfterSec: 7 } });
  });

  it('handles bad_request, malformed JSON and oversize payloads', async () => {
    const a = await start({ apiKey: 'k', fetchImpl: (async () => geminiOk(GOOD_MODEL_JSON)) as unknown as typeof fetch, env: { MAX_IMAGE_MB: '1' } });
    expect(((await (await post(`${a.url}/api/analyze-meal`, { image: { mimeType: 'image/gif', dataBase64: 'AAAA' } })).json()) as ApiError).error.code).toBe('bad_request');
    const malformed = await post(`${a.url}/api/analyze-meal`, '{"image": ');
    expect(malformed.status).toBe(400);
    expect(((await malformed.json()) as ApiError).error.code).toBe('bad_request');

    const tooBig = await post(`${a.url}/api/analyze-meal`, { image: { mimeType: 'image/png', dataBase64: 'A'.repeat(2 * 1024 * 1024) } });
    expect(tooBig.status).toBe(413);
    expect(((await tooBig.json()) as ApiError).error.code).toBe('image_too_large');

    const huge = await fetch(`${a.url}/api/analyze-meal`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 'A'.repeat(15 * 1024 * 1024) }) });
    expect(huge.status).toBe(413);
    expect(((await huge.json()) as ApiError).error.code).toBe('image_too_large');
  });

  it('requires the bearer token on /api except GET /api/status', async () => {
    const a = await start({ env: { APP_ACCESS_TOKEN: 'tok' } });
    expect((await fetch(`${a.url}/api/status`)).status).toBe(200);
    const r = await post(`${a.url}/api/analyze-meal`, imageBody);
    expect(r.status).toBe(401);
    expect(((await r.json()) as ApiError).error.code).toBe('unauthorized');
    const authed = await post(`${a.url}/api/analyze-meal`, imageBody, { authorization: 'Bearer tok' });
    expect(((await authed.json()) as ApiError).error.code).toBe('missing_api_key'); // past auth
  });

  it('rate limits analyze-meal per IP', async () => {
    const a = await start({ env: { ANALYZE_RATE_LIMIT_PER_MIN: '2' } });
    expect((await post(`${a.url}/api/analyze-meal`, imageBody)).status).toBe(503);
    expect((await post(`${a.url}/api/analyze-meal`, imageBody)).status).toBe(503);
    const r = await post(`${a.url}/api/analyze-meal`, imageBody);
    expect(r.status).toBe(429);
    expect(((await r.json()) as ApiError).error.retryAfterSec).toBeGreaterThan(0);
  });

  it('push routes return push_not_configured when VAPID is missing', async () => {
    const a = await start();
    for (const [method, p] of [['GET', '/api/push/public-key'], ['POST', '/api/push/subscribe'], ['POST', '/api/push/unsubscribe'], ['POST', '/api/push/test']] as const) {
      const r = await fetch(`${a.url}${p}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
      expect(r.status).toBe(503);
      expect(((await r.json()) as ApiError).error.code).toBe('push_not_configured');
    }
  });

  it('push subscribe / test / unsubscribe flow when configured', async () => {
    const a = await start({ vapid: true });
    expect(await (await fetch(`${a.url}/api/push/public-key`)).json()).toEqual({ ok: true, publicKey: 'PUBKEY' });
    const sub = { subscription: { endpoint: 'https://push.example.com/x', keys: { p256dh: 'p', auth: 'a' } }, timeZone: 'Asia/Bangkok', reminders: [{ id: 'lunch', enabled: true, time: '12:00' }] };
    expect(((await (await post(`${a.url}/api/push/subscribe`, sub)).json()) as { ok: boolean }).ok).toBe(true);
    expect((await post(`${a.url}/api/push/subscribe`, { ...sub, timeZone: 'Bad/Zone' })).status).toBe(400);
    expect((await post(`${a.url}/api/push/test`, { endpoint: sub.subscription.endpoint })).status).toBe(200);
    expect((await post(`${a.url}/api/push/unsubscribe`, { endpoint: sub.subscription.endpoint })).status).toBe(200);
    expect((await post(`${a.url}/api/push/test`, { endpoint: sub.subscription.endpoint })).status).toBe(404);
  });

  it('unknown /api routes return a JSON 404', async () => {
    const a = await start();
    const r = await fetch(`${a.url}/api/nope`);
    expect(r.status).toBe(404);
    expect(((await r.json()) as ApiError).ok).toBe(false);
  });
});

describe('static SPA serving', () => {
  it('serves dist with SPA fallback and no-cache for sw.js / manifest', async () => {
    const dist = path.join(dir, 'dist');
    await mkdir(path.join(dist, 'assets'), { recursive: true });
    await writeFile(path.join(dist, 'index.html'), '<!doctype html><title>spa</title>');
    await writeFile(path.join(dist, 'sw.js'), '// sw');
    await writeFile(path.join(dist, 'manifest.webmanifest'), '{}');
    await writeFile(path.join(dist, 'assets', 'app-123.js'), '//js');
    const a = await start({ distDir: dist });

    const home = await fetch(`${a.url}/`);
    expect(home.status).toBe(200);
    expect(home.headers.get('content-security-policy')).toContain("img-src 'self' data: blob:");
    expect(home.headers.get('x-powered-by')).toBeNull();
    expect(await (await fetch(`${a.url}/weight`)).text()).toContain('spa');
    expect((await fetch(`${a.url}/sw.js`)).headers.get('cache-control')).toBe('no-cache');
    expect((await fetch(`${a.url}/manifest.webmanifest`)).headers.get('cache-control')).toBe('no-cache');
    expect((await fetch(`${a.url}/assets/app-123.js`)).headers.get('cache-control')).toContain('immutable');
    expect((await fetch(`${a.url}/missing.png`)).status).toBe(404);
    expect((await fetch(`${a.url}/api/unknown`)).headers.get('content-type')).toContain('application/json');

    const off = await start({ distDir: dist, env: { SERVE_DIST: 'false' } });
    expect((await fetch(`${off.url}/`)).status).toBe(404);
  });
});

describe('POST/GET /api/push/tick (external cron)', () => {
  const SECRET = 'cron-secret-0123456789';
  it('does not exist without CRON_SECRET', async () => {
    const a = await start({ vapid: true });
    expect((await fetch(`${a.url}/api/push/tick`)).status).toBe(404);
  });
  it('rejects a missing or wrong secret, accepts header, x-cron-secret and ?secret=, and bypasses APP_ACCESS_TOKEN', async () => {
    const a = await start({ vapid: true, env: { CRON_SECRET: SECRET, APP_ACCESS_TOKEN: 'app-token' } });
    expect((await fetch(`${a.url}/api/push/tick`)).status).toBe(401);
    expect((await fetch(`${a.url}/api/push/tick?secret=wrong`)).status).toBe(401);
    for (const r of [
      fetch(`${a.url}/api/push/tick`, { headers: { authorization: `Bearer ${SECRET}` } }),
      fetch(`${a.url}/api/push/tick`, { method: 'POST', headers: { 'x-cron-secret': SECRET } }),
      fetch(`${a.url}/api/push/tick?secret=${SECRET}`),
    ]) {
      const res = await r;
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, sent: 0 });
    }
    // other API routes still need the app token
    expect((await post(`${a.url}/api/push/test`, { endpoint: 'x' })).status).toBe(401);
  });
  it('reports push_not_configured when VAPID keys are missing', async () => {
    const a = await start({ env: { CRON_SECRET: SECRET } });
    const res = await fetch(`${a.url}/api/push/tick?secret=${SECRET}`);
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe('push_not_configured');
  });
});
