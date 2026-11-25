import { z } from 'zod';
import type { AnalyzedFood, MealAnalysis } from '../../shared/api';
import type { Nutrients } from '../../shared/types';
import { AppError } from '../errors';

export const LIMITS = {
  maxKcalPerItem: 5000,
  maxMacroGPerItem: 1000,
  maxPortionGrams: 5000,
  maxFoods: 30,
} as const;

const invalid = (msg = 'The AI returned a response that could not be understood') => new AppError('invalid_response', msg);

/** Pull JSON text out of a model reply: strips ```json fences and surrounding prose. */
export function extractJsonText(text: string): string {
  let t = text.trim();
  const fence = /^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/.exec(t);
  if (fence) t = fence[1].trim();
  if (!t.startsWith('{')) {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a !== -1 && b > a) t = t.slice(a, b + 1);
  }
  return t;
}

function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

function cleanString(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : undefined;
}

function cleanStringList(v: unknown, maxItems: number, maxChars: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const s = cleanString(x, maxChars);
    if (s) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeLevel(v: unknown, fallback: 'low' | 'medium' | 'high' = 'medium'): 'low' | 'medium' | 'high' {
  if (typeof v !== 'string') return fallback;
  const s = v.trim().toLowerCase();
  if (s.startsWith('low') || s === 'ต่ำ') return 'low';
  if (s.startsWith('high') || s === 'สูง') return 'high';
  if (s.startsWith('med') || s.startsWith('mod') || s === 'กลาง' || s === 'ปานกลาง') return 'medium';
  return fallback;
}

const rawFood = z.object({
  name: z.unknown(),
  nameTh: z.unknown().optional(),
  portion: z.unknown().optional(),
  portionGrams: z.unknown().optional(),
  kcal: z.unknown().optional(),
  proteinG: z.unknown().optional(),
  carbsG: z.unknown().optional(),
  fatG: z.unknown().optional(),
  confidence: z.unknown().optional(),
});

const rawAnalysis = z.object({
  isFood: z.unknown().optional(),
  reply: z.unknown().optional(),
  foods: z.unknown().optional(),
  assumptions: z.unknown().optional(),
  uncertainty: z.unknown().optional(),
  clarifyingQuestion: z.unknown().optional(),
});

/** Sum item nutrients (rounded: kcal to integer, macros to 0.1 g). */
export function computeTotals(foods: Nutrients[]): Nutrients {
  const sum = foods.reduce(
    (a, f) => ({ kcal: a.kcal + f.kcal, proteinG: a.proteinG + f.proteinG, carbsG: a.carbsG + f.carbsG, fatG: a.fatG + f.fatG }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  return { kcal: Math.round(sum.kcal), proteinG: round1(sum.proteinG), carbsG: round1(sum.carbsG), fatG: round1(sum.fatG) };
}

function normalizeFood(input: unknown): AnalyzedFood | null {
  const parsed = rawFood.safeParse(input);
  if (!parsed.success) return null;
  const f = parsed.data;
  const name = cleanString(f.name, 120);
  if (!name) return null;

  const protein = toNumber(f.proteinG);
  const carbs = toNumber(f.carbsG);
  const fat = toNumber(f.fatG);
  let kcal = toNumber(f.kcal);
  if (kcal === undefined) {
    // Derive from macros if the model omitted kcal but gave macros; otherwise drop the item.
    if (protein === undefined && carbs === undefined && fat === undefined) return null;
    kcal = 4 * (protein ?? 0) + 4 * (carbs ?? 0) + 9 * (fat ?? 0);
  }

  const grams = toNumber(f.portionGrams);
  const portionGrams = grams !== undefined && grams > 0 ? Math.round(clamp(grams, 1, LIMITS.maxPortionGrams)) : undefined;

  const food: AnalyzedFood = {
    name,
    portion: cleanString(f.portion, 120) ?? (portionGrams ? `about ${portionGrams} g` : '1 serving'),
    kcal: Math.round(clamp(kcal, 0, LIMITS.maxKcalPerItem)),
    proteinG: round1(clamp(protein ?? 0, 0, LIMITS.maxMacroGPerItem)),
    carbsG: round1(clamp(carbs ?? 0, 0, LIMITS.maxMacroGPerItem)),
    fatG: round1(clamp(fat ?? 0, 0, LIMITS.maxMacroGPerItem)),
    confidence: normalizeLevel(f.confidence),
  };
  const nameTh = cleanString(f.nameTh, 120);
  if (nameTh) food.nameTh = nameTh;
  if (portionGrams !== undefined) food.portionGrams = portionGrams;
  return food;
}

function toBool(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === 'true') return true;
    if (s === 'false') return false;
  }
  return undefined;
}

/**
 * Validate + normalize an already JSON.parse'd model object into a MealAnalysis.
 * Clamps nonsense numbers, drops unusable items, recomputes totals from the items.
 */
export function normalizeMealAnalysis(value: unknown, opts: { language?: 'en' | 'th' } = {}): MealAnalysis {
  const top = rawAnalysis.safeParse(value);
  if (!top.success) throw invalid();
  const r = top.data;

  const foodsRaw = Array.isArray(r.foods) ? r.foods.slice(0, LIMITS.maxFoods) : [];
  const foods = foodsRaw.map(normalizeFood).filter((f): f is AnalyzedFood => f !== null);
  const isFood = toBool(r.isFood) ?? foods.length > 0;
  const th = opts.language === 'th';

  if (!isFood) {
    return {
      isFood: false,
      reply:
        cleanString(r.reply, 600) ??
        (th ? 'ดูเหมือนรูปนี้ไม่ใช่อาหารนะ ลองถ่ายรูปมื้ออาหารอีกครั้งได้เลย' : "This doesn't look like a meal. Feel free to try another photo!"),
      foods: [],
      totals: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      assumptions: [],
      uncertainty: { level: 'low', notes: [] },
      clarifyingQuestion: null,
    };
  }

  if (foods.length === 0) throw invalid('The AI did not return any usable foods');

  const totals = computeTotals(foods);
  const unc = typeof r.uncertainty === 'object' && r.uncertainty !== null ? (r.uncertainty as Record<string, unknown>) : {};
  const assumptions = cleanStringList(r.assumptions, 12, 300);
  const reply =
    cleanString(r.reply, 800) ??
    (th
      ? `ประมาณการคร่าว ๆ ประมาณ ${totals.kcal} กิโลแคลอรี ปรับแก้ได้ตามต้องการ`
      : `Rough estimate: about ${totals.kcal} kcal. Feel free to edit anything that looks off.`);

  return {
    isFood: true,
    reply,
    foods,
    totals,
    assumptions,
    uncertainty: { level: normalizeLevel(unc.level), notes: cleanStringList(unc.notes, 8, 300) },
    clarifyingQuestion: cleanString(r.clarifyingQuestion, 300) ?? null,
  };
}

/** Parse the raw model text (possibly fenced) into a MealAnalysis. Throws AppError('invalid_response'). */
export function parseMealAnalysis(text: string, opts: { language?: 'en' | 'th' } = {}): MealAnalysis {
  let value: unknown;
  try {
    value = JSON.parse(extractJsonText(text));
  } catch {
    throw invalid();
  }
  return normalizeMealAnalysis(value, opts);
}
