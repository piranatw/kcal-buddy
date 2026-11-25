import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { MealEntry } from '../../../shared/types';
import { MEAL_TYPES } from '../../lib/mealType';
import { groupMealsByType } from '../../lib/todayStats';
import { Mascot, useMascot } from '../../mascot';
import { t, useLang } from '../ui/useLang';

const ICON: Record<string, string> = { breakfast: '☕', lunch: '🍜', dinner: '🍽️', snack: '🍪' };

/** Today's meals, one compact row per meal type. Each row deep-links to that day in the food log. */
export default function MealsToday({ meals, date }: { meals: MealEntry[]; date: string }) {
  const lang = useLang();
  const mascot = useMascot();
  const groups = useMemo(() => groupMealsByType(meals, date, lang), [meals, date, lang]);
  const to = `/log?date=${date}`;

  if (groups.length === 0) {
    return (
      <div className="card empty-state">
        {mascot.enabled && <Mascot expression="happy" size={96} />}
        <h3>{t(lang, 'Nothing logged yet today', 'วันนี้ยังไม่ได้จดอะไร')}</h3>
        <p>{t(lang, "That's okay! Take a photo or add something whenever you're ready.", 'ไม่เป็นไรเลย! ถ่ายรูปหรือเพิ่มอาหารตอนไหนก็ได้ที่พร้อมนะ')}</p>
      </div>
    );
  }

  return (
    <div className="card">
      <ul className="list">
        {groups.map((g) => {
          const slot = MEAL_TYPES.find((m) => m.value === g.type)!;
          const label = t(lang, slot.en, slot.th);
          return (
            <li key={g.type}>
              <Link className="list-row" to={to} aria-label={t(lang, `${label}, ${g.kcal} kilocalories. Open in food log.`, `${label} ${g.kcal} กิโลแคลอรี เปิดในบันทึกอาหาร`)}>
                <span className="list-row-icon" aria-hidden="true">{ICON[g.type]}</span>
                <span className="list-row-main">
                  <span className="list-row-title">{label}</span>
                  <span className="list-row-sub truncate">{g.names.join(', ')}</span>
                </span>
                <span className="list-row-end">
                  {g.hasEstimate && <span className="badge badge-estimate" style={{ marginRight: '0.5rem' }}>{t(lang, 'Estimate', 'ค่าประมาณ')}</span>}
                  {g.kcal.toLocaleString()} kcal
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
