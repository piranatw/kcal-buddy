import type { MealEntry, MealType, Nutrients } from '../../shared/types';
import { mealTotals, sumNutrients } from './tdee';
import { addDays, fromDateKey, toDateKey } from './dates';

export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface MealGroup {
  type: MealType;
  meals: MealEntry[];
  totals: Nutrients;
}

export interface DaySummary {
  date: string;
  mealCount: number;
  totals: Nutrients;
}

/** True for a real calendar day written "YYYY-MM-DD" (rejects 2025-02-31 and junk). */
export function isValidDateKey(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toDateKey(fromDateKey(s)) === s;
}

/** A valid date key from a query-string value, otherwise the fallback. */
export function dateKeyOr(param: string | null | undefined, fallback: string): string {
  return isValidDateKey(param) ? param : fallback;
}

/** Meals of one day, oldest first (by logged time, then insertion order). */
export function mealsForDate(meals: MealEntry[], date: string): MealEntry[] {
  return meals
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => m.date === date)
    .sort((a, b) => a.m.loggedAt.localeCompare(b.m.loggedAt) || a.i - b.i)
    .map(({ m }) => m);
}

/** The day's meals grouped by meal type (breakfast, lunch, dinner, snack). Empty groups are left out. */
export function groupByMealType(meals: MealEntry[], date: string): MealGroup[] {
  const day = mealsForDate(meals, date);
  return MEAL_ORDER
    .map((type) => {
      const list = day.filter((m) => m.mealType === type);
      return { type, meals: list, totals: sumNutrients(list.map(mealTotals)) };
    })
    .filter((g) => g.meals.length > 0);
}

/** One row per day that has at least one meal, newest first. */
export function daySummaries(meals: MealEntry[], limit = Infinity): DaySummary[] {
  const byDate = new Map<string, MealEntry[]>();
  for (const m of meals) {
    if (!m.items || m.items.length === 0) continue;
    const list = byDate.get(m.date);
    if (list) list.push(m); else byDate.set(m.date, [m]);
  }
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, limit)
    .map(([date, list]) => ({ date, mealCount: list.length, totals: sumNutrients(list.map(mealTotals)) }));
}

/** Time part "HH:mm" (local) of an ISO timestamp, or '' if unparsable. */
export function timeOfDay(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** ISO timestamp for a local date key + "HH:mm". */
export function toLoggedAt(date: string, time: string): string {
  const base = fromDateKey(date);
  const [h, m] = /^\d{1,2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [12, 0];
  base.setHours(h, m, 0, 0);
  return base.toISOString();
}

/** "Today" / "Yesterday" / "Tue, Nov 25" in the UI language (no year, so the Thai Buddhist-era year never shows up). */
export function dayLabel(key: string, lang: 'en' | 'th', today: string = toDateKey()): string {
  if (key === today) return lang === 'th' ? 'วันนี้' : 'Today';
  if (key === addDays(today, -1)) return lang === 'th' ? 'เมื่อวาน' : 'Yesterday';
  return fromDateKey(key).toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
