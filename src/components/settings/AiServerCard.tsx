import { useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';
import { setAccessToken } from '../../lib/api';
import { useApp } from '../../store/store';
import type { ServerStatus } from './useServerStatus';

const TERMS_URL = 'https://ai.google.dev/gemini-api/terms';

/** AI photo estimates + server status, access token, and the privacy statement. */
export default function AiServerCard({ status }: { status: ServerStatus }) {
  const { data, actions } = useApp();
  const lang = useLang();
  const s = data.settings;
  const [token, setToken] = useState(s.accessToken ?? '');
  const [tokenSaved, setTokenSaved] = useState(false);

  const yesNo = (v: boolean, yes: string, no: string): ReactNode => (
    <span className="status-dot">
      <Icon name={v ? 'check' : 'x'} size={16} />
      {v ? yes : no}
    </span>
  );
  const Y = t(lang, 'Yes', 'ใช่');
  const N = t(lang, 'No', 'ไม่');

  const authRequired = status.state === 'ok' && status.data.authRequired;
  const showToken = authRequired || !!s.accessToken;

  function saveToken() {
    const v = token.trim();
    actions.updateSettings({ accessToken: v || undefined });
    setAccessToken(v || undefined);
    setTokenSaved(true);
    status.refresh();
  }

  return (
    <section className="card stack settings-section" aria-labelledby="ai-title" id="ai">
      <h2 id="ai-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'AI and server', 'AI และเซิร์ฟเวอร์')}</h2>

      <div role="status" aria-live="polite" className="stack">
        {status.state === 'loading' && (
          <div className="stack-sm" aria-busy="true">
            <span className="skeleton skeleton-line" style={{ width: '70%' }} />
            <span className="skeleton skeleton-line" style={{ width: '50%' }} />
            <span className="sr-only">{t(lang, 'Checking the server...', 'กำลังตรวจสอบเซิร์ฟเวอร์...')}</span>
          </div>
        )}

        {status.state === 'error' && (
          <div className="banner banner-warn">
            <Icon name="warning" size={20} />
            <div>
              <div className="banner-title">{t(lang, "Can't reach the server", 'ติดต่อเซิร์ฟเวอร์ไม่ได้')}</div>
              {t(lang,
                'Photo estimates and push reminders need the Kcal Buddy server. Check your connection, and make sure the server is running (see the README). You can still log meals manually.',
                'การประเมินจากรูปและการแจ้งเตือนต้องใช้เซิร์ฟเวอร์ของ Kcal Buddy ตรวจสอบการเชื่อมต่อและว่าเซิร์ฟเวอร์ทำงานอยู่ (ดู README) ยังจดมื้ออาหารเองได้ตามปกติ')}
            </div>
          </div>
        )}

        {status.state === 'ok' && !status.data.ai.configured && (
          <div className="banner banner-warn">
            <Icon name="info" size={20} />
            <div>
              <div className="banner-title">{t(lang, 'Photo estimates are not set up yet', 'ยังไม่ได้ตั้งค่าการประเมินจากรูป')}</div>
              {t(lang,
                'The server is running but has no Gemini API key. Add GEMINI_API_KEY to the .env file and restart the server (see the README, "Gemini API key"). Manual logging works in the meantime.',
                'เซิร์ฟเวอร์ทำงานอยู่แต่ยังไม่มี Gemini API key ใส่ GEMINI_API_KEY ในไฟล์ .env แล้วเริ่มเซิร์ฟเวอร์ใหม่ (ดู README หัวข้อ Gemini API key) ระหว่างนี้จดเองได้')}
            </div>
          </div>
        )}

        {status.state === 'ok' && status.data.ai.configured && !authRequired && (
          <div className="banner banner-success">
            <Icon name="check" size={20} />
            <div>
              <div className="banner-title">{t(lang, 'Ready for photo estimates', 'พร้อมประเมินจากรูปแล้ว')}</div>
              {t(lang, 'Results are always rough estimates. You can edit anything before saving.', 'ผลลัพธ์เป็นค่าประมาณเสมอ แก้ไขได้ก่อนบันทึก')}
            </div>
          </div>
        )}

        {status.state === 'ok' && (
          <dl className="kv">
            <div><dt>{t(lang, 'AI provider', 'ผู้ให้บริการ AI')}</dt><dd>{status.data.ai.provider === 'gemini' ? 'Google Gemini' : status.data.ai.provider}</dd></div>
            <div><dt>{t(lang, 'Model', 'โมเดล')}</dt><dd>{status.data.ai.model}</dd></div>
            <div><dt>{t(lang, 'API key set', 'ตั้งค่า API key แล้ว')}</dt><dd>{yesNo(status.data.ai.configured, Y, N)}</dd></div>
            <div><dt>{t(lang, 'Push reminders set up', 'ตั้งค่า push แล้ว')}</dt><dd>{yesNo(status.data.push.configured, Y, N)}</dd></div>
            <div><dt>{t(lang, 'Access token required', 'ต้องใช้ access token')}</dt><dd>{yesNo(status.data.authRequired, Y, N)}</dd></div>
          </dl>
        )}
      </div>

      <button type="button" className="btn btn-secondary" onClick={status.refresh} disabled={status.state === 'loading'}>
        <Icon name="refresh" size={18} />
        {t(lang, 'Check again', 'ตรวจสอบอีกครั้ง')}
      </button>

      {showToken && (
        <>
          {authRequired && !s.accessToken && (
            <div className="banner banner-warn" role="note">
              <Icon name="info" size={20} />
              <span>{t(lang, 'This server asks for an access token. Paste it below so photo estimates can work.', 'เซิร์ฟเวอร์นี้ต้องใช้ access token วางด้านล่างเพื่อให้ประเมินจากรูปได้')}</span>
            </div>
          )}
          <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); saveToken(); }}>
            <div className="field">
              <label htmlFor="set-token">{t(lang, 'Access token', 'Access token')}</label>
              <input
                id="set-token"
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={token}
                onChange={(e) => { setToken(e.target.value); setTokenSaved(false); }}
                aria-describedby="set-token-hint"
              />
              <div id="set-token-hint" className="field-hint">{t(lang, 'Stored only on this device and sent only to your own server.', 'เก็บไว้ในเครื่องนี้เท่านั้น และส่งไปที่เซิร์ฟเวอร์ของคุณเองเท่านั้น')}</div>
            </div>
            <div className="row">
              <button type="submit" className="btn btn-primary">{t(lang, 'Save token', 'บันทึก token')}</button>
              <span className="text-sm muted" role="status">{tokenSaved ? t(lang, 'Saved.', 'บันทึกแล้ว') : ''}</span>
            </div>
          </form>
        </>
      )}

      <label className="checkbox-row">
        <input type="checkbox" checked={s.aiNoticeAccepted} onChange={(e) => actions.updateSettings({ aiNoticeAccepted: e.target.checked })} />
        <span>{t(lang, 'I understand that meal photos are sent to Google Gemini for analysis', 'ฉันเข้าใจว่ารูปอาหารจะถูกส่งไปให้ Google Gemini วิเคราะห์')}</span>
      </label>

      <div className="banner banner-info">
        <Icon name="info" size={20} />
        <div>
          <div className="banner-title">{t(lang, 'Your photos and privacy', 'รูปภาพและความเป็นส่วนตัว')}</div>
          <p>
            {t(lang,
              'Meal photos are sent to Google Gemini for analysis. They are not stored on this server and not saved in the app unless you choose to. Free-tier Gemini requests may be used by Google to improve its products.',
              'รูปอาหารจะถูกส่งไปให้ Google Gemini วิเคราะห์ ไม่ถูกเก็บไว้ที่เซิร์ฟเวอร์นี้ และไม่ถูกบันทึกในแอป เว้นแต่คุณเลือกเอง คำขอบน Gemini แบบฟรีอาจถูก Google นำไปปรับปรุงผลิตภัณฑ์')}
          </p>
          <p className="mt-2">
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">{t(lang, 'Gemini API terms (opens in a new tab)', 'ข้อกำหนด Gemini API (เปิดในแท็บใหม่)')}</a>
          </p>
        </div>
      </div>
    </section>
  );
}
