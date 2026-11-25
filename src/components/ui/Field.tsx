import { Children, cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { Icon } from './Icon';
import { t, useLang } from './useLang';

export interface FieldProps {
  label: ReactNode;
  /** exactly one <input>, <select> or <textarea> element; id / aria-describedby / aria-invalid are injected */
  children: ReactElement<any>;
  hint?: ReactNode;
  error?: ReactNode;
  /** trailing unit shown attached to the input, e.g. "kg" */
  suffix?: ReactNode;
  className?: string;
}

/** Label + control + hint + error wiring: `<Field label="Weight" suffix="kg" error={err}><input type="number" inputMode="decimal" .../></Field>` */
export function Field({ label, children, hint, error, suffix, className }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const child = Children.only(children);
  const describedBy = [hint ? hintId : null, error ? errId : null, (child.props as any)['aria-describedby']].filter(Boolean).join(' ') || undefined;
  const control = isValidElement(child)
    ? cloneElement(child as ReactElement<any>, {
        id: (child.props as any).id ?? id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })
    : child;
  const controlId = (child.props as any).id ?? id;
  return (
    <div className={`field${error ? ' has-error' : ''}${className ? ` ${className}` : ''}`}>
      <label htmlFor={controlId}>{label}</label>
      {suffix ? <div className="input-group">{control}<span className="input-suffix">{suffix}</span></div> : control}
      {hint && <div id={hintId} className="field-hint">{hint}</div>}
      {error && <div id={errId} className="field-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    </div>
  );
}

export interface SegmentedOption<V extends string> { value: V; label: ReactNode }
export interface SegmentedProps<V extends string> {
  options: SegmentedOption<V>[];
  value: V;
  onChange: (v: V) => void;
  /** accessible name of the group */
  label: string;
  name?: string;
  className?: string;
}

/** Radio-style segmented control (native radios, keyboard + VoiceOver friendly). */
export function Segmented<V extends string>({ options, value, onChange, label, name, className }: SegmentedProps<V>) {
  const auto = useId();
  const group = name ?? auto;
  return (
    <div className={`segmented${className ? ` ${className}` : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className="segmented-option">
          <input type="radio" className="sr-only" name={group} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export interface StepperProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** what is being counted, used in button labels ("servings") */
  label: string;
  /** how to display the value (default: up to 2 decimals) */
  format?: (v: number) => string;
  className?: string;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Quantity -/+ control (e.g. servings: step 0.5, min 0.5). */
export function Stepper({ value, onChange, min = 0, max = Infinity, step = 1, label, format, className }: StepperProps) {
  const lang = useLang();
  const dec = () => onChange(Math.max(min, round(value - step)));
  const inc = () => onChange(Math.min(max, round(value + step)));
  return (
    <div className={`stepper${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      <button type="button" className="stepper-btn" onClick={dec} disabled={value <= min} aria-label={t(lang, `Decrease ${label}`, `ลด ${label}`)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
      </button>
      <output className="stepper-value" aria-live="polite">{format ? format(value) : String(round(value))}</output>
      <button type="button" className="stepper-btn" onClick={inc} disabled={value >= max} aria-label={t(lang, `Increase ${label}`, `เพิ่ม ${label}`)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  );
}

/** Vertical stack of Fields (same as className="stack"). */
export function FieldGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`stack${className ? ` ${className}` : ''}`}>{children}</div>;
}
