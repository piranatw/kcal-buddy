import { useId, useState } from 'react';
import type { WeightEntry } from '../../../shared/types';
import { Field, Icon, t, useLang } from '../ui';
import { MAX_KG, MIN_KG, parseWeight } from '../../lib/weightStats';
import { isValidDateKey } from '../../lib/foodLog';

export interface WeightFormValue { id?: string; weightKg: number; date: string; note?: string }

export interface WeightFormProps {
  /** starting values (weight as a number, e.g. last weigh-in) */
  initial: { weightKg?: number; date: string; note?: string; id?: string };
  today: string;
  /** existing entries, only to warn that saving replaces the same-day weigh-in */
  entries: WeightEntry[];
  submitLabel: string;
  onSubmit: (v: WeightFormValue) => void;
  onCancel?: () => void;
}

const fmt = (n?: number) => (n === undefined ? '' : n.toFixed(1));

/** Weight (decimal input + -/+ 0.1 buttons), date and optional note. Used for the quick-entry card and the edit sheet. */
export function WeightForm({ initial, today, entries, submitLabel, onSubmit, onCancel }: WeightFormProps) {
  const lang = useLang();
  const uid = useId();
  const [text, setText] = useState(fmt(initial.weightKg));
  const [date, setDate] = useState(initial.date);
  const [note, setNote] = useState(initial.note ?? '');
  const [wErr, setWErr] = useState<string | null>(null);
  const [dErr, setDErr] = useState<string | null>(null);

  const replaces = isValidDateKey(date) ? entries.find((e) => e.date === date && e.id !== initial.id) : undefined;

  function nudge(delta: number) {
    const p = parseWeight(text);
    const base = p.ok ? p.value : initial.weightKg ?? 60;
    const next = Math.min(MAX_KG, Math.max(MIN_KG, Math.round((base + delta) * 10) / 10));
    setText(next.toFixed(1));
    setWErr(null);
  }

  function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    const p = parseWeight(text);
    let ok = true;
    if (!p.ok) {
      ok = false;
      setWErr(p.error === 'range'
        ? t(lang, `Please enter a weight between ${MIN_KG} and ${MAX_KG} kg.`, `กรอกน้ำหนักระหว่าง ${MIN_KG} ถึง ${MAX_KG} กก.`)
        : t(lang, 'Enter your weight as a number, like 68.4.', 'กรอกน้ำหนักเป็นตัวเลข เช่น 68.4'));
    } else setWErr(null);
    if (!isValidDateKey(date)) { ok = false; setDErr(t(lang, 'Pick a valid date.', 'เลือกวันที่ให้ถูกต้อง')); }
    else if (date > today) { ok = false; setDErr(t(lang, "The date can't be in the future.", 'วันที่ต้องไม่เป็นอนาคต')); }
    else setDErr(null);
    if (!ok || !p.ok) return;
    onSubmit({ ...(initial.id ? { id: initial.id } : {}), weightKg: p.value, date, ...(note.trim() ? { note: note.trim().slice(0, 200) } : {}) });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="weight-input-row">
        <button type="button" className="stepper-btn" onClick={() => nudge(-0.1)} aria-label={t(lang, 'Decrease weight by 0.1 kg', 'ลดน้ำหนัก 0.1 กก.')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <div className="grow">
          <Field label={t(lang, 'Weight', 'น้ำหนัก')} suffix="kg" error={wErr}>
            <input type="text" inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); setWErr(null); }} autoComplete="off" placeholder="68.4" />
          </Field>
        </div>
        <button type="button" className="stepper-btn" onClick={() => nudge(0.1)} aria-label={t(lang, 'Increase weight by 0.1 kg', 'เพิ่มน้ำหนัก 0.1 กก.')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
      <Field label={t(lang, 'Date', 'วันที่')} error={dErr}>
        <input type="date" value={date} max={today} onChange={(e) => { setDate(e.target.value); setDErr(null); }} />
      </Field>
      {replaces && (
        <div className="banner banner-info" role="status" id={`${uid}-replace`}>
          <Icon name="info" size={20} />
          <div>{t(lang, `You already have a weigh-in for this day (${replaces.weightKg.toFixed(1)} kg). Saving will replace it.`, `คุณมีบันทึกน้ำหนักของวันนี้แล้ว (${replaces.weightKg.toFixed(1)} กก.) การบันทึกจะแทนที่ค่าเดิม`)}</div>
        </div>
      )}
      <Field label={t(lang, 'Note (optional)', 'โน้ต (ไม่บังคับ)')}>
        <input type="text" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t(lang, 'e.g. after a long walk', 'เช่น หลังเดินไกล')} />
      </Field>
      <div className="row gap-3">
        {onCancel && <button type="button" className="btn btn-secondary grow" onClick={onCancel}>{t(lang, 'Cancel', 'ยกเลิก')}</button>}
        <button type="submit" className="btn btn-primary grow">{submitLabel}</button>
      </div>
    </form>
  );
}
