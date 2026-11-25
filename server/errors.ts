import type { ApiError, ApiErrorCode } from '../shared/api';

export const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  missing_api_key: 503,
  unauthorized: 401,
  bad_request: 400,
  image_too_large: 413,
  rate_limited: 429,
  provider_unavailable: 502,
  invalid_response: 502,
  blocked: 422,
  push_not_configured: 503,
  internal: 500,
};

/** An error that maps 1:1 onto the ApiError wire shape. Messages must never contain secrets or user content. */
export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryAfterSec?: number;

  constructor(code: ApiErrorCode, message: string, opts: { status?: number; retryAfterSec?: number } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = opts.status ?? STATUS_BY_CODE[code];
    this.retryAfterSec = opts.retryAfterSec;
  }
}

export function toApiError(e: AppError): ApiError {
  const error: ApiError['error'] = { code: e.code, message: e.message };
  if (e.retryAfterSec !== undefined) error.retryAfterSec = e.retryAfterSec;
  return { ok: false, error };
}
