import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalorieRing, Icon, MacroBar, t, useLang } from '../components/ui';
import { MascotCard, useMascot } from '../mascot';
import InAppReminderBanner from '../components/today/InAppReminderBanner';
import MealsToday from '../components/today/MealsToday';
import QuickAdd from '../components/today/QuickAdd';
import WeekCard from '../components/today/WeekCard';
import WeighInNudge from '../components/today/WeighInNudge';
import { useToday } from '../components/today/useToday';
import { dayPeriod, firstName, loggingStreak, needsWeighIn, safeNum } from '../lib/todayStats';
import { fromDateKey } from '../lib/dates';
import { dayTotals, profileTargets } from '../lib/tdee';
import { useApp } from '../store/store';
import '../lib/applyAccessToken'; // side effect: hand the saved access token to the API client at startup
import '../styles/screens-a.css';

const GREETING = {
  morning: { en: 'Good morning', th: 'อรุณสวัสดิ์' },
  afternoon: { en: 'Good afternoon', th: 'สวัสดีตอนบ่าย' },
  evening: { en: 'Good evening', th: 'สวัสดีตอนเย็น' },
  night: { en: 'Hello, night owl', th: 'ดึกแล้วนะ' },
} as const;

export default function Today() {
  const { data } = useApp();
  const lang = useLang();
  const mascot = useMascot();
  const today = useToday();
  const { profile, meals, weights } = data;

  const totals = useMemo(() => {
    const d = dayTotals(meals, today);
    return { kcal: safeNum(d.kcal), proteinG: safeNum(d.proteinG), carbsG: safeNum(d.carbsG), fatG: safeNum(d.fatG) };
  }, [meals, today]);
  const targets = useMemo(() => {
    if (!profile) return { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    const p = profileTargets(profile);
    return { kcal: safeNum(p.kcal), proteinG: safeNum(p.proteinG), carbsG: safeNum(p.carbsG), fatG: safeNum(p.fatG) };
  }, [profile]);
  const weighNudge = useMemo(() => needsWeighIn(weights, today), [weights, today]);
  const streak = useMemo(() => loggingStreak(meals, today), [meals, today]);
  const loggedToday = useMemo(() => meals.some((m) => m.date === today), [meals, today]);

  // Celebrate a streak once per day, a little after the greeting so the two bubbles do not collide.
  useEffect(() => {
    if (streak < 3 || !loggedToday) return;
    const key = `kcal-buddy:streak-celebrated:${today}`;
    try { if (sessionStorage.getItem(key)) return; } catch { /* ignore */ }
    const id = window.setTimeout(() => {
      try { sessionStorage.setItem(key, '1'); } catch { /* ignore */ }
      mascot.react('goal_hit_streak');
    }, 8000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak, loggedToday, today]);

  if (!profile) return null;

  const locale = lang === 'th' ? 'th-TH' : 'en-GB';
  const dateLabel = fromDateKey(today).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const g = GREETING[dayPeriod(new Date().getHours())];
  const name = firstName(profile.name);
  const greeting = name ? `${t(lang, g.en, g.th)}${lang === 'th' ? ' ' : ', '}${name}` : t(lang, g.en, g.th);
  const macroTarget = (n: number) => (n > 0 ? n : undefined);

  return (
    <div className="page">
      <header className="page-header">
        <div className="grow">
          <h1>{t(lang, 'Today', 'วันนี้')}, {dateLabel}</h1>
          <p className="page-subtitle">{greeting}</p>
        </div>
        <Link to="/settings" className="icon-btn icon-btn-filled" aria-label={t(lang, 'Reminders and settings', 'การเตือนและการตั้งค่า')}>
          <Icon name="bell" />
        </Link>
      </header>

      <InAppReminderBanner />

      <section className="card today-ring-card" aria-label={t(lang, "Today's calories and nutrients", 'แคลอรีและสารอาหารวันนี้')}>
        <CalorieRing eaten={totals.kcal} target={targets.kcal} />
        <div className="stack">
          <MacroBar label={t(lang, 'Protein', 'โปรตีน')} value={totals.proteinG} target={macroTarget(targets.proteinG)} colorVar="--macro-protein" />
          <MacroBar label={t(lang, 'Carbs', 'คาร์บ')} value={totals.carbsG} target={macroTarget(targets.carbsG)} colorVar="--macro-carbs" />
          <MacroBar label={t(lang, 'Fat', 'ไขมัน')} value={totals.fatG} target={macroTarget(targets.fatG)} colorVar="--macro-fat" />
        </div>
        <p className="text-xs muted">
          {t(lang, 'Targets are estimates. You can change them in Settings.', 'เป้าหมายเป็นค่าประมาณ ปรับได้ในตั้งค่า')}
        </p>
      </section>

      <MascotCard />

      <section className="stack" aria-labelledby="quick-log-title">
        <div className="section-header"><h2 id="quick-log-title">{t(lang, 'Quick log', 'จดอย่างเร็ว')}</h2></div>
        <div className="today-actions">
          <Link to="/add?mode=photo" className="btn btn-primary">
            <Icon name="camera" size={22} />
            {t(lang, 'Take a photo', 'ถ่ายรูป')}
          </Link>
          <Link to="/add?mode=manual" className="btn btn-secondary">
            <Icon name="edit" size={22} />
            {t(lang, 'Add manually', 'เพิ่มเอง')}
          </Link>
        </div>
        <QuickAdd date={today} />
      </section>

      <section className="stack" aria-labelledby="meals-title">
        <div className="section-header">
          <h2 id="meals-title">{t(lang, "Today's meals", 'มื้ออาหารวันนี้')}</h2>
          <Link to={`/log?date=${today}`} className="btn btn-ghost btn-sm">{t(lang, 'See all', 'ดูทั้งหมด')}</Link>
        </div>
        <MealsToday meals={meals} date={today} />
      </section>

      {weighNudge && <WeighInNudge />}
      <WeekCard meals={meals} today={today} />
    </div>
  );
}
