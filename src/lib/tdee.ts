import type { ActivityLevel, Goal, Profile, Sex, Nutrients, FoodItem, MealEntry } from '../../shared/types';

/**
 * TDEE estimate = BMR x activity factor.
 * BMR: Mifflin–St Jeor (1990):  10*kg + 6.25*cm - 5*age + (male ? 5 : -161)
 * Activity factors (standard Harris–Benedict-style multipliers):
 *   sedentary 1.2, light 1.375, moderate 1.55, active 1.725, very active 1.9
 * Goal adjustment: lose -500 kcal/day (~0.5 kg/week), gain +300 kcal/day, maintain 0.
 * Floor: never suggest below 1200 (female) / 1500 (male) kcal. This is an ESTIMATE, not medical advice.
 */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};
export const GOAL_DELTA: Record<Goal, number> = { lose: -500, maintain: 0, gain: 300 };
export const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };

export interface BodyInput {
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
}

export function bmr({ age, sex, heightCm, weightKg }: Pick<BodyInput, 'age' | 'sex' | 'heightCm' | 'weightKg'>): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export function tdee(input: BodyInput): number {
  return Math.round(bmr(input) * ACTIVITY_FACTORS[input.activity]);
}

export interface TdeeResult {
  bmr: number;
  tdee: number;
  suggestedTarget: number;
  /** true if the floor raised the suggestion above (tdee + goal delta). */
  flooredBySafetyMinimum: boolean;
}

export function estimate(input: BodyInput): TdeeResult {
  const b = Math.round(bmr(input));
  const t = tdee(input);
  const raw = t + GOAL_DELTA[input.goal];
  const floor = KCAL_FLOOR[input.sex];
  const suggested = Math.round(Math.max(raw, floor) / 10) * 10;
  return { bmr: b, tdee: t, suggestedTarget: suggested, flooredBySafetyMinimum: raw < floor };
}

/** Rough macro targets from a calorie target: protein 1.6 g/kg (1.2 if maintain-ish is fine), fat 28% kcal, carbs the rest. */
export function macroTargets(targetKcal: number, weightKg: number): Omit<Nutrients, 'kcal'> {
  const proteinG = Math.round(weightKg * 1.6);
  const fatG = Math.round((targetKcal * 0.28) / 9);
  const carbsG = Math.max(0, Math.round((targetKcal - proteinG * 4 - fatG * 9) / 4));
  return { proteinG, fatG, carbsG };
}

export function profileTargets(p: Profile) {
  return { kcal: p.targetKcal, ...macroTargets(p.targetKcal, p.weightKg) };
}

// ---- nutrient sums ----
export const ZERO: Nutrients = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
export function itemTotals(i: FoodItem): Nutrients {
  const s = i.servings ?? 1;
  return { kcal: i.kcal * s, proteinG: i.proteinG * s, carbsG: i.carbsG * s, fatG: i.fatG * s };
}
export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce((a, n) => ({ kcal: a.kcal + n.kcal, proteinG: a.proteinG + n.proteinG, carbsG: a.carbsG + n.carbsG, fatG: a.fatG + n.fatG }), ZERO);
}
export function mealTotals(m: MealEntry): Nutrients {
  return sumNutrients(m.items.map(itemTotals));
}
export function dayTotals(meals: MealEntry[], date: string): Nutrients {
  return sumNutrients(meals.filter((m) => m.date === date).map(mealTotals));
}

/** Simple smoothing for the weight chart: 7-entry trailing average, so one-day swings don't dominate. */
export function movingAverage(values: number[], window = 7): number[] {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}
