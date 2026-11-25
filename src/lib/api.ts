import type { AnalyzeMealRequest, AnalyzeMealResponse, ApiError, StatusResponse } from '../../shared/api';

export class ApiFailure extends Error {
  constructor(public code: ApiError['error']['code'] | 'network', message: string, public retryAfterSec?: number) { super(message); }
}

let accessToken: string | undefined;
export const setAccessToken = (t?: string) => { accessToken = t || undefined; };

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      ...init,
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(init.headers ?? {}) },
    });
    let body: any = null;
    try { body = await res.json(); } catch { /* non-JSON */ }
    if (!res.ok || body?.ok === false) {
      const e = body?.error;
      throw new ApiFailure(e?.code ?? 'internal', e?.message ?? `Server error (${res.status}).`, e?.retryAfterSec);
    }
    return body as T;
  } catch (err) {
    if (err instanceof ApiFailure) throw err;
    const aborted = (err as Error)?.name === 'AbortError';
    throw new ApiFailure('network', aborted ? 'That took too long. Check your connection and try again.' : "Couldn't reach the server. Check your connection, or add the meal manually.");
  } finally { clearTimeout(timer); }
}

export const api = {
  status: () => call<StatusResponse>('/api/status', {}, 8_000),
  analyzeMeal: (req: AnalyzeMealRequest) => call<AnalyzeMealResponse>('/api/analyze-meal', { method: 'POST', body: JSON.stringify(req) }, 90_000),
  post: <T = { ok: true }>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, 15_000),
  get: <T>(path: string) => call<T>(path, {}, 15_000),
};

/** Friendly, user-facing text for an ApiFailure (UI may show this verbatim). */
export function describeApiError(e: unknown): string {
  if (e instanceof ApiFailure) {
    switch (e.code) {
      case 'missing_api_key': if (/rejected/i.test(e.message)) return 'Gemini rejected the API key on the server. Check GEMINI_API_KEY (see the README) — meanwhile you can add the meal manually.';
        return 'AI photo estimates aren\'t set up yet (no Gemini API key on the server). You can still add this meal manually.';
      case 'rate_limited': return `Gemini is busy or the free limit was reached${e.retryAfterSec ? ` — try again in ~${e.retryAfterSec}s` : ''}. You can add the meal manually meanwhile.`;
      case 'unauthorized': return 'The server needs your access token. Add it in Settings → AI & server.';
      case 'invalid_response': return 'The AI gave an answer I couldn\'t read. Try again, or add the meal manually.';
      case 'blocked': return 'The AI declined to analyze this image. Try another photo or add it manually.';
      case 'image_too_large': return 'That photo is too large. Try a smaller one.';
      default: return e.message;
    }
  }
  return 'Something went wrong. Please try again.';
}
