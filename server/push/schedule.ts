// Pure scheduling logic for push reminders (no I/O) so it can be unit tested.
import type { PushReminder } from '../../shared/api';

export type ReminderId = PushReminder['id'];
export const GRACE_MINUTES = 10;

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface LocalParts {
  /** "YYYY-MM-DD" in the time zone. */
  date: string;
  /** Minutes since local midnight. */
  minutes: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Current local date and minutes-since-midnight for an IANA time zone. */
export function localParts(at: Date, timeZone: string): LocalParts {
  const parts: Record<string, string> = {};
  for (const p of formatterFor(timeZone).formatToParts(at)) parts[p.type] = p.value;
  const hour = Number(parts.hour) % 24; // some runtimes emit "24" at midnight
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: hour * 60 + Number(parts.minute) };
}

/** "HH:mm" -> minutes since midnight, or null if malformed. */
export function parseHHmm(s: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export interface SchedulableSubscriber {
  timeZone: string;
  reminders: PushReminder[];
  /** reminder id -> local "YYYY-MM-DD" of the occurrence last sent. */
  lastSent: Partial<Record<ReminderId, string>>;
}

export interface DueReminder {
  id: ReminderId;
  /** Local date of the occurrence (the key to store in lastSent). */
  date: string;
}

/**
 * Reminders that should fire right now: enabled, at/after their local time, still within the grace window
 * (so a server restart does not replay old reminders), and not already sent for that local day.
 */
export function dueReminders(sub: SchedulableSubscriber, now: Date, graceMinutes = GRACE_MINUTES): DueReminder[] {
  if (!isValidTimeZone(sub.timeZone)) return [];
  const local = localParts(now, sub.timeZone);
  const due: DueReminder[] = [];
  for (const r of sub.reminders) {
    if (!r.enabled) continue;
    const at = parseHHmm(r.time);
    if (at === null) continue;
    const elapsed = (local.minutes - at + 1440) % 1440; // minutes since the reminder time (wraps past midnight)
    if (elapsed > graceMinutes) continue;
    const date = elapsed <= local.minutes ? local.date : localParts(new Date(now.getTime() - elapsed * 60_000), sub.timeZone).date;
    if (sub.lastSent[r.id] === date) continue;
    due.push({ id: r.id, date });
  }
  return due;
}

export interface NotificationPayload {
  title: string;
  body: string;
  tag: string;
  url: '/' | '/add' | '/weight';
}

const COPY: Record<ReminderId | 'test', Record<'en' | 'th', { title: string; body: string }> & { url: NotificationPayload['url'] }> = {
  breakfast: {
    url: '/add',
    en: { title: 'Good morning!', body: 'Whenever you are ready, a quick photo of breakfast is all it takes.' },
    th: { title: 'อรุณสวัสดิ์!', body: 'พร้อมเมื่อไหร่ ถ่ายรูปมื้อเช้าสักรูปก็บันทึกได้แล้วนะ' },
  },
  lunch: {
    url: '/add',
    en: { title: 'Lunch time?', body: 'Snap your lunch when you get a moment. No rush!' },
    th: { title: 'ได้เวลามื้อกลางวันแล้ว', body: 'ถ่ายรูปมื้อกลางวันไว้ตอนว่างได้เลย ไม่ต้องรีบนะ' },
  },
  dinner: {
    url: '/add',
    en: { title: 'Dinner check-in', body: 'Want to log dinner? A quick photo works great.' },
    th: { title: 'มื้อเย็นแล้ว', body: 'อยากบันทึกมื้อเย็นไหม ถ่ายรูปไว้สักรูปก็พอ' },
  },
  weight: {
    url: '/weight',
    en: { title: 'Weight check-in', body: 'If you like, add today\'s weight. Trends over weeks matter most.' },
    th: { title: 'บันทึกน้ำหนัก', body: 'ถ้าสะดวก บันทึกน้ำหนักวันนี้ไว้ได้เลยนะ ดูแนวโน้มระยะยาวสำคัญที่สุด' },
  },
  test: {
    url: '/',
    en: { title: 'Kcal Buddy', body: 'Reminders are working. Shin-chan says hi!' },
    th: { title: 'Kcal Buddy', body: 'การแจ้งเตือนใช้งานได้แล้ว ชินจังมาทักทายนะ' },
  },
};

export function buildNotification(id: ReminderId | 'test', language: 'en' | 'th' = 'en'): NotificationPayload {
  const c = COPY[id];
  const t = c[language] ?? c.en;
  return { title: t.title, body: t.body, tag: `kcal-${id}`, url: c.url };
}
