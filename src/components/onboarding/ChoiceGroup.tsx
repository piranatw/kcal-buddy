import { useId } from 'react';
import { Icon } from '../ui/Icon';

export interface Choice<V extends string> { value: V; title: string; description?: string }

export interface ChoiceGroupProps<V extends string> {
  /** accessible name of the group (rendered as a visually hidden legend) */
  legend: string;
  choices: Choice<V>[];
  value: V | null;
  onChange: (v: V) => void;
  name?: string;
  error?: string;
}

/**
 * Big radio cards (native radios inside a fieldset: arrow keys, VoiceOver "n of m").
 * The selected card shows a check mark, so selection never relies on colour alone.
 */
export function ChoiceGroup<V extends string>({ legend, choices, value, onChange, name, error }: ChoiceGroupProps<V>) {
  const auto = useId();
  const group = name ?? auto;
  const errId = `${auto}-err`;
  return (
    <fieldset className="choice-list" aria-describedby={error ? errId : undefined}>
      <legend className="sr-only">{legend}</legend>
      {choices.map((c) => (
        <label key={c.value} className="choice">
          <input type="radio" className="sr-only" name={group} value={c.value} checked={c.value === value} onChange={() => onChange(c.value)} />
          <span className="choice-body">
            <span className="choice-text">
              <span className="choice-title">{c.title}</span>
              {c.description && <span className="choice-desc">{c.description}</span>}
            </span>
            <span className="choice-check" aria-hidden="true"><Icon name="check" size={18} strokeWidth={3} /></span>
          </span>
        </label>
      ))}
      {error && <div id={errId} className="field-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    </fieldset>
  );
}
