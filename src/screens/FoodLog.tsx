import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { MealEntry } from '../../shared/types';
import { useApp } from '../store/store';
import { addDays, todayKey } from '../lib/dates';
import { dateKeyOr, daySummaries, dayLabel, groupByMealType, mealsForDate, timeOfDay } from '../lib/foodLog';
import { dayTotals, itemTotals, mealTotals, profileTargets } from '../lib/tdee';
import { ConfirmDialog, Field, Icon, MacroBar, t, useLang, useToast } from '../components/ui';
import { Mascot } from '../mascot';
import { EstimateDisclosure } from '../components/meal/AnalysisPanel';
import { fmt0, fmt1, fmtServings, foodAltName, foodName, mealTypeLabel } from '../components/meal/mealText';
import '../styles/screens-b.css';

const MEAL_ICON = { breakfast: 'home', lunch: 'list', dinner: 'list', snack: 'sparkles' } as const;

/** Food log for one day (?date=YYYY-MM-DD). Route /log. */
export default function FoodLog() {
  const { data, actions } = useApp();
  const lang = useLang();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayKey();
  const raw = dateKeyOr(params.get('date'), today);
  const date = raw > today ? today : raw;
  const isToday = date === today;

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [deleting, setDeleting] = useState<MealEntry | null>(null);

  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });
  const groups = useMemo(() => groupByMealType(data.meals, date), [data.meals, date]);
  const dayMealCount = useMemo(() => mealsForDate(data.meals, date).length, [data.meals, date]);
  const totals = useMemo(() => dayTotals(data.meals, date), [data.meals, date]);
  const recent = useMemo(() => daySummaries(data.meals, 60), [data.meals]);
  const target = data.profile ? profileTargets(data.profile) : null;
  const addHref = `/add?date=${date}`;
  const toggle = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function confirmDelete() {
    const meal = deleting;
    setDeleting(null);
    if (!meal) return;
    actions.deleteMeal(meal.id);
    toast.show(t(lang, 'Meal deleted', 'ลบมื้ออาหารแล้ว'), { duration: 6000, action: { label: t(lang, 'Undo', 'เลิกทำ'), onClick: () => actions.addMeal(meal) } });
  }

  const over = !!target && target.kcal > 0 && totals.kcal > target.kcal;

  return (
    <div className="page food-log">
      <header className="page-header">
        <h1>{t(lang, 'Log', 'บันทึก')}</h1>
        <Link to={addHref} className="btn btn-primary btn-sm"><Icon name="plus" size={18} />{t(lang, 'Add meal', 'เพิ่มมื้อ')}</Link>
      </header>

      <nav className="date-nav" aria-label={t(lang, 'Choose a day', 'เลือกวัน')}>
        <button type="button" className="icon-btn icon-btn-filled" onClick={() => setDate(addDays(date, -1))} aria-label={t(lang, 'Previous day', 'วันก่อนหน้า')}><Icon name="chevron-left" /></button>
        <div className="date-nav-title" aria-live="polite">
          <div>{dayLabel(date, lang, today)}</div>
          {(isToday || date === addDays(today, -1)) && <div className="text-sm muted">{new Date(date + 'T00:00').toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>}
        </div>
        <button type="button" className="icon-btn icon-btn-filled" onClick={() => setDate(addDays(date, 1))} disabled={isToday} aria-label={t(lang, 'Next day', 'วันถัดไป')}><Icon name="chevron-right" /></button>
      </nav>
      <div className="row row-wrap gap-3 date-jump">
        <div className="grow"><Field label={t(lang, 'Jump to a date', 'ไปยังวันที่')}>
          <input type="date" value={date} max={today} onChange={(e) => { if (e.target.value) setDate(dateKeyOr(e.target.value, date)); }} />
        </Field></div>
        {!isToday && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDate(today)}>{t(lang, 'Today', 'วันนี้')}</button>}
      </div>

      {/* day totals */}
      <section className="card" aria-label={t(lang, 'Day totals', 'สรุปของวัน')}>
        <div className="row-between row-wrap">
          <div className="stat stat-lg">
            <span className="stat-label">{t(lang, 'Calories', 'แคลอรี่')}</span>
            <span className="stat-value">{fmt0(totals.kcal)}{target ? <small>/ {fmt0(target.kcal)} kcal</small> : <small>kcal</small>}</span>
          </div>
          {over && <span className="badge badge-over"><Icon name="info" size={14} />{t(lang, "Above target. That's okay.", 'เกินเป้าหมาย ไม่เป็นไรนะ')}</span>}
        </div>
        <div className="stack mt-3">
          <MacroBar label={t(lang, 'Protein', 'โปรตีน')} value={totals.proteinG} target={target?.proteinG} colorVar="--macro-protein" />
          <MacroBar label={t(lang, 'Carbs', 'คาร์บ')} value={totals.carbsG} target={target?.carbsG} colorVar="--macro-carbs" />
          <MacroBar label={t(lang, 'Fat', 'ไขมัน')} value={totals.fatG} target={target?.fatG} colorVar="--macro-fat" />
        </div>
      </section>

      {/* meals */}
      {dayMealCount === 0 ? (
        <div className="empty-state card card-flat">
          <Mascot expression="happy" size={96} />
          <h2>{t(lang, "Nothing logged yet. That's okay!", 'ยังไม่มีบันทึก ไม่เป็นไรนะ!')}</h2>
          <p>{isToday ? t(lang, "Add a meal whenever you're ready.", 'เพิ่มมื้ออาหารเมื่อพร้อมได้เลย') : t(lang, 'You can add a meal for this day if you like.', 'ถ้าอยากจะเพิ่มมื้อของวันนี้ย้อนหลังก็ได้')}</p>
          <Link to={addHref} className="btn btn-primary"><Icon name="plus" size={20} />{t(lang, 'Add meal', 'เพิ่มมื้อ')}</Link>
        </div>
      ) : (
        <div className="stack-lg">
          {groups.map((g) => (
            <section key={g.type} aria-labelledby={`grp-${g.type}`} className="stack-sm">
              <div className="section-header">
                <h2 id={`grp-${g.type}`}>{mealTypeLabel(lang, g.type)}</h2>
                <span className="muted tabular bold">{fmt0(g.totals.kcal)} kcal</span>
              </div>
              <ul className="stack-sm meal-cards">
                {g.meals.map((m) => {
                  const open = expanded.has(m.id);
                  const mt = mealTotals(m);
                  const names = m.items.map((i) => foodName(lang, i)).join(', ');
                  return (
                    <li key={m.id} className="card card-flat meal-card">
                      <button type="button" className="meal-card-head" aria-expanded={open} aria-controls={`meal-${m.id}`} onClick={() => toggle(m.id)}>
                        <span className="list-row-icon"><Icon name={MEAL_ICON[m.mealType]} size={20} /></span>
                        <span className="list-row-main">
                          <span className="list-row-title truncate">{names || t(lang, 'Meal', 'มื้ออาหาร')}</span>
                          <span className="list-row-sub">{timeOfDay(m.loggedAt)}{m.items.length > 1 ? ` · ${m.items.length} ${t(lang, 'foods', 'รายการ')}` : ''}</span>
                        </span>
                        <span className="list-row-end">
                          <div>{fmt0(mt.kcal)} <small className="muted">kcal</small></div>
                          {m.source === 'photo' && <span className="badge badge-estimate">{t(lang, 'Estimate', 'ประมาณการ')}</span>}
                        </span>
                        <Icon name="chevron-right" size={18} className="meal-card-chevron" />
                      </button>
                      {open && (
                        <div id={`meal-${m.id}`} className="meal-card-body stack">
                          <ul className="list">
                            {m.items.map((i) => {
                              const it = itemTotals(i);
                              const alt = foodAltName(lang, i);
                              return (
                                <li key={i.id} className="list-row">
                                  <span className="list-row-main">
                                    <span className="list-row-title">{foodName(lang, i)}</span>
                                    <span className="list-row-sub">{i.portion}{(i.servings ?? 1) !== 1 ? ` ${fmtServings(i.servings ?? 1)}` : ''}{alt ? ` · ${alt}` : ''}</span>
                                    <span className="list-row-sub tabular">{t(lang, 'P', 'โปรตีน')} {fmt1(it.proteinG)} · {t(lang, 'C', 'คาร์บ')} {fmt1(it.carbsG)} · {t(lang, 'F', 'ไขมัน')} {fmt1(it.fatG)} g</span>
                                  </span>
                                  <span className="list-row-end">{fmt0(it.kcal)} <small className="muted">kcal</small></span>
                                </li>
                              );
                            })}
                          </ul>
                          {m.note && <p className="text-sm"><span className="bold">{t(lang, 'Note: ', 'โน้ต: ')}</span>{m.note}</p>}
                          {m.source === 'photo' && m.ai && <EstimateDisclosure ai={m.ai} />}
                          {m.source === 'photo' && !m.ai && <p className="text-sm muted">{t(lang, 'Estimated from a photo. It is a rough guess.', 'ประเมินจากรูป เป็นเพียงการคาดเดา')}</p>}
                          <div className="grid-2">
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/add?edit=${m.id}`)}><Icon name="edit" size={18} />{t(lang, 'Edit', 'แก้ไข')}</button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleting(m)}><Icon name="trash" size={18} />{t(lang, 'Delete', 'ลบ')}</button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <Link to={addHref} className="btn btn-secondary btn-block"><Icon name="plus" size={20} />{isToday ? t(lang, 'Add another meal', 'เพิ่มมื้ออื่น') : t(lang, 'Add meal to this day', 'เพิ่มมื้อในวันนี้')}</Link>
        </div>
      )}

      {/* recent days */}
      <section className="stack-sm" aria-labelledby="recent-days-h">
        <div className="section-header"><h2 id="recent-days-h">{t(lang, 'Recent days', 'วันล่าสุด')}</h2></div>
        {recent.length === 0 ? (
          <p className="muted text-sm">{t(lang, 'Days you log will show up here.', 'วันที่คุณบันทึกจะแสดงที่นี่')}</p>
        ) : (
          <ul className="list recent-days card card-flat">
            {recent.map((d) => (
              <li key={d.date}>
                <button type="button" className="list-row" onClick={() => { setDate(d.date); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-current={d.date === date ? 'date' : undefined}>
                  <span className="list-row-main">
                    <span className="list-row-title">{dayLabel(d.date, lang, today)}</span>
                    <span className="list-row-sub">{d.mealCount} {d.mealCount === 1 ? t(lang, 'meal', 'มื้อ') : t(lang, 'meals', 'มื้อ')}</span>
                  </span>
                  <span className="list-row-end">{fmt0(d.totals.kcal)} <small className="muted">kcal</small></span>
                  {d.date === date && <span className="badge badge-primary">{t(lang, 'Viewing', 'กำลังดู')}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={!!deleting}
        title={t(lang, 'Delete this meal?', 'ลบมื้อนี้?')}
        message={deleting ? t(lang, `${deleting.items.map((i) => foodName(lang, i)).join(', ')} will be removed from your log. You can undo right after.`, `${deleting.items.map((i) => foodName(lang, i)).join(', ')} จะถูกลบออกจากบันทึก เลิกทำได้ทันที`) : undefined}
        confirmLabel={t(lang, 'Delete', 'ลบ')}
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
