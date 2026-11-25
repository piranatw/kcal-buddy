import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MealEntry, ReminderSetting, WeightEntry } from '../../shared/types';
import { useApp } from '../store/store';
import { toDateKey } from './dates';

/**
 * In-app reminders: a fallback for when push is unavailable. While the app is open, a gentle banner can appear
 * shortly after a reminder time if nothing has been logged for that slot. It is never shown late (stale), never
 * repeats after being dismissed, and never shows more than one at once.
 */
export const MEAL_WINDOW_MIN = 120;
export const WEIGHT_WINDOW_MIN = 180;

export type ReminderId = ReminderSetting['id'];

/** "HH:mm" -> minutes since midnight, or null if malformed. */
export function minutesOfDay(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time ?? '');
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export const dismissKey = (date: string, id: ReminderId) => `${date}:${id}`;

export interface DueArgs {
  now: Date;
  reminders: ReminderSetting[];
  meals: MealEntry[];
  weights: WeightEntry[];
  /** keys from dismissKey() that the user already closed today */
  dismissed: ReadonlySet<string>;
}

/** Reminder ids that should be showing right now, earliest reminder time first. */
export function dueReminders({ now, reminders, meals, weights, dismissed }: DueArgs): ReminderId[] {
  const today = toDateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const due: { id: ReminderId; at: number }[] = [];
  for (const r of reminders) {
    if (!r.enabled) continue;
    const at = minutesOfDay(r.time);
    if (at === null) continue;
    const window = r.id === 'weight' ? WEIGHT_WINDOW_MIN : MEAL_WINDOW_MIN;
    if (nowMin < at || nowMin >= at + window) continue;
    if (dismissed.has(dismissKey(today, r.id))) continue;
    const done = r.id === 'weight'
      ? weights.some((w) => w.date === today)
      : meals.some((m) => m.date === today && m.mealType === r.id);
    if (done) continue;
    due.push({ id: r.id, at });
  }
  return due.sort((a, b) => a.at - b.at).map((d) => d.id);
}

const STORE_KEY = 'kcal-buddy:reminders-dismissed';
function loadDismissed(today: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    if (raw?.date === today && Array.isArray(raw.keys)) return new Set<string>(raw.keys.filter((k: unknown) => typeof k === 'string'));
  } catch { /* ignore */ }
  return new Set();
}
function saveDismissed(today: string, set: Set<string>) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ date: today, keys: [...set] })); } catch { /* ignore */ }
}

/** Returns the reminder to show (or null) and a way to dismiss it for today. */
export function useInAppReminders(): { current: ReminderId | null; dismiss: (id: ReminderId) => void } {
  const { data } = useApp();
  const [now, setNow] = useState(() => new Date());
  const today = toDateKey(now);
  const [dismissed, setDismissed] = useState(() => loadDismissed(today));

  // Re-evaluate every 30 s and whenever the app comes back to the foreground.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 30_000);
    const onVis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // New day: forget yesterday's dismissals.
  useEffect(() => { setDismissed(loadDismissed(today)); }, [today]);

  const due = useMemo(
    () => dueReminders({ now, reminders: data.settings.reminders, meals: data.meals, weights: data.weights, dismissed }),
    [now, data.settings.reminders, data.meals, data.weights, dismissed],
  );

  const dismiss = useCallback((id: ReminderId) => {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(dismissKey(toDateKey(new Date()), id));
      saveDismissed(toDateKey(new Date()), next);
      return next;
    });
  }, []);

  return { current: due[0] ?? null, dismiss };
}
