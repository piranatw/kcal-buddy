/** Pure input validation for the onboarding wizard and the target editor. */
export const LIMITS = {
  age: { min: 13, max: 100 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 25, max: 300 },
  targetKcal: { min: 800, max: 6000 },
} as const;

export type FieldKey = 'age' | 'heightCm' | 'weightKg';
export type FieldError = 'required' | 'integer' | 'range';

/** Accepts "70", "70.5" and "70,5" (decimal comma). Returns null for empty or non-numeric text. */
export function parseNum(s: string): number | null {
  const clean = (s ?? '').trim().replace(',', '.');
  if (clean === '' || !/^-?\d*\.?\d+$|^-?\d+\.$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface BodyRaw { age: string; heightCm: string; weightKg: string }
export interface BodyValues { age: number; heightCm: number; weightKg: number }

export function validateBody(raw: BodyRaw): { errors: Partial<Record<FieldKey, FieldError>>; values: BodyValues | null } {
  const errors: Partial<Record<FieldKey, FieldError>> = {};
  const age = parseNum(raw.age);
  if (age === null) errors.age = 'required';
  else if (!Number.isInteger(age)) errors.age = 'integer';
  else if (age < LIMITS.age.min || age > LIMITS.age.max) errors.age = 'range';

  const heightCm = parseNum(raw.heightCm);
  if (heightCm === null) errors.heightCm = 'required';
  else if (heightCm < LIMITS.heightCm.min || heightCm > LIMITS.heightCm.max) errors.heightCm = 'range';

  const weightKg = parseNum(raw.weightKg);
  if (weightKg === null) errors.weightKg = 'required';
  else if (weightKg < LIMITS.weightKg.min || weightKg > LIMITS.weightKg.max) errors.weightKg = 'range';

  if (Object.keys(errors).length > 0) return { errors, values: null };
  return { errors, values: { age: age!, heightCm: round1(heightCm!), weightKg: round1(weightKg!) } };
}

/** First invalid field in on-screen order, so the UI can focus it. */
export function firstInvalid(errors: Partial<Record<FieldKey, FieldError>>): FieldKey | null {
  return (['age', 'heightCm', 'weightKg'] as const).find((k) => errors[k]) ?? null;
}

/** Target kcal typed by the user: whole number within limits, else null. */
export function parseTarget(s: string): number | null {
  const n = parseNum(s);
  if (n === null) return null;
  const r = Math.round(n);
  return r >= LIMITS.targetKcal.min && r <= LIMITS.targetKcal.max ? r : null;
}

/** Clamp for stepper arithmetic. */
export function clampTarget(n: number): number {
  return Math.min(LIMITS.targetKcal.max, Math.max(LIMITS.targetKcal.min, Math.round(n)));
}
