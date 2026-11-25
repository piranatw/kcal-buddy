// HTTP contract between the PWA and the Express server. All routes are under /api.
import type { Nutrients } from './types';

// ---------- GET /api/status ----------
export interface StatusResponse {
  ok: true;
  ai: {
    provider: 'gemini';
    model: string;
    configured: boolean; // true if GEMINI_API_KEY is set (the key itself is never returned)
  };
  push: {
    configured: boolean; // VAPID keys present
    publicKey?: string;
  };
  /** true if the server requires an Authorization: Bearer <APP_ACCESS_TOKEN> header on /api routes other than /api/status. */
  authRequired: boolean;
}

// ---------- POST /api/analyze-meal ----------
export interface AnalyzeMealRequest {
  /** Client downsizes to <= ~1280px JPEG before sending. Base64 WITHOUT the data: prefix. */
  image: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string };
  /** Optional free-text hint from the user ("it's pad kra pao, no rice", "I ate half"). */
  userNote?: string;
  /** Answers to previous clarifying questions, to re-run the estimate with more info. */
  clarifications?: { question: string; answer: string }[];
  /** Language for the human-readable reply. Food names are returned in English and Thai when known. */
  language?: 'en' | 'th';
}

export interface AnalyzedFood extends Nutrients {
  name: string;
  nameTh?: string;
  portion: string; // e.g. "1 plate, ~350 g"
  portionGrams?: number;
  confidence: 'low' | 'medium' | 'high';
}

export interface MealAnalysis {
  /** False if the picture does not look like food. */
  isFood: boolean;
  /** Short friendly readable explanation of what was seen and the estimate. */
  reply: string;
  foods: AnalyzedFood[];
  totals: Nutrients;
  assumptions: string[]; // e.g. "Assumed 1 tbsp cooking oil", "Rice portion ~1.5 cups"
  uncertainty: { level: 'low' | 'medium' | 'high'; notes: string[] };
  /** Non-null when food or portion is unclear; the UI asks it and may re-run with clarifications. */
  clarifyingQuestion: string | null;
}

export interface AnalyzeMealResponse {
  ok: true;
  analysis: MealAnalysis;
  provider: 'gemini';
  model: string;
}

// ---------- Errors (any route) ----------
export type ApiErrorCode =
  | 'missing_api_key' // GEMINI_API_KEY not set on the server        -> 503
  | 'unauthorized' // APP_ACCESS_TOKEN missing/wrong                  -> 401
  | 'bad_request' // malformed body / unsupported image              -> 400
  | 'image_too_large' //                                              -> 413
  | 'rate_limited' // Gemini 429 or local limiter                    -> 429
  | 'provider_unavailable' // Gemini 5xx / timeout / network failure  -> 502 / 504
  | 'invalid_response' // Gemini returned something we cannot parse    -> 502
  | 'blocked' // Gemini safety block                                  -> 422
  | 'push_not_configured' //                                          -> 503
  | 'internal'; //                                                    -> 500

export interface ApiError {
  ok: false;
  error: { code: ApiErrorCode; message: string; retryAfterSec?: number };
}

// ---------- Push reminders ----------
// Server stores ONLY: the push subscription, reminder times, and IANA time zone. No meals, weights or profile.
export interface PushReminder {
  id: 'breakfast' | 'lunch' | 'dinner' | 'weight';
  enabled: boolean;
  time: string; // "HH:mm" in the subscriber's time zone
}

// GET /api/push/public-key -> { ok: true, publicKey: string }
// POST /api/push/subscribe
export interface PushSubscribeRequest {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string }; expirationTime?: number | null };
  timeZone: string; // IANA, e.g. "Asia/Bangkok"
  reminders: PushReminder[];
  language?: 'en' | 'th';
}
// POST /api/push/unsubscribe  { endpoint: string }
// POST /api/push/test         { endpoint: string }  -> sends a friendly test notification
export interface OkResponse {
  ok: true;
}
