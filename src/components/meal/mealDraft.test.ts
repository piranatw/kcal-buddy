import { describe, expect, it } from 'vitest';
import type { SavedFood } from '../../../shared/types';
import type { DraftItem } from './analysisToItems';
import { buildMeal, draftTotals, itemToFields, macrosLookOff, planSavedFoodWrites, sourceFor, validateItemFields, validateMeal } from './mealDraft';

const item = (over: Partial<DraftItem> = {}): DraftItem => ({ id: 'i1', name: 'Rice', portion: '1 cup', kcal: 200, proteinG: 4, carbsG: 44, fatG: 0.5, servings: 1, origin: 'manual', ...over });
const fields = (over = {}) => ({ ...itemToFields(item()), ...over });

describe('validateItemFields', () => {
  it('accepts good input and tidies numbers', () => {
    const r = validateItemFields(fields({ kcal: '205.4', proteinG: '4,26', name: '  Rice ' }));
    expect(r).toMatchObject({ ok: true, values: { name: 'Rice', kcal: 205, proteinG: 4.3 } });
  });
  it('requires a name, portion and kcal; blank macros are 0', () => {
    const r = validateItemFields(fields({ name: ' ', portion: '', kcal: '', proteinG: '' }));
    expect(r).toMatchObject({ ok: false, errors: { name: 'required', portion: 'required', kcal: 'required' } });
    expect((r as any).errors.proteinG).toBeUndefined();
  });
  it('rejects negatives, junk and silly maxima', () => {
    const r = validateItemFields(fields({ kcal: '-5', proteinG: 'abc', carbsG: '501', fatG: '1e3' }));
    expect(r).toMatchObject({ ok: false, errors: { kcal: 'negative', proteinG: 'invalid', carbsG: 'too_big', fatG: 'invalid' } });
    expect(validateItemFields(fields({ kcal: '5001' }))).toMatchObject({ ok: false, errors: { kcal: 'too_big' } });
    expect(validateItemFields(fields({ name: 'x'.repeat(81) }))).toMatchObject({ ok: false, errors: { name: 'too_long' } });
  });
});

describe('validateMeal', () => {
  const today = '2025-11-25';
  it('needs at least one item', () => {
    expect(validateMeal([], { date: today, today }).errors).toContain('no_items');
  });
  it('checks the date', () => {
    expect(validateMeal([item()], { date: 'nope', today }).errors).toContain('bad_date');
    expect(validateMeal([item()], { date: '2025-11-26', today }).errors).toContain('future_date');
    expect(validateMeal([item()], { date: today, today }).errors).toEqual([]);
  });
  it('reports per-item errors', () => {
    const r = validateMeal([item({ id: 'a', name: '' }), item({ id: 'b' })], { date: today, today });
    expect(Object.keys(r.itemErrors)).toEqual(['a']);
  });
  it('flags out-of-range servings', () => {
    expect(validateMeal([item({ servings: 0 })], { date: today, today }).itemErrors['i1']).toBeDefined();
  });
});

describe('totals and hints', () => {
  it('scales by servings', () => {
    expect(draftTotals([item({ servings: 2 }), item({ id: 'b', kcal: 100, proteinG: 0, carbsG: 0, fatG: 0 })]).kcal).toBe(500);
  });
  it('flags numbers that clearly do not add up', () => {
    expect(macrosLookOff({ kcal: 200, proteinG: 4, carbsG: 44, fatG: 0.5 })).toBe(false);
    expect(macrosLookOff({ kcal: 900, proteinG: 4, carbsG: 44, fatG: 0.5 })).toBe(true);
    expect(macrosLookOff({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 })).toBe(false);
  });
});

describe('sourceFor / buildMeal', () => {
  it('picks the source', () => {
    expect(sourceFor([item({ origin: 'ai' })], true)).toBe('photo');
    expect(sourceFor([item({ origin: 'saved' }), item({ id: 'b', origin: 'catalog' })], false)).toBe('quick');
    expect(sourceFor([item({ origin: 'saved' }), item({ id: 'b', origin: 'manual' })], false)).toBe('manual');
  });
  it('strips draft fields, keeps servings and attaches ai only for photo meals', () => {
    const ai = { provider: 'gemini', model: 'm', assumptions: [], uncertaintyLevel: 'low' as const, uncertaintyNotes: [] };
    const m = buildMeal({ date: '2025-11-25', time: '08:30', mealType: 'breakfast', items: [item({ origin: 'ai', servings: 1.5 })], note: ' hi ', source: 'photo', ai });
    expect(m.items[0]).toEqual({ id: 'i1', name: 'Rice', portion: '1 cup', kcal: 200, proteinG: 4, carbsG: 44, fatG: 0.5, servings: 1.5 });
    expect(m.note).toBe('hi');
    expect(m.ai).toBe(ai);
    expect(buildMeal({ date: '2025-11-25', time: '08:30', mealType: 'lunch', items: [item()], note: '', source: 'manual', ai }).ai).toBeUndefined();
    expect(new Date(m.loggedAt).getHours()).toBe(8);
  });
});

describe('planSavedFoodWrites', () => {
  const saved: SavedFood[] = [{ id: 's1', name: 'Rice', portion: '1 cup', kcal: 200, proteinG: 4, carbsG: 44, fatG: 0.5, uses: 3 }];
  it('bumps uses of saved foods once, even if duplicated in the meal', () => {
    const w = planSavedFoodWrites([item({ origin: 'saved', savedFoodId: 's1' }), item({ id: 'b', origin: 'saved', savedFoodId: 's1' })], saved, false);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: 'bump', food: { id: 's1', uses: 4 } });
  });
  it('creates saved foods only when asked and never for AI items', () => {
    const items = [item({ id: 'x', name: 'Som tam', portion: '1 plate', origin: 'catalog' }), item({ id: 'y', name: 'AI thing', origin: 'ai' })];
    expect(planSavedFoodWrites(items, saved, false)).toEqual([]);
    const w = planSavedFoodWrites(items, saved, true);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: 'create', food: { name: 'Som tam', uses: 1 } });
  });
  it('matches an identical existing saved food instead of duplicating', () => {
    const w = planSavedFoodWrites([item({ name: ' rice ', portion: '1 Cup' })], saved, true);
    expect(w).toEqual([{ kind: 'bump', food: { ...saved[0], uses: 4 } }]);
  });
});
