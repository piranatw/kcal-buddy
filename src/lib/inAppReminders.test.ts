import { describe, it, expect } from 'vitest';
import type { MealEntry, ReminderSetting, WeightEntry } from '../../shared/types';
import { dismissKey, dueReminders, minutesOfDay } from './inAppReminders';

const reminders: ReminderSetting[] = [
  { id: 'breakfast', enabled: true, time: '08:00' },
  { id: 'lunch', enabled: true, time: '12:30' },
  { id: 'dinner', enabled: false, time: '19:00' },
  { id: 'weight', enabled: true, time: '07:30' },
];
const at = (h: number, m = 0) => new Date(2026, 10, 25, h, m); // local 25 Nov 2026
const meal = (mealType: MealEntry['mealType']): MealEntry => ({ id: mealType, date: '2026-11-25', loggedAt: '', mealType, items: [], source: 'manual' });
const weigh: WeightEntry = { id: 'w', date: '2026-11-25', weightKg: 70 };
const base = { reminders, meals: [] as MealEntry[], weights: [] as WeightEntry[], dismissed: new Set<string>() };

describe('minutesOfDay', () => {
  it('parses and rejects', () => {
    expect(minutesOfDay('08:05')).toBe(485);
    expect(minutesOfDay('24:00')).toBeNull();
    expect(minutesOfDay('nope')).toBeNull();
  });
});

describe('dueReminders', () => {
  it('is empty before the reminder time', () => {
    expect(dueReminders({ ...base, now: at(7, 0) })).toEqual([]);
  });
  it('is due at and shortly after the time, earliest first', () => {
    expect(dueReminders({ ...base, now: at(8, 0) })).toEqual(['weight', 'breakfast']);
  });
  it('goes stale after the window (no late nagging)', () => {
    expect(dueReminders({ ...base, now: at(10, 1) })).toEqual(['weight']); // breakfast window (2 h) over, weigh-in window (3 h) still open
    expect(dueReminders({ ...base, now: at(10, 30) })).toEqual([]);
  });
  it('skips disabled reminders', () => {
    expect(dueReminders({ ...base, now: at(19, 10) })).toEqual([]);
  });
  it('skips slots that are already logged', () => {
    expect(dueReminders({ ...base, now: at(8, 10), meals: [meal('breakfast')], weights: [weigh] })).toEqual([]);
    expect(dueReminders({ ...base, now: at(12, 40), meals: [meal('dinner')] })).toEqual(['lunch']);
  });
  it('a meal logged on another day does not count', () => {
    const old = { ...meal('lunch'), date: '2026-11-24' };
    expect(dueReminders({ ...base, now: at(12, 40), meals: [old] })).toEqual(['lunch']);
  });
  it('respects dismissals', () => {
    const dismissed = new Set([dismissKey('2026-11-25', 'weight')]);
    expect(dueReminders({ ...base, now: at(8, 0), dismissed })).toEqual(['breakfast']);
  });
});
