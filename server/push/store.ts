import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PushReminder } from '../../shared/api';
import type { ReminderId } from './schedule';

/** The ONLY data persisted: no meals, weights or profile. */
export interface StoredSubscription {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string }; expirationTime?: number | null };
  reminders: PushReminder[];
  timeZone: string;
  language: 'en' | 'th';
  lastSent: Partial<Record<ReminderId, string>>;
}

interface FileShape {
  version: 1;
  subscriptions: StoredSubscription[];
}

export const MAX_SUBSCRIPTIONS = 100;

export function defaultStorePath(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'push-subscriptions.json');
}

/** Where the JSON blob lives. `read` returns null when nothing has been saved yet and THROWS on real I/O or network errors
 *  (so a transient outage can never be mistaken for "no subscriptions" and overwrite good data). */
export interface StoreBackend {
  readonly kind: 'file' | 'upstash';
  read(): Promise<string | null>;
  write(json: string): Promise<void>;
}

/** Local JSON file with atomic (temp + rename) writes. Fine on your own machine/VPS; lost on hosts with ephemeral disks. */
export class FileBackend implements StoreBackend {
  readonly kind = 'file' as const;
  constructor(private readonly file: string = defaultStorePath()) {}
  async read(): Promise<string | null> {
    try {
      return await readFile(this.file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  async write(json: string): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, json, { mode: 0o600 });
    await rename(tmp, this.file);
  }
}

/** Upstash Redis over its REST API (plain fetch, no SDK). Free tier is enough for a personal subscription list.
 *  Survives restarts/redeploys of an ephemeral free host. Stores one small JSON value under `key`. */
export class UpstashBackend implements StoreBackend {
  readonly kind = 'upstash' as const;
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly key: string = 'kcal-buddy:push',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}
  private async cmd(args: string[]): Promise<unknown> {
    const res = await this.fetchFn(this.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    if (!res.ok || !body || body.error) throw new Error(`Upstash request failed (HTTP ${res.status})`);
    return body.result;
  }
  async read(): Promise<string | null> {
    const r = await this.cmd(['GET', this.key]);
    return typeof r === 'string' ? r : null;
  }
  async write(json: string): Promise<void> {
    await this.cmd(['SET', this.key, json]);
  }
}

/** UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (the names Upstash shows in its console) select the hosted store;
 *  otherwise the local JSON file is used. */
export function createBackendFromEnv(env: NodeJS.ProcessEnv = process.env): StoreBackend {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) return new UpstashBackend(url, token);
  return new FileBackend();
}

/** Subscription store: in-memory map, persisted through a StoreBackend. Writes are serialized. */
export class PushStore {
  private subs = new Map<string, StoredSubscription>();
  private loaded = false;
  private writeChain: Promise<void> = Promise.resolve();

  private readonly backend: StoreBackend;

  /** Pass a file path (tests / default), or a StoreBackend. */
  constructor(fileOrBackend: string | StoreBackend = defaultStorePath()) {
    this.backend = typeof fileOrBackend === 'string' ? new FileBackend(fileOrBackend) : fileOrBackend;
  }

  get backendKind(): StoreBackend['kind'] {
    return this.backend.kind;
  }

  /** Loads once. Throws if the backend is unreachable (callers retry later); never starts "empty" because of an outage. */
  async load(): Promise<void> {
    if (this.loaded) return;
    const raw = await this.backend.read();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as FileShape;
        for (const s of parsed.subscriptions ?? []) {
          if (s?.subscription?.endpoint) this.subs.set(s.subscription.endpoint, { ...s, lastSent: s.lastSent ?? {} });
        }
      } catch {
        console.warn('[push] subscription store is corrupt; starting empty');
      }
    }
    this.loaded = true;
  }

  list(): StoredSubscription[] {
    return [...this.subs.values()];
  }

  get(endpoint: string): StoredSubscription | undefined {
    return this.subs.get(endpoint);
  }

  get size(): number {
    return this.subs.size;
  }

  /** Insert or replace by endpoint, keeping any existing lastSent. Returns false if the cap is reached. */
  async upsert(entry: Omit<StoredSubscription, 'lastSent'>): Promise<boolean> {
    this.assertLoaded();
    const prev = this.subs.get(entry.subscription.endpoint);
    if (!prev && this.subs.size >= MAX_SUBSCRIPTIONS) return false;
    this.subs.set(entry.subscription.endpoint, { ...entry, lastSent: prev?.lastSent ?? {} });
    await this.persist();
    return true;
  }

  async remove(endpoint: string): Promise<boolean> {
    this.assertLoaded();
    const had = this.subs.delete(endpoint);
    if (had) await this.persist();
    return had;
  }

  async markSent(endpoint: string, id: ReminderId, date: string): Promise<void> {
    this.assertLoaded();
    const s = this.subs.get(endpoint);
    if (!s) return;
    s.lastSent[id] = date;
    await this.persist();
  }

  /** Writing before a successful load() could replace real stored data with an empty list (e.g. after a network outage). */
  private assertLoaded(): void {
    if (!this.loaded) throw new Error('PushStore.load() must succeed before writing');
  }

  private persist(): Promise<void> {
    const run = async () => {
      const data: FileShape = { version: 1, subscriptions: this.list() };
      await this.backend.write(JSON.stringify(data));
    };
    this.writeChain = this.writeChain.then(run, run);
    return this.writeChain;
  }
}
