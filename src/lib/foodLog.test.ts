import { describe, it, expect } from 'vitest';
import type { MealEntry, MealType } from '../../shared/types';
import { dateKeyOr, daySummaries, groupByMealType, isValidDateKey, mealsForDate, timeOfDay, toLoggedAt } from './foodLog';

let n = 0;
function meal(date: string, mealType: MealType, kcal: number, time = '12:00', servings = 1): MealEntry {
  n += 1;
  return {
    id: `m${n}`, date, mealType, loggedAt: toLoggedAt(date, time), source: 'manual',
    items: [{ id: `i${n}`, name: 'x', portion: '1', kcal, proteinG: 10, carbsG: 20, fatG: 5, servings }],
  };
}

describe('isValidDateKey / dateKeyOr', () => {
  it('validates real days only', () => {
    expect(isValidDateKey('2025-11-25')).toBe(true);
    expect(isValidDateKey('2025-02-31')).toBe(false);
    expect(isValidDateKey('25-11-2025')).toBe(false);
    expect(isValidDateKey(null)).toBe(false);
  });
  it('falls back', () => {
    expect(dateKeyOr('nope', '2025-01-01')).toBe('2025-01-01');
    expect(dateKeyOr('2025-03-04', '2025-01-01')).toBe('2025-03-04');
  });
});

describe('mealsForDate / groupByMealType', () => {
  const meals = [
    meal('2025-11-25', 'dinner', 700, '19:00'),
    meal('2025-11-25', 'breakfast', 300, '08:00'),
    meal('2025-11-24', 'lunch', 500),
    meal('2025-11-25', 'snack', 100, '16:00'),
    meal('2025-11-25', 'breakfast', 150, '09:30', 2),
  ];
  it('filters by day and sorts by time', () => {
    expect(mealsForDate(meals, '2025-11-25').map((m) => timeOfDay(m.loggedAt))).toEqual(['08:00', '09:30', '16:00', '19:00']);
  });
  it('groups in meal-type order and totals with servings', () => {
    const g = groupByMealType(meals, '2025-11-25');
    expect(g.map((x) => x.type)).toEqual(['breakfast', 'dinner', 'snack']);
    expect(g[0].meals).toHaveLength(2);
    expect(g[0].totals.kcal).toBe(300 + 150 * 2);
    expect(g[0].totals.proteinG).toBe(10 + 20);
  });
  it('returns [] for an empty day', () => {
    expect(groupByMealType(meals, '2030-01-01')).toEqual([]);
  });
});

describe('daySummaries', () => {
  it('lists only days with entries, newest first, with totals', () => {
    const meals = [meal('2025-11-20', 'lunch', 400), meal('2025-11-25', 'lunch', 500), meal('2025-11-25', 'dinner', 600)];
    const s = daySummaries(meals);
    expect(s.map((d) => d.date)).toEqual(['2025-11-25', '2025-11-20']);
    expect(s[0]).toMatchObject({ mealCount: 2 });
    expect(s[0].totals.kcal).toBe(1100);
  });
  it('honours the limit and skips empty meals', () => {
    const empty: MealEntry = { ...meal('2025-11-26', 'snack', 0), items: [] };
    const s = daySummaries([empty, meal('2025-11-25', 'lunch', 1), meal('2025-11-24', 'lunch', 1)], 1);
    expect(s.map((d) => d.date)).toEqual(['2025-11-25']);
  });
});

describe('time helpers', () => {
  it('round-trips local time', () => {
    expect(timeOfDay(toLoggedAt('2025-11-25', '07:05'))).toBe('07:05');
  });
  it('falls back to noon for bad time', () => {
    expect(timeOfDay(toLoggedAt('2025-11-25', ''))).toBe('12:00');
  });
});

import { dayLabel } from './foodLog';
describe('dayLabel', () => {
  it('names today and yesterday, otherwise a short date', () => {
    expect(dayLabel('2025-11-25', 'en', '2025-11-25')).toBe('Today');
    expect(dayLabel('2025-11-24', 'th', '2025-11-25')).toBe('เมื่อวาน');
    expect(dayLabel('2025-11-20', 'en', '2025-11-25')).toMatch(/Nov/);
  });
});
