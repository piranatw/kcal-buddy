import type { FoodItem, MealType } from '../../../shared/types';
import { MEAL_TYPES } from '../../lib/mealType';
import { t, type Lang } from '../ui/useLang';
import type { FieldError } from './mealDraft';

export function mealTypeLabel(lang: Lang, type: MealType): string {
  const m = MEAL_TYPES.find((x) => x.value === type);
  return m ? (lang === 'th' ? m.th : m.en) : type;
}

/** Display name in the UI language, falling back to the other one. */
export function foodName(lang: Lang, f: Pick<FoodItem, 'name' | 'nameTh'>): string {
  return lang === 'th' ? f.nameTh || f.name : f.name;
}
/** The secondary name (the other language), if any. */
export function foodAltName(lang: Lang, f: Pick<FoodItem, 'name' | 'nameTh'>): string | undefined {
  if (!f.nameTh) return undefined;
  return lang === 'th' ? f.name : f.nameTh;
}

export function fieldErrorText(lang: Lang, code: FieldError, limit?: number): string {
  switch (code) {
    case 'required': return t(lang, 'Please fill this in.', 'กรุณากรอกข้อมูลนี้');
    case 'invalid': return t(lang, 'Enter a number, like 120 or 12.5.', 'กรอกตัวเลข เช่น 120 หรือ 12.5');
    case 'negative': return t(lang, 'Use 0 or more.', 'ใช้ 0 หรือมากกว่า');
    case 'too_big': return limit ? t(lang, `That looks too high (max ${limit}).`, `ค่าสูงเกินไป (สูงสุด ${limit})`) : t(lang, 'That looks too high.', 'ค่าสูงเกินไป');
    case 'too_long': return limit ? t(lang, `Too long (max ${limit} characters).`, `ยาวเกินไป (สูงสุด ${limit} ตัวอักษร)`) : t(lang, 'Too long.', 'ยาวเกินไป');
  }
}

export const fmt0 = (n: number) => Math.round(n).toLocaleString('en-US');
export const fmt1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** "×1.5" style servings label */
export const fmtServings = (n: number) => `×${Number.isInteger(n) ? n : Math.round(n * 100) / 100}`;
