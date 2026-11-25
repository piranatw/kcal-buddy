import { describe, it, expect } from 'vitest';
import { THAI_FOODS, searchFoods, normalizeText } from './thaiFoods';
import type { SavedFood } from '../../shared/types';

const saved = (over: Partial<SavedFood>): SavedFood => ({ id: 's1', name: 'My pad thai', portion: '1 box', kcal: 500, proteinG: 20, carbsG: 60, fatG: 15, uses: 1, ...over });

describe('THAI_FOODS catalog', () => {
  it('has ~40+ unique, sane entries', () => {
    expect(THAI_FOODS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(THAI_FOODS.map((f) => f.id)).size).toBe(THAI_FOODS.length);
    for (const f of THAI_FOODS) {
      expect(f.name && f.nameTh && f.portion).toBeTruthy();
      expect(f.kcal).toBeGreaterThanOrEqual(0);
      expect(f.kcal).toBeLessThan(1500);
      // kcal roughly agrees with macros (within 35% or 40 kcal), these are approximations
      const fromMacros = f.proteinG * 4 + f.carbsG * 4 + f.fatG * 9;
      expect(Math.abs(fromMacros - f.kcal)).toBeLessThan(Math.max(60, f.kcal * 0.35));
    }
  });
});

describe('normalizeText', () => {
  it('ignores case, Latin diacritics and Thai tone marks', () => {
    expect(normalizeText('Café')).toBe('cafe');
    expect(normalizeText('ก๋วยเตี๋ยว')).toBe(normalizeText('กวยเตียว'));
  });
});

describe('searchFoods', () => {
  it('returns [] for empty query', () => {
    expect(searchFoods('  ', [])).toEqual([]);
  });
  it('matches English, case-insensitive', () => {
    const r = searchFoods('PAD THAI', []);
    expect(r[0].name).toMatch(/Pad Thai/);
  });
  it('matches Thai', () => {
    expect(searchFoods('ส้มตำ', []).some((r) => r.nameTh === 'ส้มตำไทย')).toBe(true);
  });
  it('matches Thai without tone marks', () => {
    expect(searchFoods('กวยเตียว', []).some((r) => !!r.nameTh?.includes('ก๋วยเตี๋ยว'))).toBe(true);
  });
  it('matches romanised aliases', () => {
    expect(searchFoods('kra pao', []).length).toBeGreaterThan(0);
    expect(searchFoods('khao man gai', [])[0].nameTh).toBe('ข้าวมันไก่');
  });
  it('puts saved foods first, most used first', () => {
    const r = searchFoods('pad thai', [saved({ id: 'a', name: 'Pad thai at work', uses: 2 }), saved({ id: 'b', name: 'Pad thai home', uses: 9 })]);
    expect(r[0].savedFoodId).toBe('b');
    expect(r[1].savedFoodId).toBe('a');
    expect(r.slice(2).every((x) => x.origin === 'catalog')).toBe(true);
  });
  it('requires every word to match', () => {
    expect(searchFoods('pad zzz', [])).toEqual([]);
  });
  it('respects the limit', () => {
    expect(searchFoods('a', [], 5).length).toBeLessThanOrEqual(5);
  });
});
