import type { CSSProperties } from 'react';

export interface MacroBarProps {
  label: string;
  value: number;
  /** goal for the day; if omitted/0 the bar is hidden and only the value shows */
  target?: number;
  unit?: string;
  /** CSS custom property name for the fill colour, e.g. "--macro-protein" (default) */
  colorVar?: string;
  className?: string;
}

/** Horizontal macro progress bar. Past the target the bar stays full and gets a subtle stripe, never a warning colour. */
export function MacroBar({ label, value, target, unit = 'g', colorVar = '--macro-protein', className }: MacroBarProps) {
  const hasTarget = !!target && target > 0;
  const pct = hasTarget ? Math.min(Math.max(value / target!, 0), 1) * 100 : 0;
  const over = hasTarget && value > target!;
  const v = Math.round(value);
  return (
    <div
      className={`macro-bar${over ? ' is-over' : ''}${className ? ` ${className}` : ''}`}
      style={{ ['--bar-color' as string]: `var(${colorVar})` } as CSSProperties}
    >
      <div className="macro-bar-head">
        <span className="macro-bar-label">{label}</span>
        <span className="macro-bar-value">
          <strong>{v}</strong>
          {hasTarget ? ` / ${Math.round(target!)}` : ''} {unit}
        </span>
      </div>
      {hasTarget && (
        <div
          className="macro-bar-track"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={Math.round(target!)}
          aria-valuenow={Math.min(v, Math.round(target!))}
          aria-valuetext={`${v} of ${Math.round(target!)} ${unit}`}
        >
          <div className="macro-bar-fill" style={{ ['--pct' as string]: `${pct}%` } as CSSProperties} />
        </div>
      )}
    </div>
  );
}
