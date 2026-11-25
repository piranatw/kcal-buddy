import { useMemo } from 'react';
import type { MealEntry } from '../../../shared/types';
import { fromDateKey } from '../../lib/dates';
import { lastDaysLogged } from '../../lib/todayStats';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';

/** Gentle consistency line: "Logged on N of the last 7 days". Only celebrates; never counts misses. */
export default function WeekCard({ meals, today }: { meals: MealEntry[]; today: string }) {
  const lang = useLang();
  const days = useMemo(() => lastDaysLogged(meals, today, 7), [meals, today]);
  const n = days.filter((d) => d.logged).length;
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const line = n === 0
    ? t(lang, 'A fresh page this week. One meal logged and you are on the board.', 'สัปดาห์นี้เป็นหน้าใหม่ จดมื้อเดียวก็เริ่มได้แล้ว')
    : n >= 5
      ? t(lang, 'What a lovely rhythm. Thanks for showing up.', 'จังหวะดีมากเลย ขอบคุณที่มาจดเสมอนะ')
      : t(lang, 'Every logged day helps you see the bigger picture.', 'ทุกวันที่จดช่วยให้เห็นภาพรวมนะ');
  return (
    <section className="card stack-sm" aria-labelledby="week-title">
      <h2 id="week-title" className="card-title" style={{ marginBottom: 0 }}>
        {t(lang, `Logged on ${n} of the last 7 days`, `จดแล้ว ${n} จาก 7 วันที่ผ่านมา`)}
      </h2>
      <div className="week-dots" aria-hidden="true">
        {days.map((d) => (
          <div key={d.date} className={`week-dot${d.logged ? ' is-logged' : ''}`}>
            <span className="week-dot-mark"><Icon name="check" size={14} strokeWidth={3.5} /></span>
            <span>{fromDateKey(d.date).toLocaleDateString(locale, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
      <p className="muted text-sm">{line}</p>
    </section>
  );
}
