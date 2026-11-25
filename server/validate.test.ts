import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import { TINY_PNG_B64 } from './testUtils';
import { base64DecodedSize, validateAnalyzeRequest } from './validate';

const opts = { maxImageBytes: 1024 };
const ok = { image: { mimeType: 'image/png', dataBase64: TINY_PNG_B64 } };

function codeOf(body: unknown, o = opts): string {
  try {
    validateAnalyzeRequest(body, o);
  } catch (e) {
    return (e as AppError).code;
  }
  return 'ok';
}

describe('validateAnalyzeRequest', () => {
  it('accepts a valid request and strips data: prefixes / whitespace', () => {
    expect(codeOf(ok)).toBe('ok');
    const r = validateAnalyzeRequest({ image: { mimeType: 'image/jpeg', dataBase64: `data:image/jpeg;base64,${TINY_PNG_B64.slice(0, 20)}\n${TINY_PNG_B64.slice(20)}` }, language: 'th' }, opts);
    expect(r.image.dataBase64).toBe(TINY_PNG_B64);
    expect(r.language).toBe('th');
  });

  it('rejects malformed shapes', () => {
    for (const body of [null, undefined, 'x', [], {}, { image: 'x' }, { image: { mimeType: 'image/gif', dataBase64: 'AAAA' } }, { image: { mimeType: 'image/png' } }, { image: { mimeType: 'image/png', dataBase64: '' } }, { image: { mimeType: 'image/png', dataBase64: '   ' } }, { image: { mimeType: 'image/png', dataBase64: '!!!not base64!!!' } }]) {
      expect(codeOf(body)).toBe('bad_request');
    }
  });

  it('rejects oversized images with image_too_large', () => {
    const big = 'A'.repeat(4 * 1024); // 3072 decoded bytes
    expect(codeOf({ image: { mimeType: 'image/png', dataBase64: big } })).toBe('image_too_large');
    expect(base64DecodedSize('AAAA')).toBe(3);
    expect(base64DecodedSize('AA==')).toBe(1);
  });

  it('enforces note and clarification limits', () => {
    expect(codeOf({ ...ok, userNote: 'x'.repeat(500) })).toBe('ok');
    expect(codeOf({ ...ok, userNote: 'x'.repeat(501) })).toBe('bad_request');
    expect(codeOf({ ...ok, userNote: 5 })).toBe('bad_request');
    const c = { question: 'q', answer: 'a' };
    expect(codeOf({ ...ok, clarifications: Array(5).fill(c) })).toBe('ok');
    expect(codeOf({ ...ok, clarifications: Array(6).fill(c) })).toBe('bad_request');
    expect(codeOf({ ...ok, clarifications: [{ question: 'q'.repeat(301), answer: 'a' }] })).toBe('bad_request');
    expect(codeOf({ ...ok, clarifications: [{ question: 'q', answer: 'a'.repeat(301) }] })).toBe('bad_request');
    expect(codeOf({ ...ok, clarifications: [{ question: 'q' }] })).toBe('bad_request');
    expect(codeOf({ ...ok, language: 'fr' })).toBe('bad_request');
  });
});
