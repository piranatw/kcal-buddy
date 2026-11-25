import { describe, expect, it } from 'vitest';
import { buildNotification, dueReminders, isValidTimeZone, localParts, parseHHmm, type SchedulableSubscriber } from './schedule';

const sub = (over: Partial<SchedulableSubscriber> = {}): SchedulableSubscriber => ({
  timeZone: 'Asia/Bangkok',
  reminders: [{ id: 'breakfast', enabled: true, time: '08:00' }],
  lastSent: {},
  ...over,
});

describe('time zone math', () => {
  it('computes local date/minutes for several zones', () => {
    const t = new Date('2026-03-10T17:30:00Z');
    expect(localParts(t, 'Asia/Bangkok')).toEqual({ date: '2026-03-11', minutes: 30 }); // 00:30 next day (UTC+7)
    expect(localParts(t, 'UTC')).toEqual({ date: '2026-03-10', minutes: 17 * 60 + 30 });
    expect(localParts(t, 'America/New_York')).toEqual({ date: '2026-03-10', minutes: 13 * 60 + 30 }); // EDT, UTC-4
    expect(localParts(new Date('2026-03-10T00:00:00Z'), 'UTC').minutes).toBe(0); // never 24:00
  });
  it('validates zones and times', () => {
    expect(isValidTimeZone('Asia/Bangkok')).toBe(true);
    expect(isValidTimeZone('Mars/Base')).toBe(false);
    expect(isValidTimeZone(5)).toBe(false);
    expect(parseHHmm('08:05')).toBe(485);
    expect(parseHHmm('24:00')).toBeNull();
    expect(parseHHmm('8:00')).toBeNull();
  });
});

describe('dueReminders', () => {
  it('fires at/after the local time within the grace window', () => {
    // 08:00 Bangkok = 01:00Z
    expect(dueReminders(sub(), new Date('2026-03-10T00:59:00Z'))).toEqual([]);
    expect(dueReminders(sub(), new Date('2026-03-10T01:00:00Z'))).toEqual([{ id: 'breakfast', date: '2026-03-10' }]);
    expect(dueReminders(sub(), new Date('2026-03-10T01:10:00Z'))).toHaveLength(1);
    expect(dueReminders(sub(), new Date('2026-03-10T01:11:00Z'))).toEqual([]); // restart after grace: no replay
  });

  it('fires once per local day', () => {
    const s = sub({ lastSent: { breakfast: '2026-03-10' } });
    expect(dueReminders(s, new Date('2026-03-10T01:05:00Z'))).toEqual([]);
    // next local day fires again
    expect(dueReminders(s, new Date('2026-03-11T01:05:00Z'))).toEqual([{ id: 'breakfast', date: '2026-03-11' }]);
  });

  it('respects the subscriber time zone, not the server zone', () => {
    const ny = sub({ timeZone: 'America/New_York' }); // 08:00 EDT = 12:00Z
    expect(dueReminders(ny, new Date('2026-03-10T01:00:00Z'))).toEqual([]);
    expect(dueReminders(ny, new Date('2026-03-10T12:02:00Z'))).toEqual([{ id: 'breakfast', date: '2026-03-10' }]);
  });

  it('skips disabled / malformed reminders and bad time zones', () => {
    const s = sub({
      reminders: [
        { id: 'breakfast', enabled: false, time: '08:00' },
        { id: 'lunch', enabled: true, time: 'noon' },
        { id: 'dinner', enabled: true, time: '08:00' },
      ],
    });
    expect(dueReminders(s, new Date('2026-03-10T01:00:00Z')).map((d) => d.id)).toEqual(['dinner']);
    expect(dueReminders(sub({ timeZone: 'Nope/Zone' }), new Date('2026-03-10T01:00:00Z'))).toEqual([]);
  });

  it('handles the grace window crossing local midnight', () => {
    const s = sub({ reminders: [{ id: 'dinner', enabled: true, time: '23:58' }] });
    // 00:03 Bangkok on the 11th = 17:03Z on the 10th; occurrence belongs to the 10th
    expect(dueReminders(s, new Date('2026-03-10T17:03:00Z'))).toEqual([{ id: 'dinner', date: '2026-03-10' }]);
    expect(dueReminders({ ...s, lastSent: { dinner: '2026-03-10' } }, new Date('2026-03-10T17:03:00Z'))).toEqual([]);
  });
});

describe('notifications', () => {
  it('builds supportive EN/TH payloads with allowed urls', () => {
    for (const id of ['breakfast', 'lunch', 'dinner', 'weight', 'test'] as const) {
      for (const lang of ['en', 'th'] as const) {
        const n = buildNotification(id, lang);
        expect(n.title && n.body && n.tag).toBeTruthy();
        expect(['/', '/add', '/weight']).toContain(n.url);
        expect(n.body).not.toMatch(/\d+\s*(kcal|kg)/i);
      }
    }
    expect(buildNotification('weight').url).toBe('/weight');
    expect(buildNotification('lunch', 'th').title).toMatch(/[ก-๙]/);
  });
});
