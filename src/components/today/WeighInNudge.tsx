import { Link } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';

/** Soft nudge shown when there is no weigh-in in the last 7 days. */
export default function WeighInNudge() {
  const lang = useLang();
  return (
    <section className="card card-tint" aria-labelledby="weigh-nudge-title">
      <div className="row">
        <Icon name="scale" size={28} />
        <div className="grow stack-sm">
          <h2 id="weigh-nudge-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'A quick weigh-in?', 'ชั่งน้ำหนักสักครั้งไหม')}</h2>
          <p className="text-sm">{t(lang, "It's been a little while. Only if you feel like it: a few points help show your trend, and one number never tells the whole story.", 'ผ่านมาสักพักแล้ว ถ้าอยากชั่งก็ชั่งได้นะ ไม่กี่ครั้งก็ช่วยให้เห็นแนวโน้ม และตัวเลขเดียวไม่ได้บอกทุกอย่าง')}</p>
          <div><Link to="/weight" className="btn btn-secondary btn-sm">{t(lang, 'Log my weight', 'จดน้ำหนัก')}</Link></div>
        </div>
      </div>
    </section>
  );
}
