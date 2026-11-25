import type { AiMeta, FoodItem, MealEntry, MealType, Nutrients, SavedFood } from '../../../shared/types';
import { itemTotals, sumNutrients } from '../../lib/tdee';
import { isValidDateKey, toLoggedAt } from '../../lib/foodLog';
import { normalizeText } from '../../data/thaiFoods';
import type { DraftItem } from './analysisToItems';

export const LIMITS = {
  kcalMax: 5000, // per portion
  macroMax: 500, // grams per portion
  servingsMin: 0.5,
  servingsMax: 20,
  nameMax: 80,
  portionMax: 80,
  noteMax: 300,
} as const;

export type FieldError = 'required' | 'invalid' | 'negative' | 'too_big' | 'too_long';
export type ItemField = 'name' | 'nameTh' | 'portion' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG';
export type ItemErrors = Partial<Record<ItemField, FieldError>>;

/** Raw text values of the item-edit form. */
export interface ItemFields {
  name: string;
  nameTh: string;
  portion: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : String(round1(n)));

export function itemToFields(i: Pick<FoodItem, 'name' | 'nameTh' | 'portion' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>): ItemFields {
  return { name: i.name, nameTh: i.nameTh ?? '', portion: i.portion, kcal: fmtNum(i.kcal), proteinG: fmtNum(i.proteinG), carbsG: fmtNum(i.carbsG), fatG: fmtNum(i.fatG) };
}

export const EMPTY_FIELDS: ItemFields = { name: '', nameTh: '', portion: '1 serving', kcal: '', proteinG: '', carbsG: '', fatG: '' };

function parseNum(raw: string, max: number, requiredField: boolean): { value: number } | { error: FieldError } {
  const s = raw.trim().replace(',', '.');
  if (!s) return requiredField ? { error: 'required' } : { value: 0 }; // blank macros count as 0
  if (!/^-?\d*\.?\d+$/.test(s)) return { error: 'invalid' };
  const v = Number(s);
  if (!Number.isFinite(v)) return { error: 'invalid' };
  if (v < 0) return { error: 'negative' };
  if (v > max) return { error: 'too_big' };
  return { value: v };
}

/** Validate the item-edit form. On success returns tidy numbers; on failure per-field error codes. */
export function validateItemFields(f: ItemFields): { ok: true; values: Pick<FoodItem, 'name' | 'nameTh' | 'portion' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG'> } | { ok: false; errors: ItemErrors } {
  const errors: ItemErrors = {};
  const name = f.name.trim();
  const nameTh = f.nameTh.trim();
  const portion = f.portion.trim();
  if (!name) errors.name = 'required';
  else if (name.length > LIMITS.nameMax) errors.name = 'too_long';
  if (nameTh.length > LIMITS.nameMax) errors.nameTh = 'too_long';
  if (!portion) errors.portion = 'required';
  else if (portion.length > LIMITS.portionMax) errors.portion = 'too_long';

  const kcal = parseNum(f.kcal, LIMITS.kcalMax, true);
  const p = parseNum(f.proteinG, LIMITS.macroMax, false);
  const c = parseNum(f.carbsG, LIMITS.macroMax, false);
  const fat = parseNum(f.fatG, LIMITS.macroMax, false);
  if ('error' in kcal) errors.kcal = kcal.error;
  if ('error' in p) errors.proteinG = p.error;
  if ('error' in c) errors.carbsG = c.error;
  if ('error' in fat) errors.fatG = fat.error;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    values: {
      name,
      ...(nameTh ? { nameTh } : {}),
      portion,
      kcal: Math.round((kcal as { value: number }).value),
      proteinG: round1((p as { value: number }).value),
      carbsG: round1((c as { value: number }).value),
      fatG: round1((fat as { value: number }).value),
    },
  };
}

/** Re-validate an item that is already in the list (e.g. straight from the AI). */
export function validateItem(i: FoodItem): ItemErrors {
  const r = validateItemFields(itemToFields(i));
  const errors: ItemErrors = r.ok ? {} : { ...r.errors };
  const s = i.servings ?? 1;
  if (!(s >= LIMITS.servingsMin && s <= LIMITS.servingsMax)) errors.portion = errors.portion ?? 'invalid';
  return errors;
}

export type MealError = 'no_items' | 'bad_date' | 'future_date' | 'note_too_long';

export function validateMeal(items: FoodItem[], opts: { date: string; note?: string; today: string }): { errors: MealError[]; itemErrors: Record<string, ItemErrors> } {
  const errors: MealError[] = [];
  if (items.length === 0) errors.push('no_items');
  if (!isValidDateKey(opts.date)) errors.push('bad_date');
  else if (opts.date > opts.today) errors.push('future_date');
  if ((opts.note ?? '').length > LIMITS.noteMax) errors.push('note_too_long');
  const itemErrors: Record<string, ItemErrors> = {};
  for (const i of items) {
    const e = validateItem(i);
    if (Object.keys(e).length) itemErrors[i.id] = e;
  }
  return { errors, itemErrors };
}

export function draftTotals(items: FoodItem[]): Nutrients {
  return sumNutrients(items.map(itemTotals));
}

/** kcal implied by the macros (4/4/9). Used only for a gentle "numbers don't quite add up" hint. */
export function macroKcal(n: Pick<Nutrients, 'proteinG' | 'carbsG' | 'fatG'>): number {
  return n.proteinG * 4 + n.carbsG * 4 + n.fatG * 9;
}
export function macrosLookOff(n: Nutrients): boolean {
  if (macroKcal(n) <= 0) return false; // no macros entered yet: nothing to compare, don't nag
  const implied = macroKcal(n);
  return Math.abs(implied - n.kcal) > Math.max(80, n.kcal * 0.4);
}

export function sourceFor(items: DraftItem[], hasAiResult: boolean): MealEntry['source'] {
  if (hasAiResult || items.some((i) => i.origin === 'ai')) return 'photo';
  if (items.length > 0 && items.every((i) => i.origin === 'saved' || i.origin === 'catalog')) return 'quick';
  return 'manual';
}

export interface BuildMealInput {
  date: string;
  time: string;
  mealType: MealType;
  items: DraftItem[];
  note: string;
  source: MealEntry['source'];
  ai?: AiMeta;
}

/** Final MealEntry (without id): draft-only fields removed, numbers tidied. */
export function buildMeal(input: BuildMealInput): Omit<MealEntry, 'id'> {
  const items: FoodItem[] = input.items.map((i) => ({
    id: i.id,
    name: i.name.trim(),
    ...(i.nameTh?.trim() ? { nameTh: i.nameTh.trim() } : {}),
    portion: i.portion.trim(),
    kcal: Math.round(i.kcal),
    proteinG: round1(i.proteinG),
    carbsG: round1(i.carbsG),
    fatG: round1(i.fatG),
    servings: i.servings ?? 1,
  }));
  const note = input.note.trim();
  return {
    date: input.date,
    loggedAt: toLoggedAt(input.date, input.time),
    mealType: input.mealType,
    items,
    ...(note ? { note } : {}),
    source: input.source,
    ...(input.source === 'photo' && input.ai ? { ai: input.ai } : {}),
  };
}

export type SavedFoodWrite =
  | { kind: 'bump'; food: SavedFood }
  | { kind: 'create'; food: Omit<SavedFood, 'id' | 'uses'> & { uses: number } };

const savedKey = (name: string, portion: string) => `${normalizeText(name)}|${normalizeText(portion)}`;

/**
 * Which saved foods to touch when a meal is saved:
 *  - items picked from "my foods" bump that food's `uses` (once per food);
 *  - when `saveNew` is ticked, other non-AI items become saved foods (or bump an identical existing one).
 * Nutrients are stored per portion (not multiplied by servings).
 */
export function planSavedFoodWrites(items: DraftItem[], saved: SavedFood[], saveNew: boolean): SavedFoodWrite[] {
  const writes: SavedFoodWrite[] = [];
  const touched = new Set<string>();
  const byKey = new Map(saved.map((f) => [savedKey(f.name, f.portion), f]));
  const byId = new Map(saved.map((f) => [f.id, f]));
  const newKeys = new Set<string>();

  for (const i of items) {
    if (i.origin === 'ai') continue;
    if (i.origin === 'saved' && i.savedFoodId && byId.has(i.savedFoodId)) {
      if (!touched.has(i.savedFoodId)) { touched.add(i.savedFoodId); const f = byId.get(i.savedFoodId)!; writes.push({ kind: 'bump', food: { ...f, uses: f.uses + 1 } }); }
      continue;
    }
    if (!saveNew) continue;
    const key = savedKey(i.name, i.portion);
    const existing = byKey.get(key);
    if (existing) {
      if (!touched.has(existing.id)) { touched.add(existing.id); writes.push({ kind: 'bump', food: { ...existing, uses: existing.uses + 1 } }); }
    } else if (!newKeys.has(key)) {
      newKeys.add(key);
      writes.push({ kind: 'create', food: { name: i.name.trim(), ...(i.nameTh?.trim() ? { nameTh: i.nameTh.trim() } : {}), portion: i.portion.trim(), kcal: Math.round(i.kcal), proteinG: round1(i.proteinG), carbsG: round1(i.carbsG), fatG: round1(i.fatG), uses: 1 } });
    }
  }
  return writes;
}
