import { useMemo } from 'react';
import type { SavedFood } from '../../../shared/types';
import { todayKey } from '../../lib/dates';
import { uid } from '../../lib/id';
import { MEAL_TYPES, mealTypeForNow } from '../../lib/mealType';
import { topSavedFoods } from '../../lib/todayStats';
import { useMascot } from '../../mascot';
import { useApp } from '../../store/store';
import { useToast } from '../ui/Toast';
import { t, useLang } from '../ui/useLang';

/** One-tap chips for the most-used saved foods. Adds a meal for the current meal slot, with Undo. */
export default function QuickAdd({ date }: { date: string }) {
  const { data, actions } = useApp();
  const lang = useLang();
  const toast = useToast();
  const mascot = useMascot();
  const foods = useMemo(() => topSavedFoods(data.savedFoods, 6), [data.savedFoods]);

  if (foods.length === 0) {
    return (
      <p className="muted text-sm">
        {t(lang, 'Foods you log often will show up here for one-tap adding.', 'อาหารที่คุณจดบ่อยจะมาอยู่ตรงนี้ กดครั้งเดียวก็เพิ่มได้')}
      </p>
    );
  }

  function add(food: SavedFood) {
    const mealType = mealTypeForNow();
    const meal = actions.addMeal({
      date: date || todayKey(),
      loggedAt: new Date().toISOString(),
      mealType,
      source: 'quick',
      items: [{
        id: uid(), name: food.name, nameTh: food.nameTh, portion: food.portion,
        kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG, servings: 1,
      }],
    });
    actions.upsertSavedFood({ ...food, uses: (food.uses ?? 0) + 1 });
    const slot = MEAL_TYPES.find((m) => m.value === mealType)!;
    const label = lang === 'th' && food.nameTh ? food.nameTh : food.name;
    toast.show(
      t(lang, `Added ${label} to ${slot.en.toLowerCase()}`, `เพิ่ม ${label} ใน${slot.th}แล้ว`),
      {
        kind: 'success',
        action: {
          label: t(lang, 'Undo', 'ยกเลิก'),
          onClick: () => { actions.deleteMeal(meal.id); actions.upsertSavedFood(food); },
        },
      },
    );
    mascot.react('meal_logged');
  }

  return (
    <div className="chip-row chip-row-scroll" role="group" aria-label={t(lang, 'Quick add your usual foods', 'เพิ่มอาหารที่กินบ่อยอย่างเร็ว')}>
      {foods.map((f) => {
        const label = lang === 'th' && f.nameTh ? f.nameTh : f.name;
        return (
          <button
            key={f.id}
            type="button"
            className="chip"
            onClick={() => add(f)}
            aria-label={t(lang, `Add ${label}, ${Math.round(f.kcal)} kilocalories`, `เพิ่ม ${label} ${Math.round(f.kcal)} กิโลแคลอรี`)}
          >
            {label} <span className="quick-chip-kcal" aria-hidden="true">{Math.round(f.kcal)}</span>
          </button>
        );
      })}
    </div>
  );
}
