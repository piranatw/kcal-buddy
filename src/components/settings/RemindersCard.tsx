import { useEffect, useRef, useState } from 'react';
import type { ReminderSetting } from '../../../shared/types';
import { Icon } from '../ui/Icon';
import { t, useLang } from '../ui/useLang';
import { describeUnsupported, disablePush, enablePush, isPushSubscribed, pushSupport, sendTestPush, syncReminders } from '../../lib/push';
import { useApp } from '../../store/store';
import type { ServerStatus } from './useServerStatus';

const LABEL: Record<ReminderSetting['id'], { en: string; th: string }> = {
  breakfast: { en: 'Breakfast', th: 'มื้อเช้า' },
  lunch: { en: 'Lunch', th: 'มื้อกลางวัน' },
  dinner: { en: 'Dinner', th: 'มื้อเย็น' },
  weight: { en: 'Weigh-in', th: 'ชั่งน้ำหนัก' },
};

type Note = { kind: 'success' | 'info' | 'error'; text: string } | null;

/** Reminder times and iPhone push notifications, with in-app reminders as the always-available fallback. */
export default function RemindersCard({ status }: { status: ServerStatus }) {
  const { data, actions } = useApp();
  const lang = useLang();
  const settings = data.settings;
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const lastSynced = useRef<string | null>(null);

  const support = pushSupport();
  const supported = support.supported;
  const permission = support.supported ? support.permission : null;
  const syncKey = JSON.stringify(settings.reminders) + settings.language;
  const serverPushOff = status.state === 'ok' && !status.data.push.configured;

  // Is this device already subscribed?
  useEffect(() => {
    if (!supported) { setSubscribed(false); return; }
    let live = true;
    // `serviceWorker.ready` never resolves when no worker is registered (e.g. the dev server), so check for one first.
    navigator.serviceWorker.getRegistration()
      .then((reg) => (reg ? isPushSubscribed() : false))
      .catch(() => false)
      .then((s) => { if (live) { setSubscribed(s); if (s) lastSynced.current = syncKey; } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported]);

  // Re-send the times to the server (debounced) whenever they change while subscribed.
  useEffect(() => {
    if (!subscribed || lastSynced.current === syncKey) return;
    const id = window.setTimeout(() => {
      syncReminders(settings)
        .then(() => { lastSynced.current = syncKey; setNote({ kind: 'success', text: t(lang, 'Reminder times updated.', 'อัปเดตเวลาเตือนแล้ว') }); })
        .catch(() => setNote({ kind: 'error', text: t(lang, "Couldn't update reminder times on the server. In-app reminders still work.", 'อัปเดตเวลาเตือนที่เซิร์ฟเวอร์ไม่สำเร็จ แต่การเตือนในแอปยังใช้ได้') }));
    }, 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribed, syncKey]);

  const update = (id: ReminderSetting['id'], patch: Partial<ReminderSetting>) =>
    actions.updateSettings({ reminders: settings.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  async function turnOn() {
    setBusy(true); setNote(null);
    // Make sure a service worker exists so enablePush() does not wait forever (dev server, first visit).
    try { if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('/sw.js'); } catch { /* enablePush reports the problem */ }
    const res = await enablePush(settings);
    setBusy(false);
    if (res.ok) { setSubscribed(true); lastSynced.current = syncKey; setNote({ kind: 'success', text: t(lang, 'Notifications are on. Try the test button to see one.', 'เปิดการแจ้งเตือนแล้ว ลองกดปุ่มทดสอบดูได้เลย') }); }
    else setNote({ kind: 'error', text: res.message });
  }
  async function turnOff() {
    setBusy(true); setNote(null);
    await disablePush();
    setSubscribed(false); setBusy(false);
    setNote({ kind: 'info', text: t(lang, 'iPhone notifications are off. In-app reminders still work while the app is open.', 'ปิดการแจ้งเตือนบน iPhone แล้ว การเตือนในแอปยังใช้ได้ตอนเปิดแอป') });
  }
  async function test() {
    setBusy(true); setNote(null);
    const res = await sendTestPush();
    setBusy(false);
    setNote(res.ok
      ? { kind: 'success', text: t(lang, 'Test sent. It should arrive in a few seconds.', 'ส่งข้อความทดสอบแล้ว น่าจะมาถึงในไม่กี่วินาที') }
      : { kind: 'error', text: res.message ?? t(lang, 'The test did not go through.', 'ส่งทดสอบไม่สำเร็จ') });
  }

  return (
    <section className="card stack settings-section" aria-labelledby="reminders-title" id="reminders">
      <h2 id="reminders-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'Reminders', 'การเตือน')}</h2>
      <p className="text-sm muted">
        {t(lang,
          'Pick the times you would like a gentle nudge. While the app is open you will see a small note on Today. Notifications reach your iPhone even when the app is closed, if you set them up below.',
          'เลือกเวลาที่อยากให้เตือนเบาๆ ตอนเปิดแอปจะมีข้อความเล็กๆ ที่หน้าวันนี้ ส่วนการแจ้งเตือนบน iPhone จะมาถึงแม้ปิดแอป ถ้าตั้งค่าด้านล่าง')}
      </p>

      <ul className="list">
        {settings.reminders.map((r) => {
          const name = t(lang, LABEL[r.id].en, LABEL[r.id].th);
          return (
            <li key={r.id} className="reminder-row">
              <label className="checkbox-row">
                <input type="checkbox" checked={r.enabled} onChange={(e) => update(r.id, { enabled: e.target.checked })} />
                <span>{name}</span>
              </label>
              <input
                type="time"
                value={r.time}
                disabled={!r.enabled}
                onChange={(e) => e.target.value && update(r.id, { time: e.target.value })}
                aria-label={t(lang, `${name} reminder time`, `เวลาเตือน${name}`)}
              />
            </li>
          );
        })}
      </ul>

      <hr />
      <h3>{t(lang, 'iPhone notifications', 'การแจ้งเตือนบน iPhone')}</h3>

      {!support.supported && (
        <div className="banner banner-info">
          <Icon name="info" size={20} />
          <div>
            <div className="banner-title">{t(lang, "Notifications aren't available here yet", 'ยังใช้การแจ้งเตือนที่นี่ไม่ได้')}</div>
            {describeUnsupported(support.reason)}{' '}
            {t(lang, 'In-app reminders will still appear while the app is open.', 'การเตือนในแอปยังแสดงตอนเปิดแอปอยู่')}
          </div>
        </div>
      )}

      {supported && permission === 'denied' && (
        <div className="banner banner-warn">
          <Icon name="info" size={20} />
          <div>
            <div className="banner-title">{t(lang, 'Notifications are blocked', 'การแจ้งเตือนถูกปิดอยู่')}</div>
            {t(lang, 'To turn them on, open iPhone Settings, then Notifications, then Kcal Buddy. Until then, in-app reminders still work.', 'หากต้องการเปิด ไปที่ ตั้งค่า iPhone > การแจ้งเตือน > Kcal Buddy ระหว่างนี้การเตือนในแอปยังใช้ได้')}
          </div>
        </div>
      )}

      {supported && permission !== 'denied' && subscribed && (
        <div className="banner banner-success">
          <Icon name="check" size={20} />
          <div>
            <div className="banner-title">{t(lang, 'iPhone notifications are on', 'เปิดการแจ้งเตือนบน iPhone แล้ว')}</div>
            {t(lang, 'Changes to the times above are sent to the server automatically.', 'เมื่อแก้เวลาด้านบน ระบบจะส่งไปที่เซิร์ฟเวอร์ให้อัตโนมัติ')}
          </div>
        </div>
      )}

      {supported && permission !== 'denied' && subscribed === false && (
        <>
          {serverPushOff && (
            <div className="banner banner-info" id="push-server-off">
              <Icon name="info" size={20} />
              <div>
                <div className="banner-title">{t(lang, 'In-app reminders only for now', 'ตอนนี้มีเฉพาะการเตือนในแอป')}</div>
                {t(lang, "The server doesn't have push keys yet, so background notifications can't be sent. See the README (Reminders) to set them up.", 'เซิร์ฟเวอร์ยังไม่มีคีย์สำหรับ push จึงส่งการแจ้งเตือนเบื้องหลังไม่ได้ ดูวิธีตั้งค่าใน README (Reminders)')}
              </div>
            </div>
          )}
          {status.state === 'error' && (
            <p className="text-sm muted">{t(lang, "I can't reach the server right now, so notifications can't be set up yet.", 'ตอนนี้ติดต่อเซิร์ฟเวอร์ไม่ได้ จึงยังตั้งการแจ้งเตือนไม่ได้')}</p>
          )}
          <p className="text-sm muted">
            {t(lang, 'Needs iOS 16.4 or later, the app added to your Home Screen, and a secure (HTTPS) address.', 'ต้องใช้ iOS 16.4 ขึ้นไป เพิ่มแอปไว้ที่หน้าจอโฮม และใช้ที่อยู่แบบปลอดภัย (HTTPS)')}
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={turnOn} disabled={busy || serverPushOff} aria-describedby={serverPushOff ? 'push-server-off' : undefined}>
            <Icon name="bell" size={20} />
            {t(lang, 'Turn on iPhone notifications', 'เปิดการแจ้งเตือนบน iPhone')}
          </button>
        </>
      )}

      {supported && subscribed && (
        <div className="row row-wrap">
          <button type="button" className="btn btn-secondary grow" onClick={test} disabled={busy}>
            {t(lang, 'Send test notification', 'ส่งการแจ้งเตือนทดสอบ')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={turnOff} disabled={busy}>
            {t(lang, 'Turn off', 'ปิด')}
          </button>
        </div>
      )}

      <div role="status" aria-live="polite">
        {busy && <p className="text-sm muted">{t(lang, 'Working on it...', 'กำลังดำเนินการ...')}</p>}
        {note && (
          <div className={`banner banner-${note.kind === 'error' ? 'warn' : note.kind === 'success' ? 'success' : 'info'}`}>
            <Icon name={note.kind === 'success' ? 'check' : 'info'} size={20} />
            <span>{note.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}
