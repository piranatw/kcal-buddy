import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalyzeMealResponse, MealAnalysis } from '../../../shared/api';
import { api } from '../../lib/api';
import { analysisToAiMeta, analysisToItems, mergeReestimate, suggestionToItem, withClarification, type DraftItem } from './analysisToItems';
import { classifyAnalysisError } from './analysisErrors';
import { catalogToSuggestion, THAI_FOODS } from '../../data/thaiFoods';

const analysis: MealAnalysis = {
  isFood: true,
  reply: 'Looks like pad kra pao with a fried egg. This is a rough estimate.',
  foods: [
    { name: 'Pad kra pao with rice', nameTh: 'ข้าวผัดกะเพรา', portion: '1 plate, ~380 g', portionGrams: 380, kcal: 620.4, proteinG: 24.26, carbsG: 70, fatG: 25, confidence: 'medium' },
    { name: 'Fried egg', portion: '1 egg', kcal: 110, proteinG: 6, carbsG: 0.5, fatG: 9, confidence: 'high' },
  ],
  totals: { kcal: 730, proteinG: 30, carbsG: 70.5, fatG: 34 },
  assumptions: ['About 1 tbsp cooking oil'],
  uncertainty: { level: 'medium', notes: ['Rice amount is a guess'] },
  clarifyingQuestion: null,
};
const okBody: AnalyzeMealResponse = { ok: true, analysis, provider: 'gemini', model: 'gemini-test' };

describe('analysisToItems', () => {
  it('creates editable items with ids, servings = 1 and origin ai', () => {
    let n = 0;
    const items = analysisToItems(analysis, () => `id${++n}`);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: 'id1', name: 'Pad kra pao with rice', nameTh: 'ข้าวผัดกะเพรา', portion: '1 plate, ~380 g', kcal: 620, proteinG: 24.3, servings: 1, origin: 'ai' });
    expect(items[1].id).toBe('id2');
    expect('nameTh' in items[1]).toBe(false);
  });
  it('is defensive about odd model output', () => {
    const items = analysisToItems({ foods: [{ name: '  ', kcal: 5 }, { name: 'Soup', portion: '', kcal: -5, proteinG: NaN, carbsG: '12' as any, fatG: null as any }] as any }, () => 'x');
    expect(items).toEqual([{ id: 'x', name: 'Soup', portion: '1 serving', kcal: 0, proteinG: 0, carbsG: 12, fatG: 0, servings: 1, origin: 'ai' }]);
  });
  it('builds AI metadata', () => {
    expect(analysisToAiMeta(okBody)).toEqual({
      provider: 'gemini', model: 'gemini-test', assumptions: ['About 1 tbsp cooking oil'], uncertaintyLevel: 'medium',
      uncertaintyNotes: ['Rice amount is a guess'], reply: analysis.reply,
    });
  });
});

describe('suggestionToItem / clarifications / merge', () => {
  it('maps a catalog suggestion', () => {
    const item = suggestionToItem(catalogToSuggestion(THAI_FOODS[0]), () => 'c1');
    expect(item).toMatchObject({ id: 'c1', origin: 'catalog', servings: 1, nameTh: 'ข้าวมันไก่' });
  });
  it('accumulates clarifications, replacing answers to the same question', () => {
    let list = withClarification([], 'With rice?', ' yes ');
    list = withClarification(list, 'Size?', 'small');
    list = withClarification(list, 'With rice?', 'no');
    expect(list).toEqual([{ question: 'Size?', answer: 'small' }, { question: 'With rice?', answer: 'no' }]);
    expect(withClarification(list, 'Q', '   ')).toBe(list);
  });
  it('re-estimate keeps user-added items', () => {
    const mk = (id: string, origin: DraftItem['origin']): DraftItem => ({ id, name: id, portion: '1', kcal: 1, proteinG: 0, carbsG: 0, fatG: 0, origin });
    expect(mergeReestimate([mk('a', 'ai'), mk('b', 'manual')], [mk('c', 'ai')]).map((i) => i.id)).toEqual(['b', 'c']);
  });
});

describe('api.analyzeMeal + error classification (fetch mocked)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })));
  const req = { image: { mimeType: 'image/jpeg' as const, dataBase64: 'AAAA' }, language: 'en' as const };

  it('sends the documented request shape and parses success', async () => {
    stub(200, okBody);
    const res = await api.analyzeMeal({ ...req, userNote: 'half portion', clarifications: [{ question: 'q', answer: 'a' }] });
    const [path, init] = (fetch as any).mock.calls[0];
    expect(path).toBe('/api/analyze-meal');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ ...req, userNote: 'half portion', clarifications: [{ question: 'q', answer: 'a' }] });
    expect(analysisToItems(res.analysis)).toHaveLength(2);
  });

  const cases: [string, number, unknown, string, boolean][] = [
    ['missing_api_key', 503, { ok: false, error: { code: 'missing_api_key', message: 'no key' } }, 'missing_api_key', false],
    ['rate_limited', 429, { ok: false, error: { code: 'rate_limited', message: 'slow down', retryAfterSec: 12 } }, 'rate_limited', true],
    ['unauthorized', 401, { ok: false, error: { code: 'unauthorized', message: 'nope' } }, 'unauthorized', true],
    ['invalid_response', 502, { ok: false, error: { code: 'invalid_response', message: 'bad json' } }, 'invalid_response', true],
    ['blocked', 422, { ok: false, error: { code: 'blocked', message: 'blocked' } }, 'other', true],
  ];
  for (const [label, status, body, kind, canRetry] of cases) {
    it(`classifies ${label}`, async () => {
      stub(status, body);
      const err = await api.analyzeMeal(req).catch((e) => e);
      const info = classifyAnalysisError(err);
      expect(info.kind).toBe(kind);
      expect(info.canRetry).toBe(canRetry);
      expect(info.message.length).toBeGreaterThan(10);
      if (label === 'rate_limited') { expect(info.retryAfterSec).toBe(12); expect(info.message).toContain('12'); }
    });
  }

  it('classifies a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const info = classifyAnalysisError(await api.analyzeMeal(req).catch((e) => e));
    expect(info.kind).toBe('network');
  });
  it('titles follow the language', () => {
    expect(classifyAnalysisError(new Error('x'), 'th').title).not.toBe(classifyAnalysisError(new Error('x'), 'en').title);
  });
});
