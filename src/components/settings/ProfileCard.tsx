import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { t, useLang, type Lang } from '../ui/useLang';
import { TargetEditor } from '../onboarding/TargetEditor';
import { activityLabel, goalLabel } from '../onboarding/labels';
import { estimate, KCAL_FLOOR } from '../../lib/tdee';
import { useApp } from '../../store/store';

const fmt = (n: number, lang: Lang) => Math.round(n).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US');

/** Profile summary, TDEE disclaimer and the daily calorie target editor. */
export default function ProfileCard() {
  const { data, actions } = useApp();
  const lang = useLang();
  const profile = data.profile;
  const [target, setTarget] = useState<number | null>(profile?.targetKcal ?? null);
  const [saved, setSaved] = useState(false);

  const est = useMemo(
    () => (profile ? estimate({ age: profile.age, sex: profile.sex, heightCm: profile.heightCm, weightKg: profile.weightKg, activity: profile.activity, goal: profile.goal }) : null),
    [profile],
  );
  if (!profile || !est) return null;

  const latest = data.weights.length ? data.weights.reduce((a, w) => (w.date > a.date ? w : a)) : null;

  function onTarget(n: number | null) {
    setTarget(n);
    if (n === null || !profile || !est) { setSaved(false); return; }
    if (n !== profile.targetKcal) {
      actions.saveProfile({ ...profile, targetKcal: n, targetIsCustom: n !== est.suggestedTarget, updatedAt: new Date().toISOString() });
    }
    setSaved(true);
  }

  return (
    <section className="card stack settings-section" aria-labelledby="profile-title" id="profile">
      <div className="card-header">
        <h2 id="profile-title" className="card-title">{t(lang, 'Profile and target', 'โปรไฟล์และเป้าหมาย')}</h2>
        <span className="badge badge-estimate">{t(lang, 'Estimate', 'ค่าประมาณ')}</span>
      </div>

      <dl className="kv">
        {profile.name && <div><dt>{t(lang, 'Name', 'ชื่อ')}</dt><dd>{profile.name}</dd></div>}
        <div><dt>{t(lang, 'Age', 'อายุ')}</dt><dd>{profile.age} {t(lang, 'years', 'ปี')}</dd></div>
        <div><dt>{t(lang, 'Sex', 'เพศ')}</dt><dd>{profile.sex === 'male' ? t(lang, 'Male', 'ชาย') : t(lang, 'Female', 'หญิง')}</dd></div>
        <div><dt>{t(lang, 'Height', 'ส่วนสูง')}</dt><dd>{profile.heightCm} cm</dd></div>
        <div><dt>{t(lang, 'Weight', 'น้ำหนัก')}</dt><dd>{latest?.weightKg ?? profile.weightKg} kg</dd></div>
        <div><dt>{t(lang, 'Activity', 'กิจกรรม')}</dt><dd>{activityLabel(lang, profile.activity)}</dd></div>
        <div><dt>{t(lang, 'Goal', 'เป้าหมาย')}</dt><dd>{goalLabel(lang, profile.goal)}</dd></div>
      </dl>
      <Link to="/onboarding" className="btn btn-secondary btn-block">
        <Icon name="edit" size={18} />
        {t(lang, 'Update my details', 'อัปเดตข้อมูลของฉัน')}
      </Link>

      <hr />

      <div className="stat-row">
        <div className="stat"><span className="stat-value">~{fmt(est.bmr, lang)}</span><span className="stat-label">BMR kcal</span></div>
        <div className="stat"><span className="stat-value">~{fmt(est.tdee, lang)}</span><span className="stat-label">TDEE kcal</span></div>
        <div className="stat"><span className="stat-value">{fmt(est.suggestedTarget, lang)}</span><span className="stat-label">{t(lang, 'Suggested', 'แนะนำ')}</span></div>
      </div>
      <p className="text-sm muted">
        {t(lang,
          'BMR and TDEE are estimates from the Mifflin-St Jeor formula and your activity level, not measurements. Real needs can differ by a few hundred kcal. Not medical advice.',
          'BMR และ TDEE เป็นค่าประมาณจากสูตร Mifflin-St Jeor และระดับกิจกรรมของคุณ ไม่ใช่ค่าที่วัดจริง ความต้องการจริงอาจต่างได้หลายร้อย kcal ไม่ใช่คำแนะนำทางการแพทย์')}
      </p>
      {est.flooredBySafetyMinimum && (
        <p className="text-sm muted">
          {t(lang, `The suggestion was raised to the ${fmt(KCAL_FLOOR[profile.sex], lang)} kcal safety minimum.`, `ค่าที่แนะนำถูกปรับขึ้นเป็นขั้นต่ำเพื่อความปลอดภัย ${fmt(KCAL_FLOOR[profile.sex], lang)} kcal`)}
        </p>
      )}

      <TargetEditor id="set-target" value={target} suggested={est.suggestedTarget} onChange={onTarget} floor={KCAL_FLOOR[profile.sex]} />
      <p className="text-sm" role="status" aria-live="polite" style={{ minHeight: '1.25rem' }}>
        {saved && target !== null ? (
          <>
            <Icon name="check" size={16} style={{ display: 'inline', verticalAlign: '-0.15em' }} />{' '}
            {profile.targetIsCustom
              ? t(lang, 'Saved. This is your own target.', 'บันทึกแล้ว นี่คือเป้าหมายที่คุณตั้งเอง')
              : t(lang, 'Saved. This matches the suggested target.', 'บันทึกแล้ว ตรงกับเป้าหมายที่แนะนำ')}
          </>
        ) : ''}
      </p>
    </section>
  );
}
