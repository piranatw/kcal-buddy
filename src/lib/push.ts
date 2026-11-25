import type { PushSubscribeRequest } from '../../shared/api';
import type { Settings } from '../../shared/types';
import { api } from './api';

/**
 * Web Push client. iOS only supports push for PWAs added to the Home Screen (iOS/iPadOS 16.4+), over HTTPS,
 * and only after a user gesture grants permission. Everything here degrades to a descriptive status instead of throwing.
 */
export type PushSupport =
  | { supported: true; standalone: boolean; permission: NotificationPermission }
  | { supported: false; reason: 'no-service-worker' | 'no-push' | 'needs-home-screen' | 'insecure-context' };

export function isStandalone(): boolean {
  return (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
}
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function pushSupport(): PushSupport {
  if (!window.isSecureContext) return { supported: false, reason: 'insecure-context' };
  if (!('serviceWorker' in navigator)) return { supported: false, reason: 'no-service-worker' };
  if (isIOS() && !isStandalone()) return { supported: false, reason: 'needs-home-screen' };
  if (!('PushManager' in window) || !('Notification' in window)) return { supported: false, reason: 'no-push' };
  return { supported: true, standalone: isStandalone(), permission: Notification.permission };
}

export function describeUnsupported(reason: Extract<PushSupport, { supported: false }>['reason']): string {
  switch (reason) {
    case 'needs-home-screen': return 'On iPhone, reminders work after you add this app to your Home Screen (Share → Add to Home Screen) and open it from there. Needs iOS 16.4 or later.';
    case 'insecure-context': return 'Reminders need the app to be opened over HTTPS (see the README).';
    case 'no-service-worker': return 'This browser can\'t run background reminders.';
    case 'no-push': return 'This browser doesn\'t support push notifications.';
  }
}

function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
}

/** Ask permission (must be called from a tap), subscribe, and sync reminder times to the server. */
export async function enablePush(settings: Settings): Promise<{ ok: true } | { ok: false; message: string }> {
  const s = pushSupport();
  if (!s.supported) return { ok: false, message: describeUnsupported(s.reason) };
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return { ok: false, message: 'Notifications are off for this app. You can turn them on in iOS Settings → Notifications → Kcal Buddy.' };
    const { publicKey } = await api.get<{ ok: true; publicKey: string }>('/api/push/public-key');
    const reg = await navigator.serviceWorker.ready.catch(registration);
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
    await syncReminders(settings, sub);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, message: e?.code === 'push_not_configured' ? 'The server has no push keys yet (see README → Reminders). In-app reminders still work.' : (e?.message ?? 'Could not turn on reminders.') };
  }
}

/** Re-send reminder times (call whenever reminder settings change and push is enabled). */
export async function syncReminders(settings: Settings, existing?: PushSubscription | null) {
  const reg = await navigator.serviceWorker.ready;
  const sub = existing ?? (await reg.pushManager.getSubscription());
  if (!sub) return;
  const json = sub.toJSON() as PushSubscribeRequest['subscription'];
  await api.post('/api/push/subscribe', {
    subscription: json,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reminders: settings.reminders,
    language: settings.language,
  } satisfies PushSubscribeRequest);
}

/** `serviceWorker.ready` never resolves when no worker is registered (e.g. `vite dev`), so look the registration up first. */
async function activeRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) return undefined;
  return Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((r) => setTimeout(() => r(undefined), 3000))]);
}

export async function disablePush() {
  try {
    const reg = await activeRegistration();
    if (!reg) return;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await api.post('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  } catch { /* ignore */ }
}

export async function isPushSubscribed(): Promise<boolean> {
  try { return !!(await (await activeRegistration())?.pushManager.getSubscription()); } catch { return false; }
}

export async function sendTestPush(): Promise<{ ok: boolean; message?: string }> {
  try {
    const sub = await (await activeRegistration())?.pushManager.getSubscription();
    if (!sub) return { ok: false, message: 'Turn on reminders first.' };
    await api.post('/api/push/test', { endpoint: sub.endpoint });
    return { ok: true };
  } catch (e: any) { return { ok: false, message: e?.message ?? 'Test failed.' }; }
}
