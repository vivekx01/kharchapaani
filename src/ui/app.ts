import { toISO } from '../core/dates';
import { emptyState } from '../core/demo';
import { ingestSms, type IngestResult } from '../core/ingest';
import type { AppState } from '../core/types';
import { isNative, Native, type QueuedSms } from '../store/native';
import type { Store } from '../store/store';
import { dropUndo, toast } from './effects';
import { closeSheet } from './sheet';

export type Page = 'home' | 'expenses' | 'banks' | 'emis' | 'gullak';

/** Everything the screens read. Only `state` is saved. */
export const app = {
  state: emptyState(),
  page: 'home' as Page,
  homeCategory: 'All',
  search: '',
  type: 'all',
  expensesTab: 'list' as 'list' | 'bills' | 'udhaar',
  shown: 60,
  captureOpen: false,
  captureTab: 'sms' as 'sms' | 'csv',
  calculatorOpen: false,
  /** Open sections of the Gullak page. */
  panels: new Set<string>(),
  sipCustom: false,
  smsEnabled: false,
  /** A newer version to offer on the home screen. */
  update: null as string | null,
};

export const today = () => toISO(new Date());

let store: Store;
let render: (roll?: boolean) => void = () => undefined;

export function connect(s: Store, r: typeof render): void {
  store = s;
  render = r;
}

export const redraw = (roll = false) => render(roll);

/** Saves the current state and redraws. */
export async function commit(roll = true): Promise<boolean> {
  dropUndo();
  render(roll);
  return save();
}

/** Saves without redrawing, so a field being typed in keeps its focus. */
export async function save(): Promise<boolean> {
  try {
    await store.save(app.state);
    return true;
  } catch (e) {
    console.error(e);
    toast('Could not save. Check that your phone has free storage');
    return false;
  }
}

/** Copy of the state, to pass to `undoable` after a change. */
export const snapshot = () => JSON.stringify(app.state);

/**
 * Offers to undo the change just committed. The offer ends at the next change,
 * so undoing can never throw away something that happened in between.
 */
export function undoable(message: string, before: string): void {
  toast(message, () => {
    closeSheet();
    app.state = JSON.parse(before) as AppState;
    void commit();
    toast('Undone. Everything is back as it was');
  });
}

export function replaceState(next: AppState): Promise<boolean> {
  app.state = next;
  app.page = 'home';
  app.homeCategory = 'All';
  app.search = '';
  app.type = 'all';
  app.expensesTab = 'list';
  return commit();
}

export function describe(r: IngestResult): string {
  const parts = [
    r.added && `Added ${r.added}`,
    r.emisMatched && `${r.emisMatched} EMI matched`,
    r.balancesSynced && 'Balance synced',
    r.review && `${r.review} to review`,
    r.duplicates && `Skipped ${r.duplicates} already added`,
  ].filter(Boolean);
  return parts.join(' • ');
}

async function take(messages: QueuedSms[]): Promise<IngestResult | null> {
  const result = ingestSms(
    app.state,
    messages.map(({ text, at }) => ({ text, at })),
  );
  return (await commit()) ? result : null;
}

let draining: Promise<void> | null = null;

/** Processes messages captured in the background. They leave the queue only once saved. */
export function drainSms(): Promise<void> {
  const run = async () => {
    const { state } = app;
    if (!isNative || !app.smsEnabled || !state.onboarded || state.demoMode) return;
    const { messages } = await Native.queuedSms();
    if (!messages.length) return;
    const result = await take(messages);
    if (!result) return;
    await Native.acknowledgeSms({ ids: messages.map((m) => m.id) });
    const summary = describe(result);
    if (summary) toast(`Bank SMS: ${summary}`);
  };
  draining ??= run()
    .catch((e: unknown) => console.error(e))
    .finally(() => (draining = null));
  return draining;
}

export async function importInbox(days: number): Promise<void> {
  const { granted, messages } = await Native.readInbox({ since: Date.now() - days * 86_400_000 });
  if (!granted) return toast('SMS permission was not given');
  const result = await take(messages);
  if (result) toast(describe(result) || 'No new bank messages found');
}
