import type { MealEntry, MealType, SavedFood, WeightEntry } from '../../shared/types';
import { addDays, fromDateKey } from './dates';
import { MEAL_TYPES } from './mealType';
import { mealTotals, sumNutrients } from './tdee';

/** Finite, non-negative number or 0. Keeps NaN / Infinity / negatives out of the UI. */
export function safeNum(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

export interface MealGroup {
  type: MealType;
  meals: MealEntry[];
  kcal: number;
  /** Item names across the group, in logged order. */
  names: string[];
  /** true if any meal came from a photo estimate. */
  hasEstimate: boolean;
}

/** Meals of one day grouped by meal type, in breakfast/lunch/dinner/snack order; empty groups are omitted. */
export function groupMealsByType(meals: MealEntry[], date: string, lang: 'en' | 'th' = 'en'): MealGroup[] {
  const today = meals.filter((m) => m.date === date).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  const groups: MealGroup[] = [];
  for (const { value } of MEAL_TYPES) {
    const ms = today.filter((m) => m.mealType === value);
    if (ms.length === 0) continue;
    groups.push({
      type: value,
      meals: ms,
      kcal: Math.round(sumNutrients(ms.map(mealTotals)).kcal),
      names: ms.flatMap((m) => m.items.map((i) => (lang === 'th' && i.nameTh ? i.nameTh : i.name))),
      hasEstimate: ms.some((m) => m.source === 'photo'),
    });
  }
  return groups;
}

/** Most-used saved foods first (ties: alphabetical), capped at `n`. */
export function topSavedFoods(foods: SavedFood[], n = 6): SavedFood[] {
  return [...foods]
    .sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0) || a.name.localeCompare(b.name))
    .slice(0, n);
}

export interface LoggedDay { date: string; logged: boolean }

/** The last `n` calendar days ending today (oldest first) with whether any meal was logged on each. */
export function lastDaysLogged(meals: MealEntry[], today: string, n = 7): LoggedDay[] {
  const set = new Set(meals.map((m) => m.date));
  const out: LoggedDay[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    out.push({ date, logged: set.has(date) });
  }
  return out;
}

/**
 * Consecutive logged days ending today, or ending yesterday if today is still empty
 * (so the number never "breaks" mid-day). Only ever used for celebration, never for guilt.
 */
export function loggingStreak(meals: MealEntry[], today: string): number {
  const set = new Set(meals.map((m) => m.date));
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

const DAY_MS = 86_400_000;
/** Whole calendar days between two date keys (b - a). */
export function dayDiff(a: string, b: string): number {
  return Math.round((fromDateKey(b).getTime() - fromDateKey(a).getTime()) / DAY_MS);
}

/** Days since the newest weigh-in, or null if there is none. */
export function daysSinceLastWeight(weights: WeightEntry[], today: string): number | null {
  if (weights.length === 0) return null;
  const latest = weights.reduce((a, w) => (w.date > a ? w.date : a), weights[0].date);
  return Math.max(0, dayDiff(latest, today));
}

/** true when no weigh-in exists in the last 7 days (today + 6 before). */
export function needsWeighIn(weights: WeightEntry[], today: string, windowDays = 7): boolean {
  const d = daysSinceLastWeight(weights, today);
  return d === null || d >= windowDays;
}

/** First word of a name, or '' when there is none. */
export function firstName(name?: string): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night';
export function dayPeriod(hour: number): DayPeriod {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}
