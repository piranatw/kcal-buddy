import { describe, expect, it, vi } from 'vitest';
import type { AnalyzeMealRequest } from '../../shared/api';
import { AppError } from '../errors';
import { GOOD_MODEL_JSON, TINY_PNG_B64, geminiOk, jsonResponse } from '../testUtils';
import { createGeminiProvider, extractGeminiText, parseRetryDelay } from './gemini';
import { getProvider } from './index';

const req: AnalyzeMealRequest = { image: { mimeType: 'image/png', dataBase64: TINY_PNG_B64 }, userNote: 'half portion', language: 'en' };
const KEY = 'AIzaTEST-secret-key-123';

function provider(fetchImpl: typeof fetch, extra: Partial<Parameters<typeof createGeminiProvider>[0]> = {}) {
  return createGeminiProvider({ apiKey: KEY, model: 'gemini-test', fetchImpl, retryDelayMs: 0, fallbackModel: 'none', ...extra });
}

async function codeOf(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error('expected rejection');
}

describe('gemini provider request', () => {
  it('sends key in header (not URL), inline_data, schema and low temperature', async () => {
    const fetchMock = vi.fn(async () => geminiOk(GOOD_MODEL_JSON));
    const out = await provider(fetchMock as unknown as typeof fetch).analyzeMeal(req);
    expect(out.totals.kcal).toBe(730);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect(url).not.toContain(KEY);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    const body = JSON.parse(init.body as string);
    expect(JSON.stringify(body)).not.toContain(KEY);
    expect(body.contents[0].parts[0].inline_data).toEqual({ mime_type: 'image/png', data: TINY_PNG_B64 });
    expect(body.contents[0].parts[1].text).toContain('<user_note>half portion</user_note>');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.temperature).toBeLessThanOrEqual(0.3);
    expect(body.generationConfig.responseSchema.properties.foods.type).toBe('ARRAY');
    expect(body.system_instruction.parts[0].text).toContain('Kcal Buddy');
  });

  it('defaults the model to gemini-3.8-flash and reads GEMINI_MODEL via the factory', () => {
    expect(createGeminiProvider({ apiKey: 'k' }).model).toBe(process.env.GEMINI_MODEL || 'gemini-3.8-flash');
    expect(getProvider({ GEMINI_MODEL: 'gemini-custom', GEMINI_API_KEY: 'k' } as NodeJS.ProcessEnv).model).toBe('gemini-custom');
    expect(getProvider({} as NodeJS.ProcessEnv).isConfigured()).toBe(false);
    expect(() => getProvider({ AI_PROVIDER: 'openai' } as NodeJS.ProcessEnv)).toThrow(/Unknown AI_PROVIDER/);
  });

  it('does not call out without an API key', async () => {
    const fetchMock = vi.fn();
    const p = createGeminiProvider({ model: 'm', fetchImpl: fetchMock as unknown as typeof fetch });
    expect(p.isConfigured()).toBe(false);
    const e = await codeOf(p.analyzeMeal(req));
    expect(e.code).toBe('missing_api_key');
    expect(e.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts fenced JSON output', async () => {
    const fetchMock = vi.fn(async () => geminiOk(GOOD_MODEL_JSON, true));
    expect((await provider(fetchMock as unknown as typeof fetch).analyzeMeal(req)).foods).toHaveLength(2);
  });
});

describe('gemini retry and error mapping', () => {
  it('retries once on bad JSON then succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'sorry, not json' }] } }] }), { status: 200 }))
      .mockResolvedValueOnce(geminiOk(GOOD_MODEL_JSON));
    const out = await provider(fetchMock as unknown as typeof fetch).analyzeMeal(req);
    expect(out.isFood).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up with invalid_response after a second bad JSON', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{broken' }] } }] }), { status: 200 }));
    const e = await codeOf(provider(fetchMock as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('invalid_response');
    expect(e.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps 429 with RetryInfo retryDelay', async () => {
    const body = {
      error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'quota', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '34.2s' }] },
    };
    const fetchMock = vi.fn(async () => jsonResponse(429, body));
    const e = await codeOf(provider(fetchMock as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('rate_limited');
    expect(e.status).toBe(429);
    expect(e.retryAfterSec).toBe(35);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('prefers the Retry-After header', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(429, { error: { message: 'x' } }, { 'retry-after': '12' }));
    expect((await codeOf(provider(fetchMock as unknown as typeof fetch).analyzeMeal(req))).retryAfterSec).toBe(12);
  });

  it('maps invalid API key (400 API_KEY_INVALID) without leaking the key', async () => {
    const body = { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } };
    const e = await codeOf(provider((async () => jsonResponse(400, body)) as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('missing_api_key');
    expect(e.message).toBe('Gemini rejected the API key');
    expect(JSON.stringify(e)).not.toContain(KEY);
  });

  it('maps 403 key problems to missing_api_key but other 403 to provider_unavailable', async () => {
    const keyBody = { error: { code: 403, message: 'API key not valid' } };
    expect((await codeOf(provider((async () => jsonResponse(403, keyBody)) as unknown as typeof fetch).analyzeMeal(req))).code).toBe('missing_api_key');
    const other = { error: { code: 403, message: 'User location is not supported' } };
    expect((await codeOf(provider((async () => jsonResponse(403, other)) as unknown as typeof fetch).analyzeMeal(req))).code).toBe('provider_unavailable');
  });

  it('maps 5xx to provider_unavailable', async () => {
    const e = await codeOf(provider((async () => jsonResponse(500, { error: { message: 'boom' } })) as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('provider_unavailable');
    expect(e.status).toBe(502);
  });

  it('maps network failures to provider_unavailable', async () => {
    const e = await codeOf(provider((async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('provider_unavailable');
    expect(e.status).toBe(502);
  });

  it('maps timeouts to provider_unavailable 504', async () => {
    const hang = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => {
        init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      })) as unknown as typeof fetch;
    const e = await codeOf(provider(hang, { timeoutMs: 20 }).analyzeMeal(req));
    expect(e.code).toBe('provider_unavailable');
    expect(e.status).toBe(504);
  });

  it('maps promptFeedback.blockReason and SAFETY finishReason to blocked', async () => {
    const a = await codeOf(provider((async () => jsonResponse(200, { promptFeedback: { blockReason: 'SAFETY' } })) as unknown as typeof fetch).analyzeMeal(req));
    expect(a.code).toBe('blocked');
    expect(a.status).toBe(422);
    const b = await codeOf(provider((async () => jsonResponse(200, { candidates: [{ finishReason: 'SAFETY' }] })) as unknown as typeof fetch).analyzeMeal(req));
    expect(b.code).toBe('blocked');
  });

  it('extractGeminiText ignores thought parts and rejects empty candidates', () => {
    expect(extractGeminiText({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '{"a":1}' }] } }] })).toBe('{"a":1}');
    expect(() => extractGeminiText({ candidates: [] })).toThrow(AppError);
  });

  it('parseRetryDelay', () => {
    expect(parseRetryDelay('5s')).toBe(5);
    expect(parseRetryDelay('0.4s')).toBe(1);
    expect(parseRetryDelay('soon')).toBeUndefined();
  });
});

describe('overload handling: retry, then fallback model', () => {
  const urlOf = (c: unknown[]) => String(c[0]);
  const unavailable = () => jsonResponse(503, { error: { code: 503, status: 'UNAVAILABLE', message: 'overloaded' } });

  it('retries the same model once on 503 and succeeds', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(geminiOk(GOOD_MODEL_JSON));
    const out = await provider(fetchMock as unknown as typeof fetch).analyzeMeal(req);
    expect(out.isFood).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(urlOf(fetchMock.mock.calls[1])).toContain('gemini-test');
  });

  it('falls back to the second model after the primary keeps returning 503', async () => {
    const fetchMock = vi.fn(async (url: unknown) => (String(url).includes('gemini-backup') ? geminiOk(GOOD_MODEL_JSON) : unavailable()));
    const out = await provider(fetchMock as unknown as typeof fetch, { fallbackModel: 'gemini-backup' }).analyzeMeal(req);
    expect(out.isFood).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3); // primary, primary retry, fallback
  });

  it('falls back immediately when the primary model is not found (404)', async () => {
    const fetchMock = vi.fn(async (url: unknown) => (String(url).includes('gemini-backup') ? geminiOk(GOOD_MODEL_JSON) : jsonResponse(404, { error: { status: 'NOT_FOUND' } })));
    await provider(fetchMock as unknown as typeof fetch, { fallbackModel: 'gemini-backup' }).analyzeMeal(req);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('still reports provider_unavailable when both models are down, and never falls back on key/rate-limit errors', async () => {
    const down = vi.fn(async () => unavailable());
    expect((await codeOf(provider(down as unknown as typeof fetch, { fallbackModel: 'gemini-backup' }).analyzeMeal(req))).code).toBe('provider_unavailable');
    expect(down).toHaveBeenCalledTimes(4);
    const limited = vi.fn(async () => jsonResponse(429, { error: { message: 'quota' } }));
    expect((await codeOf(provider(limited as unknown as typeof fetch, { fallbackModel: 'gemini-backup' }).analyzeMeal(req))).code).toBe('rate_limited');
    expect(limited).toHaveBeenCalledTimes(1);
  });
});

describe('FAILED_PRECONDITION (region / plan)', () => {
  it('explains the real problem instead of "could not process this image"', async () => {
    const body = { error: { code: 400, status: 'FAILED_PRECONDITION', message: 'Gemini API free tier is not available in your country. Please enable billing on your project in Google AI Studio.' } };
    const e = await codeOf(provider((async () => jsonResponse(400, body)) as unknown as typeof fetch).analyzeMeal(req));
    expect(e.code).toBe('provider_unavailable');
    expect(e.message).toMatch(/location or plan/);
    expect(e.message).toMatch(/enable billing/);
    expect(JSON.stringify(e)).not.toContain(KEY);
  });
});

