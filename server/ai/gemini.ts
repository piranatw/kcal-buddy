import type { AnalyzeMealRequest, MealAnalysis } from '../../shared/api';
import { AppError } from '../errors';
import { parseMealAnalysis } from './parse';
import { buildSystemInstruction, buildUserText } from './prompt';
import type { MealVisionProvider } from './provider';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 45_000;

export interface GeminiOptions {
  apiKey?: string;
  /** Falls back to env GEMINI_MODEL, then "gemini-2.5-flash". */
  model?: string;
  /** Injectable for tests. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  baseUrl?: string;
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
  const baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '');

  async function callOnce(payload: string): Promise<string> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      let res: Response;
      try {
        res = await doFetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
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
        console.warn(`[gemini] HTTP ${res.status}`);
        throw mapGeminiHttpError(res.status, bodyText, res.headers.get('retry-after'));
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
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const text = await callOnce(payload);
          return parseMealAnalysis(text, { language: req.language });
        } catch (e) {
          lastErr = e;
          // Retry once, same request, only when the model output was unusable.
          if (e instanceof AppError && e.code === 'invalid_response' && attempt === 0) continue;
          throw e;
        }
      }
      throw lastErr;
    },
  };
}
