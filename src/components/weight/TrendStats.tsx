import { t, useLang, Icon } from '../ui';
import { formatSigned, type TrendStats as Trend } from '../../lib/weightStats';

const n1 = (n: number) => n.toFixed(1);

/** Neutral trend numbers. No colours or arrows that suggest good/bad; wording stresses the longer-term view. */
export function TrendStats({ trend }: { trend: Trend }) {
  const lang = useLang();
  if (trend.count === 0) return null;
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const day = (key: string) => new Date(key + 'T00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric' });

  return (
    <section className="card stack" aria-labelledby="trend-h">
      <h2 id="trend-h" className="card-title">{t(lang, 'Your trend', 'แนวโน้มของคุณ')}</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat-label">{t(lang, 'Latest', 'ล่าสุด')}</span><span className="stat-value">{n1(trend.latest!.weightKg)}<small>kg</small></span><span className="text-xs muted">{day(trend.latest!.date)}</span></div>
        <div className="stat"><span className="stat-label">{t(lang, 'Started', 'เริ่มต้น')}</span><span className="stat-value">{n1(trend.starting!.weightKg)}<small>kg</small></span><span className="text-xs muted">{day(trend.starting!.date)}</span></div>
        <div className="stat"><span className="stat-label">{t(lang, 'Since start', 'ตั้งแต่เริ่ม')}</span><span className="stat-value">{trend.changeSinceStart === null ? '–' : formatSigned(trend.changeSinceStart)}<small>kg</small></span></div>
      </div>

      {trend.count === 1 ? (
        <p className="muted text-sm">{t(lang, 'This is your first weigh-in. A trend shows up after a few entries over a couple of weeks. No rush!', 'นี่คือการชั่งครั้งแรกของคุณ แนวโน้มจะแสดงหลังมีข้อมูลสักสองสามครั้งในสองสัปดาห์ ไม่ต้องรีบนะ')}</p>
      ) : (
        <>
          <hr />
          <div className="stat-row">
            <div className="stat"><span className="stat-label">{t(lang, '7-day average', 'เฉลี่ย 7 วัน')}</span><span className="stat-value">{trend.avg7 === null ? '–' : n1(trend.avg7)}<small>kg</small></span></div>
            <div className="stat"><span className="stat-label">{t(lang, 'vs week before', 'เทียบสัปดาห์ก่อน')}</span><span className="stat-value">{trend.avg7Change === null ? '–' : formatSigned(trend.avg7Change)}<small>kg</small></span></div>
            <div className="stat"><span className="stat-label">{t(lang, 'Weekly pace', 'ต่อสัปดาห์')}</span><span className="stat-value">{trend.weeklyRateKg === null ? '–' : formatSigned(trend.weeklyRateKg)}<small>kg</small></span></div>
          </div>
          <p className="muted text-sm">
            {trend.weeklyRateKg === null
              ? t(lang, 'The weekly pace appears once you have at least 2 weeks of weigh-ins.', 'ค่าต่อสัปดาห์จะแสดงเมื่อมีข้อมูลอย่างน้อย 2 สัปดาห์')
              : t(lang, 'Weekly pace is a smoothed estimate over roughly the last four weeks.', 'ค่าต่อสัปดาห์เป็นค่าประมาณแบบเฉลี่ยในช่วงราว 4 สัปดาห์ที่ผ่านมา')}
          </p>
        </>
      )}
      <div className="banner banner-info">
        <Icon name="info" size={20} />
        <div>{t(lang, 'Weight moves up and down by 1 to 2 kg from day to day (water, food, sleep). That is normal. The longer-term trend tells the real story.', 'น้ำหนักขึ้นลง 1-2 กก. ในแต่ละวันเป็นเรื่องปกติ (น้ำ อาหาร การนอน) ดูแนวโน้มระยะยาวจะเห็นภาพจริงมากกว่า')}</div>
      </div>
    </section>
  );
}
