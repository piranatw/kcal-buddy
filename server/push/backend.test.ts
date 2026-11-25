import { describe, expect, it, vi } from 'vitest';
import { PushStore, UpstashBackend, FileBackend, createBackendFromEnv } from './store';

const entry = {
  subscription: { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'p', auth: 'a' } },
  reminders: [{ id: 'breakfast' as const, enabled: true, time: '08:00' }],
  timeZone: 'Asia/Bangkok',
  language: 'en' as const,
};

/** Fake Upstash REST endpoint backed by a Map. */
function fakeUpstash(opts: { failReads?: boolean } = {}) {
  const kv = new Map<string, string>();
  const calls: string[][] = [];
  const fetchFn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const args = JSON.parse(String(init?.body)) as string[];
    calls.push(args);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer TOKEN');
    if (opts.failReads && args[0] === 'GET') return new Response('boom', { status: 503 });
    if (args[0] === 'GET') return Response.json({ result: kv.get(args[1]) ?? null });
    if (args[0] === 'SET') { kv.set(args[1], args[2]); return Response.json({ result: 'OK' }); }
    return Response.json({ error: 'unknown command' }, { status: 400 });
  }) as unknown as typeof fetch;
  return { kv, calls, fetchFn };
}

describe('UpstashBackend + PushStore', () => {
  it('persists subscriptions to the hosted store and reloads them after a "restart"', async () => {
    const f = fakeUpstash();
    const a = new PushStore(new UpstashBackend('https://x.upstash.io', 'TOKEN', 'k', f.fetchFn));
    await a.load();
    expect(await a.upsert(entry)).toBe(true);
    await a.markSent(entry.subscription.endpoint, 'breakfast', '2026-03-10');

    // fresh process, same remote store
    const b = new PushStore(new UpstashBackend('https://x.upstash.io', 'TOKEN', 'k', f.fetchFn));
    await b.load();
    expect(b.size).toBe(1);
    expect(b.get(entry.subscription.endpoint)?.lastSent.breakfast).toBe('2026-03-10');
    // only the allowed fields are stored remotely
    const saved = JSON.parse(f.kv.get('k')!);
    expect(Object.keys(saved.subscriptions[0]).sort()).toEqual(['language', 'lastSent', 'reminders', 'subscription', 'timeZone']);
  });

  it('an outage while loading throws and never overwrites existing remote data', async () => {
    const f = fakeUpstash();
    f.kv.set('k', JSON.stringify({ version: 1, subscriptions: [{ ...entry, lastSent: {} }] }));
    const down = fakeUpstash({ failReads: true });
    const s = new PushStore(new UpstashBackend('https://x.upstash.io', 'TOKEN', 'k', down.fetchFn));
    await expect(s.load()).rejects.toThrow(/Upstash/);
    await expect(s.upsert(entry)).rejects.toThrow(/load\(\) must succeed/);
    expect(down.calls.some((c) => c[0] === 'SET')).toBe(false); // nothing was written during the outage
    expect(f.kv.get('k')).toContain('push.example.com'); // healthy data untouched
  });

  it('createBackendFromEnv picks Upstash only when both vars are set', () => {
    expect(createBackendFromEnv({} as NodeJS.ProcessEnv)).toBeInstanceOf(FileBackend);
    expect(createBackendFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x' } as NodeJS.ProcessEnv)).toBeInstanceOf(FileBackend);
    expect(createBackendFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' } as NodeJS.ProcessEnv)).toBeInstanceOf(UpstashBackend);
  });
});
