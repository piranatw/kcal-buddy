import { useId } from 'react';
import { Icon, t, useLang } from '../ui';

export interface PrivacyNoticeProps {
  checked: boolean;
  onChange: (v: boolean) => void;
}

/** One-time notice shown before the first photo is sent to Gemini. The parent stores aiNoticeAccepted when the user continues. */
export function PrivacyNotice({ checked, onChange }: PrivacyNoticeProps) {
  const lang = useLang();
  const id = useId();
  return (
    <section className="card card-flat privacy-notice" aria-labelledby={`${id}-h`}>
      <div className="row gap-2">
        <Icon name="info" size={22} />
        <h3 id={`${id}-h`}>{t(lang, 'Before your first photo', 'ก่อนส่งรูปครั้งแรก')}</h3>
      </div>
      <p>
        {t(lang,
          "Your photo is sent to Google Gemini to estimate what's on your plate. It isn't stored on the server or saved in this app unless you choose to. Free-tier requests may be used by Google to improve its products.",
          'รูปของคุณจะถูกส่งไปให้ Google Gemini เพื่อประเมินอาหารในจาน รูปจะไม่ถูกเก็บไว้บนเซิร์ฟเวอร์หรือในแอปนี้ เว้นแต่คุณเลือกเอง คำขอแบบใช้ฟรีอาจถูก Google นำไปปรับปรุงผลิตภัณฑ์')}
      </p>
      <label className="checkbox-row">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{t(lang, 'I understand, send my photo for an estimate', 'เข้าใจแล้ว ส่งรูปเพื่อประเมินได้เลย')}</span>
      </label>
    </section>
  );
}
