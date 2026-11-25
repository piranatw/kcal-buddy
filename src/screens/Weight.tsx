import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { WeightEntry } from '../../shared/types';
import { useApp } from '../store/store';
import { todayKey } from '../lib/dates';
import { computeTrend, filterRange, shouldSuggestProfileUpdate, smoothedSeries, sortEntries, type WeightRange } from '../lib/weightStats';
import { ConfirmDialog, Icon, LineChart, Sheet, t, useLang, useToast } from '../components/ui';
import { useMascot } from '../mascot';
import { WeightForm, type WeightFormValue } from '../components/weight/WeightForm';
import { TrendStats } from '../components/weight/TrendStats';
import '../styles/screens-b.css';

const DISMISS_KEY = 'kcal-buddy:weight-profile-prompt';
const readDismissed = () => { try { return localStorage.getItem(DISMISS_KEY); } catch { return null; } };
const writeDismissed = (v: string) => { try { localStorage.setItem(DISMISS_KEY, v); } catch { /* optional */ } };

const RANGES: { value: WeightRange; en: string; th: string }[] = [
  { value: '30d', en: '30 days', th: '30 วัน' },
  { value: '90d', en: '90 days', th: '90 วัน' },
  { value: 'all', en: 'All', th: 'ทั้งหมด' },
];
const HISTORY_PAGE = 20;

/** Weight tracking: quick entry, smoothed trend chart, neutral stats, editable history. Route /weight. */
export default function Weight() {
  const { data, actions } = useApp();
  const lang = useLang();
  const toast = useToast();
  const { react } = useMascot();
  const today = todayKey();
  const locale = lang === 'th' ? 'th-TH' : 'en-US';

  const [range, setRange] = useState<WeightRange>('90d');
  const [editing, setEditing] = useState<WeightEntry | null>(null);
  const [deleting, setDeleting] = useState<WeightEntry | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);
  const [formKey, setFormKey] = useState(0);

  const sorted = useMemo(() => sortEntries(data.weights), [data.weights]);
  const latest = sorted[sorted.length - 1] ?? null;
  const trend = useMemo(() => computeTrend(sorted), [sorted]);
  const inRange = useMemo(() => filterRange(sorted, range, today), [sorted, range, today]);
  const points = useMemo(() => inRange.map((e) => ({ x: e.date, y: e.weightKg })), [inRange]);
  const smoothed = useMemo(() => {
    const all = smoothedSeries(sorted); // average over ALL history so the start of a range is not distorted
    const dates = new Set(inRange.map((e) => e.date));
    return all.filter((p) => dates.has(p.date)).map((p) => ({ x: p.date, y: p.weightKg }));
  }, [sorted, inRange]);

  const suggestUpdate = shouldSuggestProfileUpdate(data.profile, latest, today) && dismissed !== latest?.date;

  function save(v: WeightFormValue) {
    const prevSame = v.id ? data.weights.find((w) => w.id === v.id) : undefined;
    const clash = data.weights.find((w) => w.date === v.date && w.id !== v.id);
    const entry = actions.addWeight({ ...(v.id ? { id: v.id } : {}), date: v.date, weightKg: v.weightKg, ...(v.note ? { note: v.note } : {}) });
    react('weight_logged');
    toast.show(t(lang, 'Weigh-in saved', 'บันทึกน้ำหนักแล้ว'), {
      kind: 'success', duration: 6000,
      action: { label: t(lang, 'Undo', 'เลิกทำ'), onClick: () => { actions.deleteWeight(entry.id); [prevSame, clash].forEach((p) => p && actions.addWeight(p)); } },
    });
    setEditing(null);
    setFormKey((k) => k + 1);
  }

  function confirmDelete() {
    const w = deleting;
    setDeleting(null);
    if (!w) return;
    actions.deleteWeight(w.id);
    toast.show(t(lang, 'Weigh-in deleted', 'ลบบันทึกน้ำหนักแล้ว'), { duration: 6000, action: { label: t(lang, 'Undo', 'เลิกทำ'), onClick: () => actions.addWeight(w) } });
  }

  const history = [...sorted].reverse();
  const shown = showAll ? history : history.slice(0, HISTORY_PAGE);
  const fmtDay = (key: string) => new Date(key + 'T00:00').toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: lang === 'th' ? undefined : 'numeric' });

  return (
    <div className="page weight-page">
      <header className="page-header"><h1>{t(lang, 'Weight', 'น้ำหนัก')}</h1></header>

      {suggestUpdate && latest && (
        <div className="banner banner-info profile-prompt" role="status">
          <Icon name="info" size={22} />
          <div className="stack-sm grow">
            <div className="banner-title">{t(lang, 'Update my details to refresh your calorie estimate?', 'อัปเดตข้อมูลของฉันเพื่อคำนวณแคลอรี่ใหม่?')}</div>
            <div>{t(lang, `Your latest weigh-in (${latest.weightKg.toFixed(1)} kg) is a bit different from the weight in your profile (${data.profile!.weightKg} kg). Updating it keeps your calorie estimate in line. Only if you'd like to!`, `น้ำหนักล่าสุด (${latest.weightKg.toFixed(1)} กก.) ต่างจากในโปรไฟล์ (${data.profile!.weightKg} กก.) เล็กน้อย การอัปเดตจะช่วยให้ค่าแคลอรี่ตรงขึ้น ทำเมื่อสะดวกได้เลย`)}</div>
            <div className="row row-wrap gap-2">
              <Link to="/onboarding" className="btn btn-primary btn-sm">{t(lang, 'Update my details', 'อัปเดตข้อมูล')}</Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { writeDismissed(latest.date); setDismissed(latest.date); }}>{t(lang, 'Not now', 'ไว้ก่อน')}</button>
            </div>
          </div>
        </div>
      )}

      <section className="card" aria-labelledby="log-weight-h">
        <h2 id="log-weight-h" className="card-title">{t(lang, 'Log your weight', 'บันทึกน้ำหนัก')}</h2>
        <WeightForm
          key={formKey}
          initial={{ weightKg: latest?.weightKg ?? data.profile?.weightKg, date: today }}
          today={today}
          entries={data.weights}
          submitLabel={t(lang, 'Save weigh-in', 'บันทึกน้ำหนัก')}
          onSubmit={save}
        />
      </section>

      <section className="card" aria-labelledby="chart-h">
        <div className="card-header">
          <h2 id="chart-h" className="card-title">{t(lang, 'Trend chart', 'กราฟแนวโน้ม')}</h2>
        </div>
        <div className="chip-row mb-2" role="group" aria-label={t(lang, 'Chart range', 'ช่วงเวลาของกราฟ')}>
          {RANGES.map((r) => (
            <button key={r.value} type="button" className="chip" aria-pressed={range === r.value} onClick={() => setRange(r.value)}>{lang === 'th' ? r.th : r.en}</button>
          ))}
        </div>
        <LineChart points={points} smoothed={smoothed.length > 1 ? smoothed : undefined} unit="kg" decimals={1} />
        {points.length > 0 && (
          <p className="chart-legend text-sm muted mt-2">
            <span className="legend-dot" aria-hidden="true" />{t(lang, 'dots: each weigh-in', 'จุด: แต่ละครั้งที่ชั่ง')}
            {smoothed.length > 1 && <><span className="legend-line" aria-hidden="true" />{t(lang, 'thick line: 7-entry average', 'เส้นหนา: ค่าเฉลี่ย 7 รายการ')}</>}
          </p>
        )}
        {sorted.length === 0 && <p className="muted text-sm center mt-2">{t(lang, 'No weigh-ins yet. Your first one is a great start!', 'ยังไม่มีบันทึกน้ำหนัก ครั้งแรกคือจุดเริ่มต้นที่ดี!')}</p>}
        {sorted.length > 0 && inRange.length === 0 && <p className="muted text-sm center mt-2">{t(lang, 'No weigh-ins in this range. Try "All".', 'ไม่มีข้อมูลในช่วงนี้ ลองเลือก "ทั้งหมด"')}</p>}
      </section>

      <TrendStats trend={trend} />

      <section className="stack-sm" aria-labelledby="hist-h">
        <div className="section-header"><h2 id="hist-h">{t(lang, 'History', 'ประวัติ')}</h2></div>
        {history.length === 0 ? (
          <p className="muted text-sm">{t(lang, 'Your weigh-ins will be listed here.', 'บันทึกน้ำหนักของคุณจะแสดงที่นี่')}</p>
        ) : (
          <>
            <ul className="list card card-flat">
              {shown.map((w) => (
                <li key={w.id} className="list-row">
                  <span className="list-row-main">
                    <span className="list-row-title">{fmtDay(w.date)}</span>
                    {w.note && <span className="list-row-sub">{w.note}</span>}
                  </span>
                  <span className="list-row-end">{w.weightKg.toFixed(1)} <small className="muted">kg</small></span>
                  <button type="button" className="icon-btn" onClick={() => setEditing(w)} aria-label={t(lang, `Edit weigh-in from ${fmtDay(w.date)}`, `แก้ไขน้ำหนักวันที่ ${fmtDay(w.date)}`)}><Icon name="edit" /></button>
                  <button type="button" className="icon-btn" onClick={() => setDeleting(w)} aria-label={t(lang, `Delete weigh-in from ${fmtDay(w.date)}`, `ลบน้ำหนักวันที่ ${fmtDay(w.date)}`)}><Icon name="trash" /></button>
                </li>
              ))}
            </ul>
            {history.length > HISTORY_PAGE && (
              <button type="button" className="btn btn-ghost" onClick={() => setShowAll((s) => !s)}>
                {showAll ? t(lang, 'Show fewer', 'แสดงน้อยลง') : t(lang, `Show all ${history.length}`, `แสดงทั้งหมด ${history.length} รายการ`)}
              </button>
            )}
          </>
        )}
      </section>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={t(lang, 'Edit weigh-in', 'แก้ไขน้ำหนัก')}>
        {editing && (
          <WeightForm
            key={editing.id}
            initial={{ id: editing.id, weightKg: editing.weightKg, date: editing.date, note: editing.note }}
            today={today}
            entries={data.weights}
            submitLabel={t(lang, 'Save changes', 'บันทึกการแก้ไข')}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        )}
      </Sheet>
      <ConfirmDialog
        open={!!deleting}
        title={t(lang, 'Delete this weigh-in?', 'ลบบันทึกน้ำหนักนี้?')}
        message={t(lang, 'It will be removed from your history and chart. You can undo right after.', 'จะถูกลบออกจากประวัติและกราฟ เลิกทำได้ทันที')}
        confirmLabel={t(lang, 'Delete', 'ลบ')}
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
