import type { MealType } from '../../shared/types';
/** Best-guess meal slot from the clock: 04–10 breakfast, 10–15 lunch, 17–22 dinner, otherwise snack. */
export function mealTypeForNow(d: Date = new Date()): MealType {
  const h = d.getHours();
  if (h >= 4 && h < 10) return 'breakfast';
  if (h >= 10 && h < 15) return 'lunch';
  if (h >= 17 && h < 22) return 'dinner';
  return 'snack';
}
export const MEAL_TYPES: { value: MealType; en: string; th: string }[] = [
  { value: 'breakfast', en: 'Breakfast', th: 'มื้อเช้า' },
  { value: 'lunch', en: 'Lunch', th: 'มื้อกลางวัน' },
  { value: 'dinner', en: 'Dinner', th: 'มื้อเย็น' },
  { value: 'snack', en: 'Snack', th: 'ของว่าง' },
];
