import { Link } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';
import { useInAppReminders, type ReminderId } from '../../lib/inAppReminders';

const COPY: Record<ReminderId, { en: string; th: string; cta: { en: string; th: string }; to: string }> = {
  breakfast: { en: "Breakfast time? Whenever you're ready, you can log it here.", th: 'ได้เวลามื้อเช้าหรือยัง? พร้อมเมื่อไหร่ก็จดได้เลยนะ', cta: { en: 'Log breakfast', th: 'จดมื้อเช้า' }, to: '/add?mode=manual&type=breakfast' },
  lunch: { en: 'Lunchtime! If you have eaten, a quick note helps. No rush.', th: 'มื้อกลางวันแล้ว ถ้ากินแล้วจดสั้นๆ ไว้ได้นะ ไม่ต้องรีบ', cta: { en: 'Log lunch', th: 'จดมื้อกลางวัน' }, to: '/add?mode=manual&type=lunch' },
  dinner: { en: 'Dinner time? Log it whenever it suits you.', th: 'มื้อเย็นแล้ว จดตอนไหนก็ได้ตามสะดวก', cta: { en: 'Log dinner', th: 'จดมื้อเย็น' }, to: '/add?mode=manual&type=dinner' },
  weight: { en: 'A quick weigh-in today? One number is just one moment.', th: 'ชั่งน้ำหนักสักครั้งไหม? ตัวเลขเดียวคือแค่ช่วงเวลาหนึ่งนะ', cta: { en: 'Log weight', th: 'จดน้ำหนัก' }, to: '/weight' },
};

/**
 * In-app fallback reminder: shows once, near the reminder time, while the app is open and that slot is still empty.
 * Dismissing it (or tapping through) hides it for the rest of the day.
 */
export default function InAppReminderBanner() {
  const lang = useLang();
  const { current, dismiss } = useInAppReminders();
  // The live region stays mounted so screen readers announce the banner when it appears.
  return (
    <div role="status" aria-live="polite">
      {current && (
        <div className="banner banner-info reminder-banner">
          <Icon name="bell" size={20} />
          <div className="grow">
            <p>{t(lang, COPY[current].en, COPY[current].th)}</p>
            <Link className="btn btn-secondary btn-sm mt-2" to={COPY[current].to} onClick={() => dismiss(current)}>
              {t(lang, COPY[current].cta.en, COPY[current].cta.th)}
            </Link>
          </div>
          <button type="button" className="icon-btn" onClick={() => dismiss(current)} aria-label={t(lang, 'Not now', 'ไว้ก่อน')}>
            <Icon name="x" size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
