import { describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { GOOD_MODEL_JSON } from '../testUtils';
import { extractJsonText, normalizeMealAnalysis, parseMealAnalysis } from './parse';

const clone = () => JSON.parse(JSON.stringify(GOOD_MODEL_JSON));

describe('parseMealAnalysis', () => {
  it('parses plain JSON and recomputes totals from items', () => {
    const raw = { ...clone(), totals: { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 } };
    const a = parseMealAnalysis(JSON.stringify(raw));
    expect(a.isFood).toBe(true);
    expect(a.foods).toHaveLength(2);
    expect(a.totals).toEqual({ kcal: 730, proteinG: 30, carbsG: 70.5, fatG: 34 });
    expect(a.foods[0].nameTh).toBe('ข้าวผัดกะเพรา');
    expect(a.clarifyingQuestion).toBeNull();
    expect(a.uncertainty.level).toBe('medium');
  });

  it('handles fenced JSON and surrounding prose', () => {
    const body = JSON.stringify(clone());
    expect(parseMealAnalysis('```json\n' + body + '\n```').foods).toHaveLength(2);
    expect(parseMealAnalysis('```\n' + body + '\n```').foods).toHaveLength(2);
    expect(parseMealAnalysis('Here you go: ' + body + ' Enjoy!').foods).toHaveLength(2);
    expect(extractJsonText('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it('throws invalid_response on bad JSON or non-objects', () => {
    for (const bad of ['not json at all', '{"isFood": true,', '[]', '"hi"', '']) {
      try {
        parseMealAnalysis(bad);
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(AppError);
        expect((e as AppError).code).toBe('invalid_response');
      }
    }
  });

  it('clamps nonsense numbers and drops NaN/unusable items', () => {
    const raw = clone();
    raw.foods = [
      { name: 'Huge', portion: 'x', kcal: 999999, proteinG: -5, carbsG: 99999, fatG: '12.5', confidence: 'HIGH', portionGrams: 1e9 },
      { name: 'String nums', kcal: '250 kcal', proteinG: '10', carbsG: 'abc', fatG: null },
      { name: 'No numbers' },
      { name: '', kcal: 100 },
      { name: 'NaNs', kcal: NaN, proteinG: Infinity },
      'garbage',
    ];
    const a = normalizeMealAnalysis(raw);
    expect(a.foods.map((f) => f.name)).toEqual(['Huge', 'String nums']);
    const [huge, str] = a.foods;
    expect(huge.kcal).toBe(5000);
    expect(huge.proteinG).toBe(0);
    expect(huge.carbsG).toBe(1000);
    expect(huge.fatG).toBe(12.5);
    expect(huge.portionGrams).toBe(5000);
    expect(huge.confidence).toBe('high');
    expect(str.kcal).toBe(250);
    expect(str.carbsG).toBe(0);
    expect(str.portion).toBe('1 serving');
    expect(a.totals.kcal).toBe(5250);
  });

  it('derives kcal from macros when kcal is missing', () => {
    const raw = clone();
    raw.foods = [{ name: 'Mystery', proteinG: 10, carbsG: 10, fatG: 10 }];
    expect(normalizeMealAnalysis(raw).foods[0].kcal).toBe(170);
  });

  it('normalizes enums and defaults', () => {
    const raw = clone();
    raw.uncertainty = { level: 'Moderate', notes: ['a', 5, '', 'b'] };
    raw.foods[0].confidence = 'very sure';
    raw.clarifyingQuestion = '  Was it a large plate? ';
    raw.assumptions = 'not an array';
    const a = normalizeMealAnalysis(raw);
    expect(a.uncertainty).toEqual({ level: 'medium', notes: ['a', 'b'] });
    expect(a.foods[0].confidence).toBe('medium');
    expect(a.clarifyingQuestion).toBe('Was it a large plate?');
    expect(a.assumptions).toEqual([]);
  });

  it('handles isFood=false with empty foods and no question', () => {
    const a = normalizeMealAnalysis({ isFood: false, reply: 'That looks like a cat!', foods: [{ name: 'x', kcal: 1 }], clarifyingQuestion: 'huh?' });
    expect(a.isFood).toBe(false);
    expect(a.foods).toEqual([]);
    expect(a.totals.kcal).toBe(0);
    expect(a.clarifyingQuestion).toBeNull();
    expect(a.reply).toBe('That looks like a cat!');
  });

  it('rejects isFood=true with no usable foods', () => {
    expect(() => normalizeMealAnalysis({ isFood: true, reply: 'x', foods: [] })).toThrow(AppError);
  });

  it('fills a reply when the model omits it', () => {
    const raw = clone();
    delete raw.reply;
    expect(normalizeMealAnalysis(raw).reply).toMatch(/rough estimate/i);
    expect(normalizeMealAnalysis(raw, { language: 'th' }).reply).toMatch(/ประมาณ/);
  });
});
