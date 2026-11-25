import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import type { AnalyzeMealResponse, ApiError, OkResponse, StatusResponse } from '../shared/api';
import type { MealVisionProvider } from './ai/provider';
import { loadConfig, type ServerConfig } from './config';
import { AppError, toApiError } from './errors';
import { PushService, parseEndpointRequest, parseSubscribeRequest } from './push/service';
import { createRateLimiter, extractBearer, requireAccessToken, safeEqual, securityHeaders } from './security';
import { validateAnalyzeRequest } from './validate';

export interface AppDeps {
  provider: MealVisionProvider;
  push: PushService;
  config?: ServerConfig;
  /** Override the dist/ directory (tests). */
  distDir?: string;
  /** Log "METHOD /path status ms" lines (never bodies, queries or headers). */
  logRequests?: boolean;
  now?: () => number;
}

const NO_CACHE_FILES = new Set(['sw.js', 'manifest.webmanifest', 'manifest.json', 'index.html', 'registerSW.js']);

export function defaultDistDir(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
}

export function createApp(deps: AppDeps): Express {
  const config = deps.config ?? loadConfig();
  const { provider, push } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.set('etag', false);
  if (config.trustProxy) {
    app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy === 'true' ? true : config.trustProxy);
  }

  app.use(securityHeaders());

  if (deps.logRequests) {
    app.use((req, res, next) => {
      const t0 = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - t0}ms`));
      next();
    });
  }

  const maxImageBytes = Math.floor(config.maxImageMb * 1024 * 1024);
  const jsonLimitMb = Math.max(12, Math.ceil((config.maxImageMb * 4) / 3) + 2);

  // ---- /api: no-store, auth, per-route limiters, body parsing (in this order: unauthenticated callers never get parsed) ----
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // External cron trigger (e.g. cron-job.org, free). Wakes a sleeping free host AND runs one reminder pass.
  // Guarded by CRON_SECRET (header `Authorization: Bearer <secret>` / `x-cron-secret`, or ?secret=), NOT by the app access token.
  // The route does not exist unless CRON_SECRET is set.
  app.all('/api/push/tick', async (req, res) => {
    if (!config.cronSecret || (req.method !== 'GET' && req.method !== 'POST')) throw new AppError('bad_request', 'Unknown API route', { status: 404 });
    const q = typeof req.query.secret === 'string' ? req.query.secret : undefined;
    const provided = extractBearer(req.get('authorization')) ?? req.get('x-cron-secret') ?? q;
    if (!provided || !safeEqual(provided, config.cronSecret)) throw new AppError('unauthorized', 'Missing or invalid cron secret');
    push.assertConfigured();
    const sent = await push.tick(deps.now ? new Date(deps.now()) : new Date());
    res.json({ ok: true, sent });
  });

  app.use('/api', requireAccessToken(config.accessToken));
  app.post('/api/analyze-meal', createRateLimiter({ max: config.analyzeRateLimitPerMin, now: deps.now }));
  app.post('/api/push/test', createRateLimiter({ max: 10, now: deps.now }));
  app.use('/api', express.json({ limit: `${jsonLimitMb}mb` }));

  app.get('/api/status', (_req, res) => {
    const body: StatusResponse = {
      ok: true,
      ai: { provider: 'gemini', model: provider.model, configured: provider.isConfigured() },
      push: push.configured ? { configured: true, publicKey: push.publicKey } : { configured: false },
      authRequired: Boolean(config.accessToken),
    };
    res.json(body);
  });

  app.post('/api/analyze-meal', async (req, res) => {
    const request = validateAnalyzeRequest(req.body, { maxImageBytes });
    if (!provider.isConfigured()) throw new AppError('missing_api_key', 'GEMINI_API_KEY is not set on the server. Photo estimates are unavailable; you can still log meals manually.');
    const analysis = await provider.analyzeMeal(request);
    const body: AnalyzeMealResponse = { ok: true, analysis, provider: 'gemini', model: provider.model };
    res.json(body);
  });

  app.get('/api/push/public-key', (_req, res) => {
    push.assertConfigured();
    res.json({ ok: true, publicKey: push.publicKey });
  });
  app.post('/api/push/subscribe', async (req, res) => {
    push.assertConfigured();
    await push.subscribe(parseSubscribeRequest(req.body));
    res.json({ ok: true } satisfies OkResponse);
  });
  app.post('/api/push/unsubscribe', async (req, res) => {
    push.assertConfigured();
    await push.unsubscribe(parseEndpointRequest(req.body));
    res.json({ ok: true } satisfies OkResponse);
  });
  app.post('/api/push/test', async (req, res) => {
    push.assertConfigured();
    await push.sendTest(parseEndpointRequest(req.body));
    res.json({ ok: true } satisfies OkResponse);
  });

  app.use('/api', (_req, _res, next) => next(new AppError('bad_request', 'Unknown API route', { status: 404 })));

  // ---- Static SPA ----
  const distDir = deps.distDir ?? defaultDistDir();
  const distExists = existsSync(path.join(distDir, 'index.html'));
  const serve = config.serveDist === false ? false : config.production || config.serveDist === true || distExists;
  if (serve && distExists) {
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (NO_CACHE_FILES.has(base)) res.setHeader('Cache-Control', 'no-cache');
          else if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else res.setHeader('Cache-Control', 'public, max-age=86400');
        },
      }),
    );
    const spa: RequestHandler = (req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || path.extname(req.path) !== '') return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    };
    app.use(spa);
  } else if (serve && config.production) {
    console.warn(`[server] NODE_ENV=production but ${distDir} has no index.html. Run "npm run build" first.`);
  }

  app.use((_req, _res, next) => next(new AppError('bad_request', 'Not found', { status: 404 })));

  const onError: ErrorRequestHandler = (err, req, res, _next) => {
    let appErr: AppError;
    const e = err as { type?: string; status?: number; statusCode?: number };
    if (err instanceof AppError) appErr = err;
    else if (e?.type === 'entity.parse.failed') appErr = new AppError('bad_request', 'Malformed JSON in request body');
    else if (e?.type === 'entity.too.large') appErr = new AppError('image_too_large', 'Request is too large. Try a smaller photo.');
    else if (typeof e?.status === 'number' && e.status >= 400 && e.status < 500) appErr = new AppError('bad_request', 'Bad request');
    else {
      // Never log bodies; message only (can't contain request content for non-body-parser errors).
      console.error(`[error] ${(err as Error)?.name ?? 'Error'}: ${String((err as Error)?.message ?? '').slice(0, 200)}`);
      appErr = new AppError('internal', 'Something went wrong on the server');
    }
    if (appErr.retryAfterSec !== undefined) res.setHeader('Retry-After', String(appErr.retryAfterSec));
    if (res.headersSent) return void res.end();
    res.status(appErr.status).json(toApiError(appErr) satisfies ApiError);
  };
  app.use(onError);

  return app;
}
