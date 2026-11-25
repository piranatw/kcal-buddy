import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ActivityLevel, Goal, Sex } from '../../shared/types';
import { Field, Icon, Segmented, t, useLang, useToast, type Lang } from '../components/ui';
import { Mascot, useMascot, type MascotExpression } from '../mascot';
import { ChoiceGroup } from '../components/onboarding/ChoiceGroup';
import { activityChoices, goalChoices } from '../components/onboarding/labels';
import { TargetEditor } from '../components/onboarding/TargetEditor';
import { LIMITS, firstInvalid, validateBody, type FieldError, type FieldKey } from '../components/onboarding/validation';
import { todayKey } from '../lib/dates';
import { ACTIVITY_FACTORS, GOAL_DELTA, KCAL_FLOOR, estimate, macroTargets } from '../lib/tdee';
import { useApp } from '../store/store';
import '../styles/screens-a.css';

type StepId = 'welcome' | 'body' | 'activity' | 'goal' | 'estimate';
type ErrKey = FieldKey | 'sex' | 'activity' | 'goal';

const fmt = (n: number, lang: Lang) => Math.round(n).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US');

const STEP_EXPRESSION: Record<StepId, MascotExpression> = { welcome: 'wave', body: 'happy', activity: 'thinking', goal: 'cheer', estimate: 'proud' };

/** Setup wizard. Also used (pre-filled) to update details later: Settings -> Update my details. */
export default function Onboarding() {
  const { data, actions } = useApp();
  const lang = useLang();
  const navigate = useNavigate();
  const toast = useToast();
  const mascot = useMascot();
  const existing = data.profile;
  const isUpdate = !!existing;

  const latestWeight = useMemo(
    () => (data.weights.length ? data.weights.reduce((a, w) => (w.date > a.date ? w : a)) : null),
    [data.weights],
  );
  const prevWeight = latestWeight?.weightKg ?? existing?.weightKg ?? null;

  const steps: StepId[] = isUpdate ? ['body', 'activity', 'goal', 'estimate'] : ['welcome', 'body', 'activity', 'goal', 'estimate'];
  const [idx, setIdx] = useState(0);
  const step = steps[idx];

  const [name, setName] = useState(existing?.name ?? '');
  const [raw, setRaw] = useState({
    age: existing ? String(existing.age) : '',
    heightCm: existing ? String(existing.heightCm) : '',
    weightKg: prevWeight !== null ? String(prevWeight) : '',
  });
  const [sex, setSex] = useState<Sex | ''>(existing?.sex ?? '');
  const [activity, setActivity] = useState<ActivityLevel | null>(existing?.activity ?? null);
  const [goal, setGoal] = useState<Goal | null>(existing?.goal ?? null);
  const [errors, setErrors] = useState<Partial<Record<ErrKey, FieldError | 'pick'>>>({});

  // null = follow the suggestion
  const [customTarget, setCustomTarget] = useState<number | null>(existing?.targetIsCustom ? existing.targetKcal : null);
  const [targetInvalid, setTargetInvalid] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    window.scrollTo?.(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [idx]);

  const body = useMemo(() => validateBody(raw), [raw]);
  const est = useMemo(
    () => (body.values && sex && activity && goal ? estimate({ ...body.values, sex, activity, goal }) : null),
    [body.values, sex, activity, goal],
  );

  const setRawField = (k: FieldKey, v: string) => {
    setRaw((r) => ({ ...r, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };

  const focusId = (id: string) => window.setTimeout(() => document.getElementById(id)?.focus(), 0);
  const focusRadio = (n: string) => window.setTimeout(() => document.querySelector<HTMLInputElement>(`input[name="${n}"]`)?.focus(), 0);

  function validateStep(): boolean {
    if (step === 'body') {
      const errs: Partial<Record<ErrKey, FieldError | 'pick'>> = { ...body.errors };
      if (!sex) errs.sex = 'pick';
      setErrors(errs);
      const bad = firstInvalid(body.errors);
      // on-screen order: age, sex, height, weight
      if (bad === 'age') focusId('ob-age');
      else if (!sex) focusRadio('ob-sex');
      else if (bad) focusId(bad === 'heightCm' ? 'ob-height' : 'ob-weight');
      return !bad && !!sex;
    }
    if (step === 'activity') {
      if (!activity) { setErrors({ activity: 'pick' }); focusRadio('ob-activity'); return false; }
    }
    if (step === 'goal') {
      if (!goal) { setErrors({ goal: 'pick' }); focusRadio('ob-goal'); return false; }
    }
    return true;
  }

  const next = () => { if (validateStep()) { setErrors({}); setIdx((i) => Math.min(i + 1, steps.length - 1)); } };
  const back = () => { setErrors({}); setIdx((i) => Math.max(i - 1, 0)); };
  const cancel = () => navigate('/settings');

  const suggested = est?.suggestedTarget ?? 0;
  const effectiveTarget = targetInvalid ? null : (customTarget ?? suggested);
  const previousCustomDiffers = isUpdate && existing!.targetIsCustom && est !== null && existing!.targetKcal !== suggested;

  function onTargetChange(n: number | null) {
    if (n === null) { setTargetInvalid(true); return; }
    setTargetInvalid(false);
    setCustomTarget(n === suggested ? null : n);
  }

  function finish() {
    if (!est || !body.values || !sex || !activity || !goal) return;
    if (effectiveTarget === null) { focusId('ob-target'); return; }
    const { age, heightCm, weightKg } = body.values;
    const target = effectiveTarget;
    const trimmed = name.trim();
    actions.saveProfile({
      ...(trimmed ? { name: trimmed } : {}),
      age, sex, heightCm, weightKg, activity, goal,
      targetKcal: target,
      targetIsCustom: target !== est.suggestedTarget,
      updatedAt: new Date().toISOString(),
    });

    // Starting / updated weight goes into the weigh-in history too.
    const today = todayKey();
    const todayEntry = data.weights.find((w) => w.date === today);
    let weighed = false;
    if (isUpdate) {
      if (prevWeight === null || weightKg !== prevWeight) {
        actions.addWeight({ id: todayEntry?.id, date: today, weightKg, note: todayEntry?.note });
        weighed = true;
      }
    } else if (!todayEntry) {
      actions.addWeight({ date: today, weightKg });
      weighed = true;
    }

    toast.show(isUpdate ? t(lang, 'Details updated. Your estimate is refreshed.', 'อัปเดตข้อมูลแล้ว คำนวณค่าประมาณใหม่ให้แล้ว') : t(lang, "You're all set. Welcome aboard!", 'พร้อมแล้ว! ยินดีต้อนรับนะ'), { kind: 'success' });
    // First run: the mascot provider greets once the profile exists. Later updates: acknowledge a new weigh-in.
    if (isUpdate && weighed) mascot.react('weight_logged');
    navigate('/');
  }

  const errText = (k: ErrKey): string | undefined => {
    const e = errors[k];
    if (!e) return undefined;
    if (e === 'pick') {
      if (k === 'sex') return t(lang, 'Please choose one so the estimate is closer to you.', 'โปรดเลือกหนึ่งข้อ เพื่อให้ค่าประมาณใกล้เคียงกับคุณ');
      return t(lang, 'Please choose one to continue.', 'โปรดเลือกหนึ่งข้อเพื่อไปต่อ');
    }
    if (e === 'required') return t(lang, 'Please enter a number.', 'โปรดใส่ตัวเลข');
    if (e === 'integer') return t(lang, 'Please use a whole number.', 'โปรดใส่จำนวนเต็ม');
    const lim = k === 'age' ? LIMITS.age : k === 'heightCm' ? LIMITS.heightCm : LIMITS.weightKg;
    return t(lang, `Please enter a value between ${lim.min} and ${lim.max}.`, `โปรดใส่ค่าระหว่าง ${lim.min} ถึง ${lim.max}`);
  };

  const heroText: Record<StepId, string> = {
    welcome: t(lang, "Hi! I'm your buddy. Let's work out a daily goal together.", 'สวัสดี! เราจะมาหาเป้าหมายต่อวันด้วยกันนะ'),
    body: t(lang, 'A few numbers about you. They stay on this phone.', 'ขอตัวเลขเกี่ยวกับตัวคุณนิดหน่อย ข้อมูลอยู่ในเครื่องนี้เท่านั้น'),
    activity: t(lang, 'Think of a typical week. There is no wrong answer.', 'นึกถึงสัปดาห์ทั่วไป ไม่มีคำตอบที่ผิดนะ'),
    goal: t(lang, 'What would feel good right now? You can change it any time.', 'ตอนนี้อยากได้แบบไหน? เปลี่ยนได้ทุกเมื่อ'),
    estimate: t(lang, "Here's my best estimate. It's a starting point, and you're in charge.", 'นี่คือค่าประมาณจากเรา เป็นจุดเริ่มต้น และคุณปรับได้เองเลย'),
  };

  const isLast = idx === steps.length - 1;
  const total = steps.length;
  const progressText = t(lang, `Step ${idx + 1} of ${total}`, `ขั้นที่ ${idx + 1} จาก ${total}`);

  return (
    <div className={`onboard${isUpdate ? '' : ' onboard-standalone'}`}>
      <form
        className="page page-full"
        noValidate
        onSubmit={(e) => { e.preventDefault(); if (isLast) finish(); else next(); }}
      >
        {isUpdate && (
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>
              <Icon name="chevron-left" size={18} />
              {t(lang, 'Cancel', 'ยกเลิก')}
            </button>
          </div>
        )}

        <div className="stack-sm">
          <div className="progress" role="progressbar" aria-label={t(lang, 'Setup progress', 'ความคืบหน้า')} aria-valuemin={1} aria-valuemax={total} aria-valuenow={idx + 1} aria-valuetext={progressText}>
            <div className="progress-bar" style={{ ['--pct' as string]: `${((idx + 1) / total) * 100}%`, ['--bar-color' as string]: 'var(--primary)' } as CSSProperties} />
          </div>
          <p className="text-sm muted" aria-live="polite">{progressText}</p>
        </div>

        {mascot.enabled && (
          <div className="onboard-hero">
            <Mascot expression={STEP_EXPRESSION[step]} size={88} pulse={idx} />
            <p className="onboard-bubble">{heroText[step]}</p>
          </div>
        )}

        {step === 'welcome' && (
          <section className="stack" aria-labelledby="ob-title">
            <h1 id="ob-title" ref={headingRef} tabIndex={-1}>{t(lang, "Hi! Let's set your daily goal", 'สวัสดี! มาตั้งเป้าหมายต่อวันกัน')}</h1>
            <p>{t(lang, "I'll ask a few quick questions to estimate how many calories your body uses in a day. It takes about a minute.", 'เราจะถามไม่กี่ข้อ เพื่อประมาณว่าร่างกายใช้พลังงานวันละกี่แคลอรี ใช้เวลาประมาณหนึ่งนาที')}</p>
            <div className="banner banner-info">
              <Icon name="info" size={20} />
              <div>
                <div className="banner-title">{t(lang, 'Estimates, not medical advice', 'เป็นค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์')}</div>
                {t(lang, 'Calorie numbers here are rough guides. Bodies differ, so adjust anything that does not feel right. If you have a health condition, check with a doctor or dietitian.', 'ตัวเลขแคลอรีในแอปเป็นแค่แนวทางคร่าวๆ ร่างกายแต่ละคนต่างกัน ปรับได้ตามความเหมาะสม ถ้ามีโรคประจำตัวควรปรึกษาแพทย์หรือนักกำหนดอาหาร')}
              </div>
            </div>
            <div className="field">
              <span className="field-label" id="ob-lang-label">{t(lang, 'Language', 'ภาษา')}</span>
              <Segmented<Lang>
                label={t(lang, 'Language', 'ภาษา')}
                name="ob-lang"
                value={data.settings.language}
                onChange={(v) => actions.updateSettings({ language: v })}
                options={[{ value: 'en', label: 'English' }, { value: 'th', label: 'ไทย' }]}
              />
            </div>
          </section>
        )}

        {step === 'body' && (
          <section className="stack" aria-labelledby="ob-title">
            <h1 id="ob-title" ref={headingRef} tabIndex={-1}>{t(lang, 'About you', 'เกี่ยวกับคุณ')}</h1>
            <Field label={t(lang, 'What should I call you? (optional)', 'ให้เรียกว่าอะไรดี (ไม่ใส่ก็ได้)')}>
              <input id="ob-name" type="text" autoComplete="nickname" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t(lang, 'Age', 'อายุ')} suffix={t(lang, 'years', 'ปี')} error={errText('age')}
              hint={t(lang, `${LIMITS.age.min} to ${LIMITS.age.max}`, `${LIMITS.age.min} ถึง ${LIMITS.age.max}`)}>
              <input id="ob-age" type="text" inputMode="numeric" autoComplete="off" value={raw.age} onChange={(e) => setRawField('age', e.target.value)} />
            </Field>
            <div className={`field${errors.sex ? ' has-error' : ''}`}>
              <span className="field-label" id="ob-sex-label">{t(lang, 'Sex (used in the calorie formula)', 'เพศ (ใช้ในสูตรคำนวณ)')}</span>
              <Segmented<Sex | ''>
                label={t(lang, 'Sex', 'เพศ')}
                name="ob-sex"
                value={sex}
                onChange={(v) => { setSex(v); setErrors((e) => ({ ...e, sex: undefined })); }}
                options={[{ value: 'female', label: t(lang, 'Female', 'หญิง') }, { value: 'male', label: t(lang, 'Male', 'ชาย') }]}
              />
              {errors.sex && <div className="field-error" role="alert"><Icon name="warning" size={16} />{errText('sex')}</div>}
            </div>
            <div className="grid-2">
              <Field label={t(lang, 'Height', 'ส่วนสูง')} suffix="cm" error={errText('heightCm')}>
                <input id="ob-height" type="text" inputMode="decimal" autoComplete="off" value={raw.heightCm} onChange={(e) => setRawField('heightCm', e.target.value)} />
              </Field>
              <Field label={t(lang, 'Weight', 'น้ำหนัก')} suffix="kg" error={errText('weightKg')}>
                <input id="ob-weight" type="text" inputMode="decimal" autoComplete="off" value={raw.weightKg} onChange={(e) => setRawField('weightKg', e.target.value)} />
              </Field>
            </div>
          </section>
        )}

        {step === 'activity' && (
          <section className="stack" aria-labelledby="ob-title">
            <h1 id="ob-title" ref={headingRef} tabIndex={-1}>{t(lang, 'How active are you usually?', 'ปกติคุณขยับตัวแค่ไหน')}</h1>
            <ChoiceGroup<ActivityLevel>
              legend={t(lang, 'Usual activity level', 'ระดับกิจกรรมปกติ')}
              name="ob-activity"
              choices={activityChoices(lang)}
              value={activity}
              onChange={(v) => { setActivity(v); setErrors({}); }}
              error={errText('activity')}
            />
          </section>
        )}

        {step === 'goal' && (
          <section className="stack" aria-labelledby="ob-title">
            <h1 id="ob-title" ref={headingRef} tabIndex={-1}>{t(lang, "What's your goal?", 'เป้าหมายของคุณคืออะไร')}</h1>
            <ChoiceGroup<Goal>
              legend={t(lang, 'Goal', 'เป้าหมาย')}
              name="ob-goal"
              choices={goalChoices(lang)}
              value={goal}
              onChange={(v) => { setGoal(v); setErrors({}); }}
              error={errText('goal')}
            />
          </section>
        )}

        {step === 'estimate' && est && body.values && sex && activity && goal && (
          <section className="stack" aria-labelledby="ob-title">
            <h1 id="ob-title" ref={headingRef} tabIndex={-1}>{t(lang, 'Your estimate', 'ค่าประมาณของคุณ')}</h1>

            <div className="card stack">
              <div className="card-header">
                <h2 className="card-title">{t(lang, 'What your body uses', 'พลังงานที่ร่างกายใช้')}</h2>
                <span className="badge badge-estimate">{t(lang, 'Estimate', 'ค่าประมาณ')}</span>
              </div>
              <div className="grid-2">
                <div className="stat">
                  <span className="stat-value">~{fmt(est.bmr, lang)}<small>kcal</small></span>
                  <span className="stat-label">{t(lang, 'BMR (at rest)', 'BMR (ขณะพัก)')}</span>
                </div>
                <div className="stat">
                  <span className="stat-value">~{fmt(est.tdee, lang)}<small>kcal</small></span>
                  <span className="stat-label">{t(lang, 'TDEE (whole day)', 'TDEE (ทั้งวัน)')}</span>
                </div>
              </div>
              <details className="how">
                <summary>{t(lang, 'How is this worked out?', 'คำนวณอย่างไร')}</summary>
                <div className="stack-sm text-sm">
                  <p>{t(lang,
                    `BMR uses the Mifflin-St Jeor formula: 10 x weight (kg) + 6.25 x height (cm) - 5 x age ${sex === 'male' ? '+ 5' : '- 161'}.`,
                    `BMR ใช้สูตร Mifflin-St Jeor: 10 x น้ำหนัก (กก.) + 6.25 x ส่วนสูง (ซม.) - 5 x อายุ ${sex === 'male' ? '+ 5' : '- 161'}`)}</p>
                  <p>{t(lang,
                    `TDEE is BMR x an activity factor (${ACTIVITY_FACTORS[activity]} for your level).`,
                    `TDEE คือ BMR x ตัวคูณกิจกรรม (${ACTIVITY_FACTORS[activity]} สำหรับระดับของคุณ)`)}</p>
                  <p>{t(lang,
                    `The suggested target is TDEE ${GOAL_DELTA[goal] === 0 ? 'with no change' : `${GOAL_DELTA[goal] > 0 ? '+' : '-'} ${Math.abs(GOAL_DELTA[goal])} kcal`} for your goal, rounded to the nearest 10 and never below ${fmt(KCAL_FLOOR[sex], lang)} kcal.`,
                    `เป้าหมายที่แนะนำคือ TDEE ${GOAL_DELTA[goal] === 0 ? 'โดยไม่ปรับ' : `${GOAL_DELTA[goal] > 0 ? '+' : '-'} ${Math.abs(GOAL_DELTA[goal])} kcal`} ตามเป้าหมายของคุณ ปัดเป็นหลัก 10 และไม่ต่ำกว่า ${fmt(KCAL_FLOOR[sex], lang)} kcal`)}</p>
                  <p className="muted">{t(lang, 'Real needs vary by a few hundred kcal from person to person. Watch your weight trend over a few weeks and adjust.', 'ความต้องการจริงต่างกันได้หลายร้อย kcal ลองดูแนวโน้มน้ำหนักสักสองสามสัปดาห์แล้วปรับตามได้')}</p>
                </div>
              </details>
            </div>

            <div className="card stack">
              <div className="card-header">
                <h2 className="card-title">{t(lang, 'Your daily target', 'เป้าหมายต่อวัน')}</h2>
                <span className="badge badge-estimate">{t(lang, 'Suggested', 'แนะนำ')} {fmt(est.suggestedTarget, lang)}</span>
              </div>
              {est.flooredBySafetyMinimum && (
                <div className="banner banner-warn" role="note">
                  <Icon name="info" size={18} />
                  <span>{t(lang,
                    `Your goal would have gone below ${fmt(KCAL_FLOOR[sex], lang)} kcal, so I raised the suggestion to that safety minimum.`,
                    `เป้าหมายของคุณจะต่ำกว่า ${fmt(KCAL_FLOOR[sex], lang)} kcal จึงปรับค่าที่แนะนำขึ้นมาเป็นขั้นต่ำเพื่อความปลอดภัย`)}</span>
                </div>
              )}
              {previousCustomDiffers && (
                <fieldset className="stack-sm radio-set">
                  <legend className="field-label">{t(lang, 'You set your own target before. Which one should I use now?', 'ก่อนหน้านี้คุณตั้งเป้าหมายเอง ตอนนี้จะใช้อันไหน')}</legend>
                  <label className="checkbox-row">
                    <input type="radio" name="ob-keep" checked={customTarget === existing!.targetKcal} onChange={() => { setTargetInvalid(false); setCustomTarget(existing!.targetKcal); }} />
                    <span>{t(lang, `Keep my target (${fmt(existing!.targetKcal, lang)} kcal)`, `ใช้เป้าหมายเดิมของฉัน (${fmt(existing!.targetKcal, lang)} kcal)`)}</span>
                  </label>
                  <label className="checkbox-row">
                    <input type="radio" name="ob-keep" checked={customTarget === null && !targetInvalid} onChange={() => { setTargetInvalid(false); setCustomTarget(null); }} />
                    <span>{t(lang, `Use the new suggestion (${fmt(suggested, lang)} kcal)`, `ใช้ค่าที่แนะนำใหม่ (${fmt(suggested, lang)} kcal)`)}</span>
                  </label>
                </fieldset>
              )}
              <TargetEditor id="ob-target" value={effectiveTarget} suggested={suggested} onChange={onTargetChange} floor={KCAL_FLOOR[sex]} />
              {effectiveTarget !== null && (() => {
                const m = macroTargets(effectiveTarget, body.values.weightKg);
                return (
                  <div>
                    <h3 className="text-sm mb-2">{t(lang, 'Rough daily macro guide', 'แนวทางสารอาหารต่อวัน (คร่าวๆ)')}</h3>
                    <div className="stat-row">
                      <div className="stat"><span className="stat-value">{m.proteinG}<small>g</small></span><span className="stat-label">{t(lang, 'Protein', 'โปรตีน')}</span></div>
                      <div className="stat"><span className="stat-value">{m.carbsG}<small>g</small></span><span className="stat-label">{t(lang, 'Carbs', 'คาร์บ')}</span></div>
                      <div className="stat"><span className="stat-value">{m.fatG}<small>g</small></span><span className="stat-label">{t(lang, 'Fat', 'ไขมัน')}</span></div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="banner banner-info">
              <Icon name="info" size={20} />
              <span>{t(lang, 'Estimates only, not medical advice. You can change your target or details whenever you like.', 'เป็นเพียงค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์ เปลี่ยนเป้าหมายหรือข้อมูลได้ทุกเมื่อ')}</span>
            </div>
          </section>
        )}

        <div className="onboard-actions">
          {idx > 0 && (
            <button type="button" className="btn btn-secondary" onClick={back}>{t(lang, 'Back', 'ย้อนกลับ')}</button>
          )}
          <button type="submit" className="btn btn-primary grow">
            {isLast
              ? (isUpdate ? t(lang, 'Save changes', 'บันทึกการเปลี่ยนแปลง') : t(lang, 'Start tracking', 'เริ่มบันทึกเลย'))
              : step === 'welcome' ? t(lang, "Let's go", 'ไปกันเลย') : t(lang, 'Next', 'ถัดไป')}
          </button>
        </div>
      </form>
    </div>
  );
}
