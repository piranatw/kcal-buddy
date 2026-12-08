import type { AnalyzeMealRequest, MealAnalysis } from '../../shared/api';
import { AppError } from '../errors';
import { parseMealAnalysis } from './parse';
import { buildSystemInstruction, buildUserText } from './prompt';
import type { MealVisionProvider } from './provider';

// Google retires models regularly (gemini-2.5-flash stopped accepting new users in late 2026). Override with GEMINI_MODEL.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
/** Tried when the primary model is overloaded (HTTP 5xx) or missing (404). Override with GEMINI_FALLBACK_MODEL ("none" disables). */
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_RETRY_DELAY_MS = 1_500;

/** An AppError that remembers which HTTP status Google answered with, so the caller can decide to retry / fall back. */
class UpstreamError extends AppError {
  constructor(readonly upstreamStatus: number, inner: AppError) {
    super(inner.code, inner.message, { status: inner.status, retryAfterSec: inner.retryAfterSec });
  }
}
const isTransientUpstream = (e: unknown): e is UpstreamError => e instanceof UpstreamError && [500, 502, 503].includes(e.upstreamStatus);
const isMissingModel = (e: unknown): e is UpstreamError => e instanceof UpstreamError && e.upstreamStatus === 404;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface GeminiOptions {
  apiKey?: string;
  /** Falls back to env GEMINI_MODEL, then "gemini-3.8-flash". */
  model?: string;
  /** Injectable for tests. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  baseUrl?: string;
  /** Second model to try when the primary is overloaded/missing. Falls back to env GEMINI_FALLBACK_MODEL, then gemini-3.5-flash-lite. '' or 'none' disables. */
  fallbackModel?: string;
  /** Pause before retrying a 5xx on the same model (ms). */
  retryDelayMs?: number;
}

// Gemini "OpenAPI subset" schema for MealAnalysis. `totals` is optional here: the server recomputes it from the items.
const nutrientProps = {
  kcal: { type: 'NUMBER', description: 'Kilocalories for this portion' },
  proteinG: { type: 'NUMBER', description: 'Protein grams for this portion' },
  carbsG: { type: 'NUMBER', description: 'Carbohydrate grams for this portion' },
  fatG: { type: 'NUMBER', description: 'Fat grams for this portion' },
};
const LEVEL = { type: 'STRING', enum: ['low', 'medium', 'high'] };

export const MEAL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isFood: { type: 'BOOLEAN', description: 'false if the picture is not food' },
    reply: { type: 'STRING', description: 'Short friendly summary that says this is a rough estimate' },
    foods: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING', description: 'English name' },
          nameTh: { type: 'STRING', nullable: true, description: 'Thai name when known' },
          portion: { type: 'STRING', description: 'Human-readable portion, e.g. "1 plate, about 350 g"' },
          portionGrams: { type: 'NUMBER', nullable: true },
          ...nutrientProps,
          confidence: LEVEL,
        },
        required: ['name', 'portion', 'kcal', 'proteinG', 'carbsG', 'fatG', 'confidence'],
        propertyOrdering: ['name', 'nameTh', 'portion', 'portionGrams', 'kcal', 'proteinG', 'carbsG', 'fatG', 'confidence'],
      },
    },
    totals: { type: 'OBJECT', properties: nutrientProps, required: ['kcal', 'proteinG', 'carbsG', 'fatG'] },
    assumptions: { type: 'ARRAY', items: { type: 'STRING' } },
    uncertainty: {
      type: 'OBJECT',
      properties: { level: LEVEL, notes: { type: 'ARRAY', items: { type: 'STRING' } } },
      required: ['level', 'notes'],
    },
    clarifyingQuestion: { type: 'STRING', nullable: true },
  },
  required: ['isFood', 'reply', 'foods', 'assumptions', 'uncertainty', 'clarifyingQuestion'],
  propertyOrdering: ['isFood', 'reply', 'foods', 'totals', 'assumptions', 'uncertainty', 'clarifyingQuestion'],
} as const;

export function buildGeminiRequestBody(req: AnalyzeMealRequest) {
  return {
    system_instruction: { parts: [{ text: buildSystemInstruction(req.language ?? 'en') }] },
    contents: [
      {
        role: 'user',
        parts: [{ inline_data: { mime_type: req.image.mimeType, data: req.image.dataBase64 } }, { text: buildUserText(req) }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: MEAL_RESPONSE_SCHEMA,
      maxOutputTokens: 8192,
    },
  };
}

/** "34s" / "34.5s" -> 35 (seconds, rounded up). */
export function parseRetryDelay(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined;
  const m = /^(\d+(?:\.\d+)?)s$/.exec(v.trim());
  return m ? Math.max(1, Math.ceil(Number(m[1]))) : undefined;
}

function parseRetryAfterHeader(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (Number.isFinite(n)) return Math.max(1, Math.ceil(n));
  const t = Date.parse(v);
  return Number.isNaN(t) ? undefined : Math.max(1, Math.ceil((t - Date.now()) / 1000));
}

interface GeminiErrorBody {
  error?: { code?: number; message?: string; status?: string; details?: Array<Record<string, unknown>> };
}

/** Maps a non-2xx Gemini response onto an AppError. Never includes the response body or any key in the message. */
export function mapGeminiHttpError(status: number, bodyText: string, retryAfterHeader: string | null): AppError {
  let body: GeminiErrorBody = {};
  try {
    body = JSON.parse(bodyText) as GeminiErrorBody;
  } catch {
    /* non-JSON error body */
  }
  const message = body.error?.message ?? '';
  const keyProblem =
    (status === 400 || status === 401 || status === 403) &&
    (/API_KEY_INVALID|API_KEY_EXPIRED|API_KEY_.*INVALID/i.test(bodyText) || /API key (not valid|expired|is invalid)|invalid API key/i.test(message));
  if (keyProblem || status === 401) return new AppError('missing_api_key', 'Gemini rejected the API key');

  if (status === 429) {
    const info = body.error?.details?.find((d) => typeof d['@type'] === 'string' && (d['@type'] as string).includes('RetryInfo'));
    const retryAfterSec = parseRetryAfterHeader(retryAfterHeader) ?? parseRetryDelay(info?.retryDelay);
    return new AppError('rate_limited', 'Gemini is rate limiting requests (free-tier limit reached?). Please try again shortly.', {
      retryAfterSec,
    });
  }
  if (status >= 500) return new AppError('provider_unavailable', 'Gemini is temporarily unavailable. Please try again.');
  if (status === 404) return new AppError('provider_unavailable', 'Gemini model not found. Check GEMINI_MODEL on the server.');
  if (status === 403) return new AppError('provider_unavailable', 'Gemini denied the request (permission or region). Check the API key and project.');
  // FAILED_PRECONDITION: the request is fine but the account/region/plan can't use the API (e.g. free tier not available
  // from the server's location, or billing must be enabled). Google's own explanation is safe to show: it contains no secrets.
  if (body.error?.status === 'FAILED_PRECONDITION') {
    const why = message.replace(/\s+/g, ' ').trim().slice(0, 220);
    return new AppError('provider_unavailable', `Gemini can't be used with this API key from the server's location or plan.${why ? ` Google says: ${why}` : ''}`);
  }
  if (status === 400) return new AppError('bad_request', 'Gemini could not process this image or request. Try a different photo.');
  return new AppError('provider_unavailable', `Unexpected response from Gemini (HTTP ${status}).`);
}

const BLOCKED_FINISH = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY']);

interface GeminiResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: unknown; thought?: boolean }> } }>;
}

/** Extracts the model text from a 200 response or throws blocked / invalid_response. */
export function extractGeminiText(data: unknown): string {
  const d = (typeof data === 'object' && data !== null ? data : {}) as GeminiResponse;
  if (d.promptFeedback?.blockReason) {
    throw new AppError('blocked', 'Gemini could not analyze this photo (blocked by its safety filters). Try a different photo.');
  }
  const cand = d.candidates?.[0];
  if (cand?.finishReason && BLOCKED_FINISH.has(cand.finishReason)) {
    throw new AppError('blocked', 'Gemini could not analyze this photo (blocked by its safety filters). Try a different photo.');
  }
  const text = (cand?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('')
    .trim();
  if (!text) throw new AppError('invalid_response', 'The AI returned an empty response');
  return text;
}

export function createGeminiProvider(opts: GeminiOptions = {}): MealVisionProvider {
  const apiKey = opts.apiKey?.trim() || undefined;
  const rawModel = (opts.model?.trim() || process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL).replace(/^models\//, '');
  if (!/^[A-Za-z0-9._-]+$/.test(rawModel)) throw new Error(`Invalid GEMINI_MODEL "${rawModel}"`);
  const model = rawModel;
  const doFetch = opts.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryDelayMs = opts.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const rawFallback = (opts.fallbackModel ?? process.env.GEMINI_FALLBACK_MODEL ?? DEFAULT_FALLBACK_MODEL).trim().replace(/^models\//, '');
  const fallbackModel = rawFallback && rawFallback.toLowerCase() !== 'none' && /^[A-Za-z0-9._-]+$/.test(rawFallback) && rawFallback !== model ? rawFallback : undefined;
  const baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '');

  async function callOnce(modelName: string, payload: string): Promise<string> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      let res: Response;
      try {
        res = await doFetch(`${baseUrl}/models/${encodeURIComponent(modelName)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey as string },
          body: payload,
          signal: ctrl.signal,
        });
      } catch (e) {
        const aborted = ctrl.signal.aborted || (e as { name?: string })?.name === 'AbortError';
        throw new AppError(
          'provider_unavailable',
          aborted ? 'Gemini took too long to respond. Please try again.' : 'Could not reach Gemini. Check the server connection.',
          { status: aborted ? 504 : 502 },
        );
      }
      if (!res.ok) {
        let bodyText = '';
        try {
          bodyText = await res.text();
        } catch {
          /* ignore */
        }
        // Log only Google's short status word (e.g. UNAVAILABLE, NOT_FOUND) and the model: never the body, key or user content.
        let reason = '';
        let why = '';
        try {
          const err = (JSON.parse(bodyText) as GeminiErrorBody).error;
          reason = String(err?.status ?? '').slice(0, 40);
          // Google's explanation (never the request, the key or your photo/notes) makes "why did it fail?" answerable from the logs.
          why = String(err?.message ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        } catch { /* non-JSON */ }
        console.warn(`[gemini] HTTP ${res.status}${reason ? ` ${reason}` : ''} (model ${modelName})${why ? `: ${why}` : ''}`);
        throw new UpstreamError(res.status, mapGeminiHttpError(res.status, bodyText, res.headers.get('retry-after')));
      }
      let data: unknown;
      try {
        data = await res.json();
      } catch (e) {
        if (ctrl.signal.aborted) throw new AppError('provider_unavailable', 'Gemini took too long to respond. Please try again.', { status: 504 });
        throw new AppError('invalid_response', 'The AI returned an unreadable response');
      }
      return extractGeminiText(data);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: 'gemini',
    model,
    isConfigured: () => Boolean(apiKey),
    async analyzeMeal(req: AnalyzeMealRequest): Promise<MealAnalysis> {
      if (!apiKey) throw new AppError('missing_api_key', 'GEMINI_API_KEY is not set on the server');
      // The image lives only in this in-memory payload string: never written to disk, logged or cached.
      const payload = JSON.stringify(buildGeminiRequestBody(req));
      let lastErr: unknown;
      for (const modelName of fallbackModel ? [model, fallbackModel] : [model]) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const text = await callOnce(modelName, payload);
            return parseMealAnalysis(text, { language: req.language });
          } catch (e) {
            lastErr = e;
            // Unusable model output: retry once, same request.
            if (e instanceof AppError && e.code === 'invalid_response' && attempt === 0) continue;
            // Google overloaded (500/502/503): wait briefly and retry the same model once.
            if (isTransientUpstream(e) && attempt === 0) { await sleep(retryDelayMs); continue; }
            break;
          }
        }
        // Only an overloaded or missing model justifies trying the fallback; anything else is final.
        if (!(isTransientUpstream(lastErr) || isMissingModel(lastErr))) throw lastErr;
      }
      throw lastErr;
    },
  };
}
