import type { AppData } from '../../../shared/types';
import { normalize } from '../../store/store';

export interface BackupSummary { meals: number; weights: number; savedFoods: number; hasProfile: boolean }
export type BackupProblem = 'unreadable' | 'wrong-format' | 'damaged';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);

/**
 * Validates the text of a backup file before it may replace the app's data.
 * Checks the container, then the shape of every record the screens rely on, so a bad file can't crash the app later.
 */
export function inspectBackup(text: string): { ok: true; summary: BackupSummary; data: AppData } | { ok: false; problem: BackupProblem } {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, problem: 'unreadable' }; }
  if (!isObj(parsed) || parsed.version !== 1) return { ok: false, problem: 'wrong-format' };
  const lists = ['meals', 'weights', 'savedFoods'] as const;
  for (const k of lists) if (parsed[k] !== undefined && !Array.isArray(parsed[k])) return { ok: false, problem: 'damaged' };

  const data = normalize(parsed);
  const p = data.profile as unknown;
  if (p !== null && !(isObj(p) && num(p.age) && num(p.heightCm) && num(p.weightKg) && num(p.targetKcal))) return { ok: false, problem: 'damaged' };
  const mealsOk = data.meals.every((m) => isObj(m) && typeof m.id === 'string' && DATE.test(String(m.date)) && Array.isArray(m.items)
    && m.items.every((i) => isObj(i) && num(i.kcal)));
  const weightsOk = data.weights.every((w) => isObj(w) && DATE.test(String(w.date)) && num(w.weightKg));
  const foodsOk = data.savedFoods.every((f) => isObj(f) && typeof f.name === 'string' && num(f.kcal));
  if (!mealsOk || !weightsOk || !foodsOk) return { ok: false, problem: 'damaged' };

  return {
    ok: true,
    data,
    summary: { meals: data.meals.length, weights: data.weights.length, savedFoods: data.savedFoods.length, hasProfile: data.profile !== null },
  };
}

export const backupFileName = (dateKey: string) => `kcal-buddy-backup-${dateKey}.json`;
