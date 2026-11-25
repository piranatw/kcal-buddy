import type { AnalyzeMealResponse, MealAnalysis } from '../../../shared/api';
import type { AiMeta, FoodItem } from '../../../shared/types';
import type { FoodSuggestion } from '../../data/thaiFoods';
import { uid } from '../../lib/id';

/** Where a review-list item came from. Drives the Estimate / approx. badges and "save to my foods". */
export type ItemOrigin = 'ai' | 'catalog' | 'saved' | 'manual';

/** A FoodItem plus UI-only bookkeeping (stripped before saving). */
export type DraftItem = FoodItem & { origin: ItemOrigin; savedFoodId?: string };

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Turn the server's analysis into editable review items: fresh ids, servings = 1, tidy numbers, origin 'ai'. */
export function analysisToItems(analysis: Pick<MealAnalysis, 'foods'>, newId: () => string = uid): DraftItem[] {
  const out: DraftItem[] = [];
  for (const f of analysis.foods ?? []) {
    const name = String(f?.name ?? '').trim() || String(f?.nameTh ?? '').trim();
    if (!name) continue;
    const nameTh = typeof f.nameTh === 'string' && f.nameTh.trim() ? f.nameTh.trim() : undefined;
    out.push({
      id: newId(),
      name,
      ...(nameTh ? { nameTh } : {}),
      portion: String(f.portion ?? '').trim() || '1 serving',
      kcal: Math.round(num(f.kcal)),
      proteinG: round1(num(f.proteinG)),
      carbsG: round1(num(f.carbsG)),
      fatG: round1(num(f.fatG)),
      servings: 1,
      origin: 'ai',
    });
  }
  return out;
}

/** Metadata kept on the saved MealEntry so the user can re-read how an estimate was made. */
export function analysisToAiMeta(res: Pick<AnalyzeMealResponse, 'provider' | 'model' | 'analysis'>): AiMeta {
  const a = res.analysis;
  return {
    provider: res.provider,
    model: res.model,
    assumptions: (a.assumptions ?? []).map(String).filter(Boolean),
    uncertaintyLevel: a.uncertainty?.level ?? 'medium',
    uncertaintyNotes: (a.uncertainty?.notes ?? []).map(String).filter(Boolean),
    reply: a.reply || undefined,
  };
}

/** Catalog / saved-food suggestion -> a review item (servings = 1). */
export function suggestionToItem(s: FoodSuggestion, newId: () => string = uid): DraftItem {
  return {
    id: newId(),
    name: s.name,
    ...(s.nameTh ? { nameTh: s.nameTh } : {}),
    portion: s.portion,
    kcal: s.kcal,
    proteinG: s.proteinG,
    carbsG: s.carbsG,
    fatG: s.fatG,
    servings: 1,
    origin: s.origin,
    ...(s.savedFoodId ? { savedFoodId: s.savedFoodId } : {}),
  };
}

/** Add the user's answer to the running list of clarifications (replacing an earlier answer to the same question). */
export function withClarification(list: { question: string; answer: string }[], question: string, answer: string): { question: string; answer: string }[] {
  const a = answer.trim();
  const q = question.trim();
  if (!a || !q) return list;
  return [...list.filter((c) => c.question !== q), { question: q, answer: a }].slice(-5);
}

/** After a re-estimate: swap the AI items for the new ones, keep anything the user added themselves. */
export function mergeReestimate(current: DraftItem[], fresh: DraftItem[]): DraftItem[] {
  return [...current.filter((i) => i.origin !== 'ai'), ...fresh];
}
