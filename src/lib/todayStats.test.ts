import { describe, it, expect } from 'vitest';
import type { MealEntry, SavedFood, WeightEntry } from '../../shared/types';
import {
  dayDiff, daysSinceLastWeight, dayPeriod, firstName, groupMealsByType, lastDaysLogged, loggingStreak, needsWeighIn, safeNum, topSavedFoods,
} from './todayStats';

const meal = (date: string, mealType: MealEntry['mealType'], kcal: number, extra: Partial<MealEntry> = {}): MealEntry => ({
  id: `${date}-${mealType}-${kcal}`, date, loggedAt: `${date}T08:00:00.000Z`, mealType, source: 'manual',
  items: [{ id: 'i', name: `food${kcal}`, portion: '1', kcal, proteinG: 1, carbsG: 1, fatG: 1 }], ...extra,
});
const w = (date: string, weightKg = 70): WeightEntry => ({ id: date, date, weightKg });

describe('groupMealsByType', () => {
  it('groups by type in fixed order and sums kcal', () => {
    const g = groupMealsByType([meal('2026-11-25', 'dinner', 600), meal('2026-11-25', 'breakfast', 300), meal('2026-11-25', 'breakfast', 100), meal('2026-11-24', 'lunch', 999)], '2026-11-25');
    expect(g.map((x) => x.type)).toEqual(['breakfast', 'dinner']);
    expect(g[0].kcal).toBe(400);
    expect(g[0].names).toEqual(['food300', 'food100']);
  });
  it('applies servings and flags photo estimates', () => {
    const m = meal('2026-11-25', 'lunch', 200, { source: 'photo' });
    m.items[0].servings = 1.5;
    const [g] = groupMealsByType([m], '2026-11-25');
    expect(g.kcal).toBe(300);
    expect(g.hasEstimate).toBe(true);
  });
});

describe('topSavedFoods', () => {
  const f = (name: string, uses: number): SavedFood => ({ id: name, name, portion: '1', kcal: 1, proteinG: 0, carbsG: 0, fatG: 0, uses });
  it('sorts by uses desc and caps', () => {
    const out = topSavedFoods([f('b', 1), f('a', 1), f('c', 9), f('d', 0)], 3);
    expect(out.map((x) => x.name)).toEqual(['c', 'a', 'b']);
  });
});

describe('logging consistency', () => {
  const meals = [meal('2026-11-25', 'lunch', 1), meal('2026-11-24', 'lunch', 1), meal('2026-11-23', 'lunch', 1), meal('2026-11-20', 'lunch', 1)];
  it('lists the last 7 days oldest first', () => {
    const d = lastDaysLogged(meals, '2026-11-25');
    expect(d).toHaveLength(7);
    expect(d[0].date).toBe('2026-11-19');
    expect(d.filter((x) => x.logged)).toHaveLength(4);
    expect(d[6]).toEqual({ date: '2026-11-25', logged: true });
  });
  it('streak counts back from today, or from yesterday if today is empty', () => {
    expect(loggingStreak(meals, '2026-11-25')).toBe(3);
    expect(loggingStreak(meals, '2026-11-26')).toBe(3);
    expect(loggingStreak(meals, '2026-11-27')).toBe(0);
    expect(loggingStreak([], '2026-11-25')).toBe(0);
  });
});

describe('weigh-in nudge', () => {
  it('dayDiff works across month boundaries', () => {
    expect(dayDiff('2026-10-30', '2026-11-02')).toBe(3);
  });
  it('null when no weights, otherwise days since newest', () => {
    expect(daysSinceLastWeight([], '2026-11-25')).toBeNull();
    expect(daysSinceLastWeight([w('2026-11-10'), w('2026-11-20')], '2026-11-25')).toBe(5);
  });
  it('nudges only after 7 days without a weigh-in', () => {
    expect(needsWeighIn([], '2026-11-25')).toBe(true);
    expect(needsWeighIn([w('2026-11-19')], '2026-11-25')).toBe(false); // 6 days ago
    expect(needsWeighIn([w('2026-11-18')], '2026-11-25')).toBe(true); // 7 days ago
  });
});

describe('small helpers', () => {
  it('safeNum clamps junk to 0', () => {
    expect(safeNum(NaN)).toBe(0);
    expect(safeNum(-3)).toBe(0);
    expect(safeNum(undefined)).toBe(0);
    expect(safeNum(1800)).toBe(1800);
  });
  it('firstName', () => {
    expect(firstName('  Piranat Wadlom ')).toBe('Piranat');
    expect(firstName(undefined)).toBe('');
  });
  it('dayPeriod', () => {
    expect(dayPeriod(8)).toBe('morning');
    expect(dayPeriod(13)).toBe('afternoon');
    expect(dayPeriod(19)).toBe('evening');
    expect(dayPeriod(2)).toBe('night');
  });
});
