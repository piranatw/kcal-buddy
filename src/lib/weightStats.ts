import type { Profile, WeightEntry } from '../../shared/types';
import { addDays, fromDateKey, todayKey } from './dates';
import { movingAverage } from './tdee';

export type WeightRange = '30d' | '90d' | 'all';
export const RANGE_DAYS: Record<WeightRange, number | null> = { '30d': 30, '90d': 90, all: null };

export const MIN_KG = 20;
export const MAX_KG = 400;

const DAY_MS = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Whole days between two date keys (b - a), DST-safe. */
export function daysBetween(a: string, b: string): number {
  const da = fromDateKey(a);
  const db = fromDateKey(b);
  const ms = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  return Math.round(ms / DAY_MS);
}

export function sortEntries(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

/** Entries in the range, ending today (or the given day). */
export function filterRange(entries: WeightEntry[], range: WeightRange, today: string = todayKey()): WeightEntry[] {
  const sorted = sortEntries(entries);
  const days = RANGE_DAYS[range];
  if (days === null) return sorted;
  const from = addDays(today, -(days - 1));
  return sorted.filter((e) => e.date >= from);
}

/** 7-entry trailing moving average (see movingAverage in tdee.ts), aligned with the sorted entries. */
export function smoothedSeries(entries: WeightEntry[]): { date: string; weightKg: number }[] {
  const sorted = sortEntries(entries);
  const avg = movingAverage(sorted.map((e) => e.weightKg), 7);
  return sorted.map((e, i) => ({ date: e.date, weightKg: avg[i] }));
}

export interface TrendStats {
  count: number;
  latest: { date: string; weightKg: number } | null;
  starting: { date: string; weightKg: number } | null;
  /** latest - starting (kg); null with fewer than 2 entries */
  changeSinceStart: number | null;
  /** Average of the entries in the 7 days ending at the latest entry */
  avg7: number | null;
  /** Average of the entries in the 7 days before those */
  prevAvg7: number | null;
  /** avg7 - prevAvg7; null unless both weeks have entries */
  avg7Change: number | null;
  /** kg per week from a least-squares line through up to the last 28 days; null with < 14 days of data or < 3 entries */
  weeklyRateKg: number | null;
  spanDays: number;
}

/** Least-squares slope (kg/day) of weight vs. day index. */
export function slopePerDay(points: { day: number; kg: number }[]): number | null {
  if (points.length < 2) return null;
  const mx = mean(points.map((p) => p.day));
  const my = mean(points.map((p) => p.kg));
  let num = 0;
  let den = 0;
  for (const p of points) { num += (p.day - mx) * (p.kg - my); den += (p.day - mx) ** 2; }
  return den === 0 ? null : num / den;
}

/** All "trend" numbers for the weight screen. Pure: depends only on the entries. Values are rounded to sensible precision. */
export function computeTrend(entries: WeightEntry[]): TrendStats {
  const sorted = sortEntries(entries);
  const empty: TrendStats = { count: 0, latest: null, starting: null, changeSinceStart: null, avg7: null, prevAvg7: null, avg7Change: null, weeklyRateKg: null, spanDays: 0 };
  if (sorted.length === 0) return empty;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const spanDays = daysBetween(first.date, last.date);

  const inWindow = (from: number, to: number) => sorted.filter((e) => {
    const age = daysBetween(e.date, last.date); // 0 = latest day
    return age >= from && age <= to;
  });
  const wk = inWindow(0, 6);
  const prev = inWindow(7, 13);
  const avg7 = wk.length ? mean(wk.map((e) => e.weightKg)) : null;
  const prevAvg7 = prev.length ? mean(prev.map((e) => e.weightKg)) : null;

  let weeklyRateKg: number | null = null;
  const recent = sorted.filter((e) => daysBetween(e.date, last.date) <= 27);
  if (recent.length >= 3) {
    const recentSpan = daysBetween(recent[0].date, last.date);
    if (recentSpan >= 14) {
      const slope = slopePerDay(recent.map((e) => ({ day: daysBetween(recent[0].date, e.date), kg: e.weightKg })));
      if (slope !== null) weeklyRateKg = round2(slope * 7);
    }
  }

  return {
    count: sorted.length,
    latest: { date: last.date, weightKg: last.weightKg },
    starting: { date: first.date, weightKg: first.weightKg },
    changeSinceStart: sorted.length >= 2 ? round1(last.weightKg - first.weightKg) : null,
    avg7: avg7 === null ? null : round1(avg7),
    prevAvg7: prevAvg7 === null ? null : round1(prevAvg7),
    avg7Change: avg7 !== null && prevAvg7 !== null ? round1(avg7 - prevAvg7) : null,
    weeklyRateKg,
    spanDays,
  };
}

/** "+0.4" / "−0.4" / "0.0" with a real minus sign. Neutral: no colour or judgement is attached. */
export function formatSigned(n: number, decimals = 1): string {
  const v = Number(n.toFixed(decimals));
  if (v === 0) return (0).toFixed(decimals);
  return `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(decimals)}`;
}

export const PROFILE_PROMPT_MIN_DIFF_KG = 2;
export const PROFILE_PROMPT_MIN_AGE_DAYS = 7;

/**
 * Gently suggest refreshing the profile (and so the calorie estimate) when the saved profile weight differs
 * from the latest weigh-in by >= 2 kg and the profile was last updated at least a week ago.
 */
export function shouldSuggestProfileUpdate(profile: Pick<Profile, 'weightKg' | 'updatedAt'> | null, latest: { weightKg: number } | null, today: string = todayKey()): boolean {
  if (!profile || !latest) return false;
  if (Math.abs(latest.weightKg - profile.weightKg) < PROFILE_PROMPT_MIN_DIFF_KG) return false;
  const updated = new Date(profile.updatedAt);
  if (isNaN(updated.getTime())) return true;
  const updatedKey = `${updated.getFullYear()}-${String(updated.getMonth() + 1).padStart(2, '0')}-${String(updated.getDate()).padStart(2, '0')}`;
  return daysBetween(updatedKey, today) >= PROFILE_PROMPT_MIN_AGE_DAYS;
}

/** Validate a typed weight. Returns the number or an error key. */
export function parseWeight(raw: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'invalid' | 'range' } {
  const s = raw.trim().replace(',', '.');
  if (!s) return { ok: false, error: 'empty' };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, error: 'invalid' };
  const v = Number(s);
  if (!Number.isFinite(v)) return { ok: false, error: 'invalid' };
  if (v < MIN_KG || v > MAX_KG) return { ok: false, error: 'range' };
  return { ok: true, value: Math.round(v * 10) / 10 };
}
