import { useId, useMemo, useState } from 'react';
import type { SavedFood } from '../../../shared/types';
import { savedToSuggestion, searchFoods, type FoodSuggestion } from '../../data/thaiFoods';
import { Icon, t, useLang } from '../ui';
import { fmt0, foodName } from './mealText';

export interface FoodSearchProps {
  savedFoods: SavedFood[];
  onPick: (s: FoodSuggestion) => void;
  autoFocus?: boolean;
  /** show the "often eaten" chips under the box */
  showOften?: boolean;
}

/** Search saved foods + the Thai catalog (Thai or English) and tap a result to add it. Also shows "often eaten" chips. */
export function FoodSearch({ savedFoods, onPick, autoFocus, showOften = true }: FoodSearchProps) {
  const lang = useLang();
  const id = useId();
  const [q, setQ] = useState('');
  const results = useMemo(() => searchFoods(q, savedFoods, 10), [q, savedFoods]);
  const often = useMemo(
    () => [...savedFoods].filter((f) => f.uses > 0).sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name)).slice(0, 8),
    [savedFoods],
  );
  const searching = q.trim().length > 0;

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={`${id}-q`}>{t(lang, 'Search foods', 'ค้นหาอาหาร')}</label>
        <input
          id={`${id}-q`}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t(lang, 'Pad thai, ข้าวมันไก่, banana…', 'ผัดไทย, ข้าวมันไก่, กล้วย…')}
          autoComplete="off"
          autoCapitalize="none"
          autoFocus={autoFocus}
          enterKeyHint="search"
          aria-describedby={`${id}-hint`}
        />
        <div id={`${id}-hint`} className="field-hint">{t(lang, 'Your saved foods come first. Catalog numbers are rough, and you can edit them.', 'อาหารที่บันทึกไว้จะขึ้นก่อน ตัวเลขในแคตตาล็อกเป็นค่าประมาณ แก้ไขได้')}</div>
      </div>

      <div aria-live="polite">
        {searching && results.length === 0 && (
          <p className="muted text-sm">{t(lang, 'No match. You can add it manually instead.', 'ไม่พบ ลองเพิ่มเองแทนได้เลย')}</p>
        )}
        {results.length > 0 && (
          <ul className="list food-results" aria-label={t(lang, 'Search results', 'ผลการค้นหา')}>
            {results.map((r) => (
              <li key={r.key}>
                <button type="button" className="list-row" onClick={() => { onPick(r); setQ(''); }}>
                  <span className="list-row-main">
                    <span className="list-row-title">{foodName(lang, r)}</span>
                    <span className="list-row-sub">{r.portion}{r.nameTh && lang !== 'th' ? ` · ${r.nameTh}` : r.nameTh ? ` · ${r.name}` : ''}</span>
                  </span>
                  <span className="list-row-end">
                    {fmt0(r.kcal)} <small className="muted">kcal</small>
                    <div className="badges">{r.origin === 'saved' ? <span className="badge badge-primary">{t(lang, 'My food', 'ของฉัน')}</span> : <span className="badge">{t(lang, 'approx.', 'โดยประมาณ')}</span>}</div>
                  </span>
                  <Icon name="plus" size={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showOften && !searching && often.length > 0 && (
        <div className="stack-sm">
          <h3 className="text-md">{t(lang, 'Often eaten', 'กินบ่อย')}</h3>
          <div className="chip-row">
            {often.map((f) => (
              <button key={f.id} type="button" className="chip" onClick={() => onPick(savedToSuggestion(f))} aria-label={t(lang, `Add ${foodName(lang, f)}, ${fmt0(f.kcal)} kcal`, `เพิ่ม ${foodName(lang, f)} ${fmt0(f.kcal)} กิโลแคลอรี่`)}>
                <Icon name="plus" size={16} />{foodName(lang, f)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
