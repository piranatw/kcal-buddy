import { useId, useState } from 'react';
import type { MealAnalysis } from '../../../shared/api';
import type { AiMeta } from '../../../shared/types';
import { Icon, t, useLang } from '../ui';

type Level = 'low' | 'medium' | 'high';

const LEVEL_TEXT: Record<Level, { en: string; th: string }> = {
  low: { en: 'Low uncertainty', th: 'ความไม่แน่นอนต่ำ' },
  medium: { en: 'Medium uncertainty', th: 'ความไม่แน่นอนปานกลาง' },
  high: { en: 'High uncertainty', th: 'ความไม่แน่นอนสูง' },
};
const LEVEL_FILLED: Record<Level, number> = { low: 1, medium: 2, high: 3 };

/** Uncertainty indicator that never relies on colour alone: icon + words + a 1/2/3-segment meter. */
export function UncertaintyBadge({ level }: { level: Level }) {
  const lang = useLang();
  const text = LEVEL_TEXT[level][lang];
  const cls = level === 'low' ? 'badge-success' : level === 'medium' ? 'badge-warn' : 'badge-over';
  const icon = level === 'low' ? 'check' : level === 'medium' ? 'info' : 'warning';
  return (
    <span className={`badge ${cls} uncertainty-badge`} data-level={level}>
      <Icon name={icon} size={14} />
      <span>{text}</span>
      <span className="uncertainty-meter" aria-hidden="true">
        {[1, 2, 3].map((n) => <i key={n} className={n <= LEVEL_FILLED[level] ? 'is-on' : ''} />)}
      </span>
    </span>
  );
}

/** Always-visible "this is a guess" label. */
export function EstimateNotice() {
  const lang = useLang();
  return (
    <span className="badge badge-estimate">
      <Icon name="sparkles" size={14} />
      {t(lang, 'Rough estimate — please check it', 'ประมาณการคร่าว ๆ — โปรดตรวจสอบ')}
    </span>
  );
}

export interface AnalysisPanelProps {
  reply: string;
  assumptions: string[];
  uncertaintyLevel: Level;
  uncertaintyNotes: string[];
  /** open the assumptions list by default */
  assumptionsOpen?: boolean;
}

/** The "how this was estimated" block: reply, uncertainty, assumptions. Read-only. */
export function AnalysisSummary({ reply, assumptions, uncertaintyLevel, uncertaintyNotes, assumptionsOpen = true }: AnalysisPanelProps) {
  const lang = useLang();
  return (
    <div className="stack">
      {reply && <p className="analysis-reply">{reply}</p>}
      <div className="stack-sm">
        <div className="row row-wrap gap-2">
          <UncertaintyBadge level={uncertaintyLevel} />
        </div>
        {uncertaintyNotes.length > 0 && (
          <ul className="bullet-list text-sm muted" aria-label={t(lang, 'Why it is uncertain', 'เหตุผลที่ไม่แน่ใจ')}>
            {uncertaintyNotes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        )}
        {uncertaintyLevel === 'high' && (
          <div className="banner banner-warn">
            <Icon name="warning" size={20} />
            <div>{t(lang, "I'm not sure about the portion. Does this look right? Adjust anything below.", 'ฉันไม่แน่ใจเรื่องปริมาณ ลองดูว่าถูกไหม แล้วแก้ด้านล่างได้เลย')}</div>
          </div>
        )}
      </div>
      {assumptions.length > 0 && (
        <details className="disclosure" open={assumptionsOpen}>
          <summary>{t(lang, 'What I assumed', 'สิ่งที่ฉันสมมติไว้')}</summary>
          <ul className="bullet-list text-sm">
            {assumptions.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Disclosure for the food log: "How was this estimated?" from the saved AiMeta. */
export function EstimateDisclosure({ ai }: { ai: AiMeta }) {
  const lang = useLang();
  return (
    <details className="disclosure">
      <summary>{t(lang, 'How was this estimated?', 'ประเมินมาอย่างไร?')}</summary>
      <div className="stack mt-2">
        <p className="text-sm muted">
          {t(lang, `Estimated from a photo by ${ai.provider} (${ai.model}). It is a rough guess, so edit anything that looks off.`, `ประเมินจากรูปโดย ${ai.provider} (${ai.model}) เป็นเพียงการคาดเดา แก้ตรงที่ดูไม่ถูกได้เลย`)}
        </p>
        <AnalysisSummary reply={ai.reply ?? ''} assumptions={ai.assumptions} uncertaintyLevel={ai.uncertaintyLevel} uncertaintyNotes={ai.uncertaintyNotes} assumptionsOpen />
      </div>
    </details>
  );
}

const QUICK_ANSWERS: { en: string; th: string }[] = [
  { en: 'Yes', th: 'ใช่' },
  { en: 'No', th: 'ไม่ใช่' },
  { en: 'Half portion', th: 'ครึ่งส่วน' },
  { en: 'Large portion', th: 'ส่วนใหญ่' },
  { en: 'Not sure', th: 'ไม่แน่ใจ' },
];

export interface ClarifyCardProps {
  question: string;
  busy: boolean;
  onSubmit: (answer: string) => void;
}

/** The AI asked something. Answer (typed or via chips) and re-estimate, or just ignore it and edit below. */
export function ClarifyCard({ question, busy, onSubmit }: ClarifyCardProps) {
  const lang = useLang();
  const id = useId();
  const [answer, setAnswer] = useState('');
  return (
    <section className="card card-tint clarify-card" aria-labelledby={`${id}-q`}>
      <div className="row gap-2">
        <Icon name="info" size={22} />
        <h3 id={`${id}-q`}>{t(lang, 'One quick question', 'ขอถามนิดนึง')}</h3>
      </div>
      <p className="clarify-question">{question}</p>
      <div className="chip-row" role="group" aria-label={t(lang, 'Quick answers', 'คำตอบด่วน')}>
        {QUICK_ANSWERS.map((q) => {
          const label = t(lang, q.en, q.th);
          return <button key={q.en} type="button" className="chip" aria-pressed={answer === label} onClick={() => setAnswer(label)}>{label}</button>;
        })}
      </div>
      <div className="field">
        <label htmlFor={`${id}-a`}>{t(lang, 'Your answer', 'คำตอบของคุณ')}</label>
        <input id={`${id}-a`} type="text" maxLength={300} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={t(lang, 'e.g. with rice, small bowl', 'เช่น กินกับข้าว ชามเล็ก')} enterKeyHint="send"
          onKeyDown={(e) => { if (e.key === 'Enter' && answer.trim() && !busy) { e.preventDefault(); onSubmit(answer.trim()); } }} />
      </div>
      <button type="button" className="btn btn-primary btn-block" disabled={busy || !answer.trim()} onClick={() => onSubmit(answer.trim())}>
        <Icon name="refresh" size={20} />{t(lang, 'Re-estimate with my answer', 'ประเมินใหม่ตามคำตอบ')}
      </button>
      <p className="text-sm muted">{t(lang, 'You can also skip this and just edit the numbers below.', 'ข้ามได้เลย แล้วแก้ตัวเลขด้านล่างเองก็ได้')}</p>
    </section>
  );
}

export type { MealAnalysis };
