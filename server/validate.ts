import type { AnalyzeMealRequest } from '../shared/api';
import { AppError } from './errors';

const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_USER_NOTE_CHARS = 500;
export const MAX_CLARIFICATIONS = 5;
export const MAX_CLARIFICATION_CHARS = 300;

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Decoded byte length of a (whitespace-free) base64 string, without decoding it. */
export function base64DecodedSize(b64: string): number {
  let pad = 0;
  if (b64.endsWith('==')) pad = 2;
  else if (b64.endsWith('=')) pad = 1;
  return Math.floor((b64.length * 3) / 4) - pad;
}

/**
 * Validates and normalizes the POST /api/analyze-meal body. The image is only ever held in memory.
 * Throws AppError('bad_request' | 'image_too_large').
 */
export function validateAnalyzeRequest(body: unknown, opts: { maxImageBytes: number }): AnalyzeMealRequest {
  if (!isRecord(body)) throw new AppError('bad_request', 'Request body must be a JSON object');

  const image = body.image;
  if (!isRecord(image)) throw new AppError('bad_request', 'image is required');
  const mimeType = image.mimeType;
  if (typeof mimeType !== 'string' || !(MIME_TYPES as readonly string[]).includes(mimeType)) {
    throw new AppError('bad_request', 'Unsupported image type. Use JPEG, PNG or WebP.');
  }
  if (typeof image.dataBase64 !== 'string') throw new AppError('bad_request', 'image.dataBase64 must be a base64 string');

  // Tolerate an accidental "data:image/jpeg;base64," prefix and line breaks.
  let b64 = image.dataBase64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  if (b64.length === 0) throw new AppError('bad_request', 'image is empty');
  if (base64DecodedSize(b64) > opts.maxImageBytes) {
    const mb = Math.round((opts.maxImageBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError('image_too_large', `Image is too large (max ${mb} MB). Try a smaller photo.`);
  }
  if (!BASE64_RE.test(b64)) throw new AppError('bad_request', 'image.dataBase64 is not valid base64');

  const out: AnalyzeMealRequest = { image: { mimeType: mimeType as AnalyzeMealRequest['image']['mimeType'], dataBase64: b64 } };
  b64 = '';

  if (body.userNote !== undefined && body.userNote !== null) {
    if (typeof body.userNote !== 'string') throw new AppError('bad_request', 'userNote must be a string');
    if (body.userNote.length > MAX_USER_NOTE_CHARS) {
      throw new AppError('bad_request', `userNote must be at most ${MAX_USER_NOTE_CHARS} characters`);
    }
    if (body.userNote.trim()) out.userNote = body.userNote;
  }

  if (body.clarifications !== undefined && body.clarifications !== null) {
    if (!Array.isArray(body.clarifications)) throw new AppError('bad_request', 'clarifications must be an array');
    if (body.clarifications.length > MAX_CLARIFICATIONS) {
      throw new AppError('bad_request', `At most ${MAX_CLARIFICATIONS} clarifications are allowed`);
    }
    out.clarifications = body.clarifications.map((c) => {
      if (!isRecord(c) || typeof c.question !== 'string' || typeof c.answer !== 'string') {
        throw new AppError('bad_request', 'Each clarification needs a question and an answer');
      }
      if (c.question.length > MAX_CLARIFICATION_CHARS || c.answer.length > MAX_CLARIFICATION_CHARS) {
        throw new AppError('bad_request', `Clarification text must be at most ${MAX_CLARIFICATION_CHARS} characters`);
      }
      return { question: c.question, answer: c.answer };
    });
  }

  if (body.language !== undefined && body.language !== null) {
    if (body.language !== 'en' && body.language !== 'th') throw new AppError('bad_request', "language must be 'en' or 'th'");
    out.language = body.language;
  }

  return out;
}
