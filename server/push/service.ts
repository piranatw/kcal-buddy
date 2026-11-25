import * as webpush from 'web-push';
import { z } from 'zod';
import type { PushSubscribeRequest } from '../../shared/api';
import { AppError } from '../errors';
import { buildNotification, dueReminders, isValidTimeZone, type NotificationPayload, type ReminderId } from './schedule';
import { PushStore, createBackendFromEnv, type StoredSubscription } from './store';

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function readVapidConfig(env: NodeJS.ProcessEnv = process.env): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey) return null;
  if (!subject || !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/.test(subject)) {
    console.warn('[push] VAPID keys are set but VAPID_SUBJECT is missing or invalid (use mailto:you@example.com or an https URL). Push disabled.');
    return null;
  }
  return { publicKey, privateKey, subject };
}

export type PushSender = (sub: StoredSubscription['subscription'], payload: NotificationPayload, vapid: VapidConfig) => Promise<void>;

/** Default sender: web-push. Errors carry `statusCode` (404/410 mean the subscription is gone). */
export const webPushSender: PushSender = async (sub, payload, vapid) => {
  await webpush.sendNotification(sub as webpush.PushSubscription, JSON.stringify(payload), {
    TTL: 60 * 60,
    urgency: 'normal',
    vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
  });
};

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().max(2000).refine((u) => /^https:\/\/[^\s]+$/.test(u), 'endpoint must be an https URL'),
    keys: z.object({ p256dh: z.string().min(1).max(300), auth: z.string().min(1).max(100) }),
    expirationTime: z.number().nullish(),
  }),
  timeZone: z.string().refine(isValidTimeZone, 'invalid IANA time zone'),
  reminders: z
    .array(
      z.object({
        id: z.enum(['breakfast', 'lunch', 'dinner', 'weight']),
        enabled: z.boolean(),
        time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm'),
      }),
    )
    .max(8),
  language: z.enum(['en', 'th']).optional(),
});

const endpointSchema = z.object({ endpoint: z.string().min(1).max(2000) });

export function parseSubscribeRequest(body: unknown): PushSubscribeRequest {
  const r = subscribeSchema.safeParse(body);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new AppError('bad_request', `Invalid subscription: ${i?.path.join('.') || 'body'} ${i?.message ?? ''}`.trim());
  }
  return r.data;
}

export function parseEndpointRequest(body: unknown): string {
  const r = endpointSchema.safeParse(body);
  if (!r.success) throw new AppError('bad_request', 'endpoint is required');
  return r.data.endpoint;
}

export interface PushServiceOptions {
  store?: PushStore;
  vapid?: VapidConfig | null;
  sender?: PushSender;
  intervalMs?: number;
}

export class PushService {
  readonly store: PushStore;
  private readonly vapid: VapidConfig | null;
  private readonly sender: PushSender;
  private readonly intervalMs: number;
  private timer: NodeJS.Timeout | undefined;
  private ticking = false;

  constructor(opts: PushServiceOptions = {}) {
    this.store = opts.store ?? new PushStore(createBackendFromEnv());
    this.vapid = opts.vapid === undefined ? readVapidConfig() : opts.vapid;
    this.sender = opts.sender ?? webPushSender;
    this.intervalMs = opts.intervalMs ?? 30_000;
  }

  get configured(): boolean {
    return this.vapid !== null;
  }

  get publicKey(): string | undefined {
    return this.vapid?.publicKey;
  }

  /** Throws push_not_configured (503) unless VAPID is set up. */
  assertConfigured(): VapidConfig {
    if (!this.vapid) throw new AppError('push_not_configured', 'Push reminders are not configured on the server (missing VAPID keys).');
    return this.vapid;
  }

  async subscribe(req: PushSubscribeRequest): Promise<void> {
    this.assertConfigured();
    await this.store.load();
    const ok = await this.store.upsert({
      subscription: {
        endpoint: req.subscription.endpoint,
        keys: { p256dh: req.subscription.keys.p256dh, auth: req.subscription.keys.auth },
        expirationTime: req.subscription.expirationTime ?? null,
      },
      reminders: req.reminders.map((r) => ({ id: r.id, enabled: r.enabled, time: r.time })),
      timeZone: req.timeZone,
      language: req.language ?? 'en',
    });
    if (!ok) throw new AppError('bad_request', 'Too many push subscriptions are registered on this server');
  }

  async unsubscribe(endpoint: string): Promise<void> {
    await this.store.load();
    await this.store.remove(endpoint);
  }

  async sendTest(endpoint: string): Promise<void> {
    const vapid = this.assertConfigured();
    await this.store.load();
    const sub = this.store.get(endpoint);
    if (!sub) throw new AppError('bad_request', 'This device is not subscribed. Enable reminders first.', { status: 404 });
    try {
      await this.sender(sub.subscription, buildNotification('test', sub.language), vapid);
    } catch (e) {
      await this.handleSendError(sub, e);
      throw new AppError('provider_unavailable', 'The push service could not deliver the test notification.');
    }
  }

  /** One scheduler pass. Exposed for tests; `now` is injectable. */
  async tick(now: Date = new Date()): Promise<number> {
    const vapid = this.vapid;
    if (!vapid || this.ticking) return 0;
    this.ticking = true;
    let sent = 0;
    try {
      await this.store.load();
      for (const sub of this.store.list()) {
        for (const due of dueReminders(sub, now)) {
          try {
            await this.sender(sub.subscription, buildNotification(due.id as ReminderId, sub.language), vapid);
            await this.store.markSent(sub.subscription.endpoint, due.id, due.date);
            sent++;
          } catch (e) {
            const gone = await this.handleSendError(sub, e);
            if (gone) break;
          }
        }
      }
    } finally {
      this.ticking = false;
    }
    return sent;
  }

  /** Removes the subscription on 404/410. Returns true if it was removed. Never logs endpoints or payloads. */
  private async handleSendError(sub: StoredSubscription, e: unknown): Promise<boolean> {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) {
      await this.store.remove(sub.subscription.endpoint);
      return true;
    }
    console.warn(`[push] send failed${status ? ` (HTTP ${status})` : ''}`);
    return false;
  }

  start(): void {
    if (!this.vapid || this.timer) return;
    this.timer = setInterval(() => void this.tick().catch(() => console.warn('[push] scheduler tick failed')), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
