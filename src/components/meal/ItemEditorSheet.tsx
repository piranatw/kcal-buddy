import { useMemo, useState } from 'react';
import type { FoodItem } from '../../../shared/types';
import { Field, Icon, Sheet, t, useLang } from '../ui';
import { fieldErrorText } from './mealText';
import { EMPTY_FIELDS, LIMITS, itemToFields, macrosLookOff, validateItemFields, type ItemErrors, type ItemFields } from './mealDraft';

type Values = Pick<FoodItem, 'name' | 'nameTh' | 'portion' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>;

export interface ItemEditorSheetProps {
  /** null = adding a new item */
  initial: Values | null;
  /** an estimate (AI / catalog) is being edited: remind the user the numbers are a guess */
  approximate?: boolean;
  onSave: (values: Values) => void;
  onClose: () => void;
}

const lenient = (s: string) => { const n = Number(s.trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

/** Bottom sheet to add or edit one food: name, portion, kcal and macros (values are for ONE portion). Mount it only while open. */
export function ItemEditorSheet({ initial, approximate, onSave, onClose }: ItemEditorSheetProps) {
  const lang = useLang();
  const [f, setF] = useState<ItemFields>(() => (initial ? itemToFields(initial) : EMPTY_FIELDS));
  const [errors, setErrors] = useState<ItemErrors>({});
  const set = (k: keyof ItemFields) => (e: { target: { value: string } }) => {
    setF((p) => ({ ...p, [k]: e.target.value }));
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }));
  };
  const off = useMemo(() => macrosLookOff({ kcal: lenient(f.kcal), proteinG: lenient(f.proteinG), carbsG: lenient(f.carbsG), fatG: lenient(f.fatG) }), [f]);
  const err = (k: keyof ItemFields, limit?: number) => (errors[k] ? fieldErrorText(lang, errors[k]!, limit) : undefined);

  function submit() {
    const r = validateItemFields(f);
    if (!r.ok) {
      setErrors(r.errors);
      // move focus to the first problem so nothing fails silently
      const first = (['name', 'portion', 'kcal', 'proteinG', 'carbsG', 'fatG', 'nameTh'] as const).find((k) => r.errors[k]);
      if (first) window.setTimeout(() => document.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus(), 0);
      return;
    }
    onSave(r.values);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? t(lang, 'Edit food', 'แก้ไขอาหาร') : t(lang, 'Add a food', 'เพิ่มอาหาร')}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t(lang, 'Cancel', 'ยกเลิก')}</button>
          <button type="button" className="btn btn-primary" onClick={submit}>{initial ? t(lang, 'Done', 'เสร็จ') : t(lang, 'Add to meal', 'เพิ่มในมื้อนี้')}</button>
        </>
      }
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        {approximate && (
          <div className="banner banner-info"><Icon name="info" size={20} /><div>{t(lang, 'These numbers are a rough estimate. Change anything that looks off.', 'ตัวเลขเหล่านี้เป็นเพียงการประมาณ แก้ตรงที่ดูไม่ถูกได้เลย')}</div></div>
        )}
        <Field label={t(lang, 'Food name', 'ชื่ออาหาร')} error={err('name', LIMITS.nameMax)}>
          <input data-field="name" type="text" value={f.name} onChange={set('name')} maxLength={120} autoComplete="off" required />
        </Field>
        <Field label={t(lang, 'Thai name (optional)', 'ชื่อภาษาไทย (ไม่บังคับ)')} error={err('nameTh', LIMITS.nameMax)}>
          <input data-field="nameTh" type="text" value={f.nameTh} onChange={set('nameTh')} maxLength={120} autoComplete="off" lang="th" />
        </Field>
        <Field label={t(lang, 'Portion', 'ปริมาณ')} hint={t(lang, 'e.g. 1 plate, 2 pieces, 1 bowl (~300 g)', 'เช่น 1 จาน, 2 ชิ้น, 1 ชาม (~300 ก.)')} error={err('portion', LIMITS.portionMax)}>
          <input data-field="portion" type="text" value={f.portion} onChange={set('portion')} maxLength={120} autoComplete="off" />
        </Field>
        <Field label={t(lang, 'Calories', 'แคลอรี่')} suffix="kcal" error={err('kcal', LIMITS.kcalMax)} hint={t(lang, 'Numbers are for one portion. Use the servings buttons in the list to scale.', 'ตัวเลขต่อ 1 ปริมาณ ใช้ปุ่มจำนวนเสิร์ฟในรายการเพื่อปรับ')}>
          <input data-field="kcal" type="text" inputMode="decimal" value={f.kcal} onChange={set('kcal')} autoComplete="off" />
        </Field>
        <div className="grid-3 macro-fields">
          <Field label={t(lang, 'Protein', 'โปรตีน')} suffix="g" error={err('proteinG', LIMITS.macroMax)}>
            <input data-field="proteinG" type="text" inputMode="decimal" value={f.proteinG} onChange={set('proteinG')} autoComplete="off" />
          </Field>
          <Field label={t(lang, 'Carbs', 'คาร์บ')} suffix="g" error={err('carbsG', LIMITS.macroMax)}>
            <input data-field="carbsG" type="text" inputMode="decimal" value={f.carbsG} onChange={set('carbsG')} autoComplete="off" />
          </Field>
          <Field label={t(lang, 'Fat', 'ไขมัน')} suffix="g" error={err('fatG', LIMITS.macroMax)}>
            <input data-field="fatG" type="text" inputMode="decimal" value={f.fatG} onChange={set('fatG')} autoComplete="off" />
          </Field>
        </div>
        {off && (
          <div className="banner banner-info" role="status">
            <Icon name="info" size={20} />
            <div>{t(lang, "Heads up: these macros don't quite add up to the calories. That's fine if you know your numbers, just double-check.", 'หมายเหตุ: แมโครรวมกันไม่ตรงกับแคลอรี่ ไม่เป็นไรถ้าคุณมั่นใจ แต่ลองเช็กอีกครั้ง')}</div>
          </div>
        )}
        <button type="submit" className="sr-only" tabIndex={-1}>{t(lang, 'Save', 'บันทึก')}</button>
      </form>
    </Sheet>
  );
}
