import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../errors';
import { PushService, parseSubscribeRequest, readVapidConfig, type PushSender } from './service';
import { PushStore } from './store';

const VAPID = { publicKey: 'pub', privateKey: 'priv', subject: 'mailto:a@b.co' };
const subReq = {
  subscription: { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'p', auth: 'a' } },
  timeZone: 'Asia/Bangkok',
  reminders: [{ id: 'breakfast' as const, enabled: true, time: '08:00' }],
  language: 'th' as const,
};

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'kcal-push-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('PushService', () => {
  it('is not configured without VAPID and never crashes', async () => {
    const svc = new PushService({ store: new PushStore(path.join(dir, 's.json')), vapid: null });
    expect(svc.configured).toBe(false);
    expect(() => svc.assertConfigured()).toThrow(AppError);
    expect(await svc.tick()).toBe(0);
    svc.start();
    svc.stop();
  });

  it('reads VAPID config from env and requires a valid subject', () => {
    expect(readVapidConfig({ VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'mailto:x@y.z' } as NodeJS.ProcessEnv)).toEqual({ publicKey: 'a', privateKey: 'b', subject: 'mailto:x@y.z' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readVapidConfig({ VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'nope' } as NodeJS.ProcessEnv)).toBeNull();
    expect(readVapidConfig({} as NodeJS.ProcessEnv)).toBeNull();
  });

  it('persists only the allowed fields, atomically, and sends due reminders once', async () => {
    const file = path.join(dir, 'nested', 's.json');
    const sender = vi.fn<PushSender>(async () => {});
    const svc = new PushService({ store: new PushStore(file), vapid: VAPID, sender });
    await svc.subscribe(parseSubscribeRequest(subReq));

    const saved = JSON.parse(await readFile(file, 'utf8'));
    expect(Object.keys(saved.subscriptions[0]).sort()).toEqual(['language', 'lastSent', 'reminders', 'subscription', 'timeZone']);

    const t = new Date('2026-03-10T01:01:00Z'); // 08:01 Bangkok
    expect(await svc.tick(t)).toBe(1);
    expect(await svc.tick(new Date('2026-03-10T01:02:00Z'))).toBe(0);
    expect(sender).toHaveBeenCalledTimes(1);
    const payload = sender.mock.calls[0][1];
    expect(payload).toMatchObject({ tag: 'kcal-breakfast', url: '/add' });
    expect(payload.title).toMatch(/[ก-๙]/); // Thai
    expect(JSON.parse(await readFile(file, 'utf8')).subscriptions[0].lastSent.breakfast).toBe('2026-03-10');

    // survives a restart: lastSent reloaded, no duplicate
    const svc2 = new PushService({ store: new PushStore(file), vapid: VAPID, sender });
    expect(await svc2.tick(new Date('2026-03-10T01:03:00Z'))).toBe(0);
  });

  it('removes subscriptions that the push service reports gone (410)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sender: PushSender = async () => {
      throw Object.assign(new Error('gone'), { statusCode: 410 });
    };
    const svc = new PushService({ store: new PushStore(path.join(dir, 's.json')), vapid: VAPID, sender });
    await svc.subscribe(parseSubscribeRequest(subReq));
    expect(await svc.tick(new Date('2026-03-10T01:01:00Z'))).toBe(0);
    expect(svc.store.size).toBe(0);
  });

  it('sendTest requires an existing subscription', async () => {
    const svc = new PushService({ store: new PushStore(path.join(dir, 's.json')), vapid: VAPID, sender: async () => {} });
    await expect(svc.sendTest('https://push.example.com/none')).rejects.toMatchObject({ code: 'bad_request' });
    await svc.subscribe(parseSubscribeRequest(subReq));
    await expect(svc.sendTest(subReq.subscription.endpoint)).resolves.toBeUndefined();
  });

  it('rejects invalid subscribe bodies', () => {
    expect(() => parseSubscribeRequest({ ...subReq, timeZone: 'Nope/Zone' })).toThrow(AppError);
    expect(() => parseSubscribeRequest({ ...subReq, subscription: { ...subReq.subscription, endpoint: 'http://insecure' } })).toThrow(AppError);
    expect(() => parseSubscribeRequest({ ...subReq, reminders: [{ id: 'x', enabled: true, time: '08:00' }] })).toThrow(AppError);
    expect(() => parseSubscribeRequest({ ...subReq, reminders: [{ id: 'lunch', enabled: true, time: '25:00' }] })).toThrow(AppError);
  });
});
