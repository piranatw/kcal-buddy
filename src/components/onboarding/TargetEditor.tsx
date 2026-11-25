import { useEffect, useId, useState } from 'react';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';
import { LIMITS, clampTarget, parseTarget } from './validation';

export interface TargetEditorProps {
  /** Input id (so a parent can focus it). */
  id: string;
  /** Current valid target, or null while the typed text is invalid. */
  value: number | null;
  suggested: number;
  /** Called with a valid kcal number, or null when the typed text is not valid. */
  onChange: (n: number | null) => void;
  /** Minimum commonly recommended intake; below it a gentle (non-blocking) note shows. */
  floor?: number;
  label?: string;
}

const STEP = 50;
const fmt = (n: number, lang: 'en' | 'th') => n.toLocaleString(lang === 'th' ? 'th-TH' : 'en-US');

/** Number input with -50 / +50 buttons and a "Use suggested" reset. Never blocks a custom target; only warns. */
export function TargetEditor({ id, value, suggested, onChange, floor, label }: TargetEditorProps) {
  const lang = useLang();
  const hintId = useId();
  const errId = useId();
  const [draft, setDraft] = useState(value === null ? '' : String(value));

  // Keep the text in sync when the parent changes the value (stepper, "use suggested", radio).
  useEffect(() => {
    if (value !== null && value !== parseTarget(draft)) setDraft(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const invalid = value === null;
  const set = (n: number) => { setDraft(String(n)); onChange(n); };
  const base = value ?? parseTarget(draft) ?? suggested;
  const dec = () => set(clampTarget(base - STEP));
  const inc = () => set(clampTarget(base + STEP));

  return (
    <div className={`field${invalid ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label ?? t(lang, 'Daily calorie target', 'เป้าหมายแคลอรีต่อวัน')}</label>
      <div className="target-editor">
        <button type="button" className="stepper-btn" onClick={dec} disabled={value !== null && value <= LIMITS.targetKcal.min}
          aria-label={t(lang, `Decrease target by ${STEP} kcal`, `ลดเป้าหมาย ${STEP} kcal`)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <div className="input-group">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            aria-invalid={invalid || undefined}
            aria-describedby={[hintId, invalid ? errId : null].filter(Boolean).join(' ')}
            onChange={(e) => { setDraft(e.target.value); onChange(parseTarget(e.target.value)); }}
            onBlur={() => { if (value !== null) setDraft(String(value)); }}
          />
          <span className="input-suffix">kcal</span>
        </div>
        <button type="button" className="stepper-btn" onClick={inc} disabled={value !== null && value >= LIMITS.targetKcal.max}
          aria-label={t(lang, `Increase target by ${STEP} kcal`, `เพิ่มเป้าหมาย ${STEP} kcal`)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
      <div id={hintId} className="field-hint">
        {value !== null && value === suggested
          ? t(lang, 'This is the suggested target. You can change it any time.', 'นี่คือเป้าหมายที่แนะนำ ปรับได้ทุกเมื่อ')
          : t(lang, `Type your own or use the +/- buttons (steps of ${STEP}).`, `พิมพ์เองหรือกดปุ่ม +/- (ครั้งละ ${STEP})`)}
      </div>
      {invalid && (
        <div id={errId} className="field-error" role="alert">
          <Icon name="warning" size={16} />
          {t(lang, `Enter a number between ${fmt(LIMITS.targetKcal.min, lang)} and ${fmt(LIMITS.targetKcal.max, lang)}.`, `ใส่ตัวเลขระหว่าง ${fmt(LIMITS.targetKcal.min, lang)} ถึง ${fmt(LIMITS.targetKcal.max, lang)}`)}
        </div>
      )}
      {value !== suggested && (
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => set(suggested)}>
            <Icon name="refresh" size={16} />
            {t(lang, `Use suggested (${fmt(suggested, lang)})`, `ใช้ค่าที่แนะนำ (${fmt(suggested, lang)})`)}
          </button>
        </div>
      )}
      {floor !== undefined && value !== null && value < floor && (
        <div className="banner banner-warn" role="status">
          <Icon name="info" size={18} />
          <span>
            {t(lang,
              `That's below the ${fmt(floor, lang)} kcal many guidelines use as a minimum. It's your call, but if you plan to eat this little for a while, it's worth checking in with a doctor or dietitian.`,
              `ต่ำกว่า ${fmt(floor, lang)} kcal ซึ่งแนวทางส่วนใหญ่ใช้เป็นขั้นต่ำ ตัดสินใจได้เอง แต่ถ้าจะกินน้อยขนาดนี้ต่อเนื่อง ควรปรึกษาแพทย์หรือนักกำหนดอาหาร`)}
          </span>
        </div>
      )}
    </div>
  );
}
