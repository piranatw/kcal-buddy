import type { ActivityLevel, Goal } from '../../../shared/types';
import type { Lang } from '../ui/useLang';
import { t } from '../ui/useLang';
import type { Choice } from './ChoiceGroup';

export function activityChoices(lang: Lang): Choice<ActivityLevel>[] {
  return [
    { value: 'sedentary', title: t(lang, 'Mostly sitting', 'นั่งเป็นส่วนใหญ่'), description: t(lang, 'Desk job or studying, little or no exercise.', 'งานนั่งโต๊ะหรือเรียน แทบไม่ได้ออกกำลังกาย') },
    { value: 'light', title: t(lang, 'Lightly active', 'ขยับเบาๆ'), description: t(lang, 'Light exercise or a walk 1 to 3 days a week.', 'ออกกำลังกายเบาๆ หรือเดิน 1-3 วันต่อสัปดาห์') },
    { value: 'moderate', title: t(lang, 'Moderately active', 'ขยับปานกลาง'), description: t(lang, 'Exercise or sport 3 to 5 days a week, or on your feet often.', 'ออกกำลังกายหรือเล่นกีฬา 3-5 วันต่อสัปดาห์ หรือต้องยืนเดินบ่อย') },
    { value: 'active', title: t(lang, 'Very active', 'ขยับมาก'), description: t(lang, 'Hard exercise 6 to 7 days a week.', 'ออกกำลังกายหนัก 6-7 วันต่อสัปดาห์') },
    { value: 'very_active', title: t(lang, 'Extra active', 'ขยับมากเป็นพิเศษ'), description: t(lang, 'Physical job, or training twice a day.', 'งานใช้แรง หรือซ้อมวันละสองรอบ') },
  ];
}

export function goalChoices(lang: Lang): Choice<Goal>[] {
  return [
    { value: 'lose', title: t(lang, 'Lose weight gently', 'ลดน้ำหนักแบบค่อยเป็นค่อยไป'), description: t(lang, 'A modest daily gap (about 500 kcal), roughly 0.5 kg a week.', 'ลดจากที่ใช้ต่อวันประมาณ 500 kcal ราว 0.5 กก. ต่อสัปดาห์') },
    { value: 'maintain', title: t(lang, 'Keep my weight', 'รักษาน้ำหนัก'), description: t(lang, 'Eat about what my body uses.', 'กินใกล้เคียงกับที่ร่างกายใช้') },
    { value: 'gain', title: t(lang, 'Gain a little', 'เพิ่มน้ำหนักเล็กน้อย'), description: t(lang, 'A small daily surplus (about 300 kcal).', 'กินเกินที่ใช้เล็กน้อย ประมาณ 300 kcal ต่อวัน') },
  ];
}

export const activityLabel = (lang: Lang, a: ActivityLevel) => activityChoices(lang).find((c) => c.value === a)?.title ?? a;
export const goalLabel = (lang: Lang, g: Goal) => goalChoices(lang).find((c) => c.value === g)?.title ?? g;
