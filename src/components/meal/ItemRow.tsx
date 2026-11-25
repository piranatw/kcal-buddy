import type { FoodItem } from '../../../shared/types';
import { Icon, Stepper, t, useLang } from '../ui';
import { itemTotals } from '../../lib/tdee';
import type { DraftItem } from './analysisToItems';
import { LIMITS, type ItemErrors } from './mealDraft';
import { fieldErrorText, fmt0, fmt1, foodAltName, foodName, fmtServings } from './mealText';

const FIELD_LABEL: Record<string, string> = { kcal: 'kcal', proteinG: 'protein', carbsG: 'carbs', fatG: 'fat', name: 'name', portion: 'portion' };

export interface ItemRowProps {
  item: DraftItem;
  errors?: ItemErrors;
  onServings: (v: number) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

function DuplicateIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" />
    </svg>
  );
}

/** One food in the review list: name, portion, scaled kcal/macros, servings stepper, edit / duplicate / remove. */
export function ItemRow({ item, errors, onServings, onEdit, onDuplicate, onRemove }: ItemRowProps) {
  const lang = useLang();
  const tot = itemTotals(item);
  const alt = foodAltName(lang, item);
  const name = foodName(lang, item);
  const bad = errors && Object.keys(errors).length > 0;
  return (
    <li className={`meal-item${bad ? ' has-error' : ''}`}>
      <div className="meal-item-head">
        <div className="list-row-main">
          <span className="list-row-title meal-item-name">{name}</span>
          <span className="list-row-sub">{item.portion}{alt ? ` · ${alt}` : ''}</span>
        </div>
        <div className="list-row-end meal-item-kcal">
          <div>{fmt0(tot.kcal)} <small className="muted">kcal</small></div>
          <div className="badges">
            {item.origin === 'ai' && <span className="badge badge-estimate">{t(lang, 'Estimate', 'ประมาณการ')}</span>}
            {item.origin === 'catalog' && <span className="badge">{t(lang, 'approx.', 'โดยประมาณ')}</span>}
          </div>
        </div>
      </div>
      <div className="meal-item-macros text-sm muted tabular">
        {t(lang, 'P', 'โปรตีน')} {fmt1(tot.proteinG)} g · {t(lang, 'C', 'คาร์บ')} {fmt1(tot.carbsG)} g · {t(lang, 'F', 'ไขมัน')} {fmt1(tot.fatG)} g
      </div>
      {bad && (
        <div className="field-error" role="alert">
          <Icon name="warning" size={16} />
          {(Object.entries(errors!) as [string, NonNullable<ItemErrors[keyof ItemErrors]>][]).map(([k, v]) => `${FIELD_LABEL[k] ?? k}: ${fieldErrorText(lang, v, k === 'kcal' ? LIMITS.kcalMax : LIMITS.macroMax)}`).join(' ')}
          {' '}{t(lang, 'Tap edit to fix.', 'แตะแก้ไขเพื่อแก้')}
        </div>
      )}
      <div className="meal-item-actions">
        <Stepper
          value={item.servings ?? 1}
          onChange={onServings}
          min={LIMITS.servingsMin}
          max={LIMITS.servingsMax}
          step={0.5}
          label={t(lang, `servings of ${name}`, `จำนวนเสิร์ฟของ ${name}`)}
          format={(v) => fmtServings(v)}
        />
        <div className="row gap-1">
          <button type="button" className="icon-btn" onClick={onEdit} aria-label={t(lang, `Edit ${name}`, `แก้ไข ${name}`)}><Icon name="edit" /></button>
          <button type="button" className="icon-btn" onClick={onDuplicate} aria-label={t(lang, `Duplicate ${name}`, `ทำซ้ำ ${name}`)}><DuplicateIcon /></button>
          <button type="button" className="icon-btn" onClick={onRemove} aria-label={t(lang, `Remove ${name}`, `ลบ ${name}`)}><Icon name="trash" /></button>
        </div>
      </div>
    </li>
  );
}

export type { FoodItem };
