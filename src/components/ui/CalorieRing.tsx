import type { CSSProperties } from 'react';
import { type Lang, t, useLang } from './useLang';

export interface CalorieRingProps {
  /** kcal eaten so far today */
  eaten: number;
  /** daily target kcal */
  target: number;
  /** diameter in px (default: responsive 192px max via CSS) */
  size?: number;
  /** override language (defaults to settings.language) */
  lang?: Lang;
  className?: string;
}

const R = 52;
const C = 2 * Math.PI * R;
const fmt = (n: number, lang: Lang) => Math.round(n).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US');

/**
 * Calorie ring. Under target: shows kcal remaining. Over target: the ring turns calm purple and shows
 * how far above target, with gentle wording. Going over is information, never an error.
 */
export function CalorieRing({ eaten, target, size, lang: langProp, className }: CalorieRingProps) {
  const ctxLang = useLang();
  const lang = langProp ?? ctxLang;
  const safeTarget = target > 0 ? target : 0;
  const diff = safeTarget - eaten;
  const over = safeTarget > 0 && diff < 0;
  const pct = safeTarget > 0 ? Math.min(Math.max(eaten / safeTarget, 0), 1) : 0;

  const big = safeTarget === 0 ? fmt(eaten, lang) : fmt(Math.abs(diff), lang);
  const label = safeTarget === 0
    ? t(lang, 'kcal eaten', 'kcal ที่กินแล้ว')
    : over
      ? t(lang, 'kcal above target', 'kcal เกินเป้า')
      : t(lang, 'kcal left', 'kcal ที่เหลือ');
  const sub = safeTarget > 0
    ? over
      ? t(lang, "That's okay, it's just a number", 'ไม่เป็นไร แค่ตัวเลขเท่านั้น')
      : t(lang, `of ${fmt(safeTarget, lang)} target`, `จากเป้า ${fmt(safeTarget, lang)}`)
    : '';
  const aria = safeTarget === 0
    ? t(lang, `${fmt(eaten, lang)} kilocalories eaten today`, `วันนี้กินไป ${fmt(eaten, lang)} กิโลแคลอรี`)
    : over
      ? t(lang, `${fmt(eaten, lang)} of ${fmt(safeTarget, lang)} kilocalories eaten, ${fmt(-diff, lang)} above target`, `กินไป ${fmt(eaten, lang)} จากเป้า ${fmt(safeTarget, lang)} กิโลแคลอรี เกินเป้า ${fmt(-diff, lang)}`)
      : t(lang, `${fmt(eaten, lang)} of ${fmt(safeTarget, lang)} kilocalories eaten, ${fmt(diff, lang)} left`, `กินไป ${fmt(eaten, lang)} จากเป้า ${fmt(safeTarget, lang)} กิโลแคลอรี เหลืออีก ${fmt(diff, lang)}`);

  return (
    <div
      className={`ring${over ? ' is-over' : ''}${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={aria}
      style={size ? ({ ['--ring-size' as string]: `${size}px` } as CSSProperties) : undefined}
    >
      <svg className="ring-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
        <circle className="ring-track" cx="60" cy="60" r={R} strokeWidth="11" />
        <circle
          className="ring-progress"
          cx="60" cy="60" r={R} strokeWidth="11"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          style={pct === 0 ? { opacity: 0 } : undefined}
        />
      </svg>
      <div className="ring-center" aria-hidden="true">
        <span className="ring-value">{big}</span>
        <span className="ring-label">{label}</span>
        {sub && <span className="ring-sub">{sub}</span>}
      </div>
    </div>
  );
}
