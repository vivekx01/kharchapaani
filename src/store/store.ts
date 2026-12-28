import { readState } from '../core/backup';
import { emptyState } from '../core/demo';
import type { AppState } from '../core/types';
import type { StoredRecord } from './native';

export interface Backend {
  load(): Promise<StoredRecord[]>;
  apply(puts: StoredRecord[], deletes: Omit<StoredRecord, 'json'>[]): Promise<void>;
}

const LISTS = ['accounts', 'transactions', 'emis', 'review'] as const;
const keyOf = (collection: string, id: string) => `${collection}\n${id}`;

export function toRecords(state: AppState): Map<string, StoredRecord> {
  const out = new Map<string, StoredRecord>();
  const put = (collection: string, id: string, value: unknown) =>
    out.set(keyOf(collection, id), { collection, id, json: JSON.stringify(value) });
  const { onboarded, demoMode, profile } = state;
  put('meta', 'app', { onboarded, demoMode, profile });
  for (const list of LISTS) state[list].forEach((item) => put(list, item.id, item));
  for (const s of state.seen) put('seen', s, 1);
  return out;
}

export function fromRecords(records: StoredRecord[]): AppState {
  if (!records.length) return emptyState();
  const raw: Record<string, unknown[]> = { accounts: [], transactions: [], emis: [], review: [], seen: [] };
  let meta: object = {};
  for (const r of records) {
    if (r.collection === 'meta') meta = JSON.parse(r.json) as object;
    else if (r.collection === 'seen') raw.seen!.push(r.id);
    else raw[r.collection]?.push(JSON.parse(r.json));
  }
  const byAge = (key: string) => (a: unknown, b: unknown) =>
    Number((a as Record<string, unknown>)[key]) - Number((b as Record<string, unknown>)[key]);
  raw.accounts!.sort(byAge('openedAt'));
  raw.emis!.sort(byAge('createdAt'));
  raw.transactions!.sort(byAge('createdAt'));
  raw.review!.sort(byAge('createdAt'));
  return readState({ ...raw, ...meta });
}

/** Saves only what changed since the last successful write, one write at a time. */
export class Store {
  private saved = new Map<string, StoredRecord>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly backend: Backend) {}

  async load(): Promise<AppState> {
    const records = await this.backend.load();
    this.saved = new Map(records.map((r) => [keyOf(r.collection, r.id), r]));
    return fromRecords(records);
  }

  save(state: AppState): Promise<void> {
    const next = toRecords(state);
    const run = this.queue.then(async () => {
      const puts = [...next].filter(([k, r]) => this.saved.get(k)?.json !== r.json).map(([, r]) => r);
      const deletes = [...this.saved]
        .filter(([k]) => !next.has(k))
        .map(([, { collection, id }]) => ({ collection, id }));
      if (puts.length || deletes.length) await this.backend.apply(puts, deletes);
      this.saved = next;
    });
    // A failed write must not block later ones; they will include its changes.
    this.queue = run.catch(() => undefined);
    return run;
  }
}

/** Browser storage, for development and the web preview. */
export function webBackend(storage: Storage, key = 'kharchapaani'): Backend {
  const read = () => JSON.parse(storage.getItem(key) ?? '[]') as StoredRecord[];
  return {
    load: async () => read(),
    apply: async (puts, deletes) => {
      const all = new Map(read().map((r) => [keyOf(r.collection, r.id), r]));
      for (const d of deletes) all.delete(keyOf(d.collection, d.id));
      for (const p of puts) all.set(keyOf(p.collection, p.id), p);
      storage.setItem(key, JSON.stringify([...all.values()]));
    },
  };
}
