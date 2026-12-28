import { autoCategorize } from './categories';
import { daysBetween, getCycle, toISO } from './dates';
import { addTransaction, balanceOf, defaultAccount, newId } from './ledger';
import { emiStatus } from './metrics';
import { formatINR, round2 } from './money';
import type { CsvRow } from './parse/csv';
import { parseBankSms, type ParsedSms } from './parse/sms';
import type { Account, AppState, Emi, ReviewItem, Transaction, TxDraft } from './types';

export interface IncomingSms {
  text: string;
  /** Epoch ms when the message arrived. */
  at: number;
}

export interface IngestResult {
  added: number;
  review: number;
  duplicates: number;
  ignored: number;
  emisMatched: number;
  balancesSynced: number;
}

const emptyResult = (): IngestResult => ({
  added: 0,
  review: 0,
  duplicates: 0,
  ignored: 0,
  emisMatched: 0,
  balancesSynced: 0,
});

const TEN_MINUTES = 600_000;

/** Short, stable fingerprint, so message text itself is never stored. */
export function fingerprint(text: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (const ch of text.replace(/\s+/g, ' ').trim().toLowerCase()) {
    const c = ch.codePointAt(0)!;
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

export function matchByMask(accounts: Account[], mask: string | undefined): Account | undefined {
  if (!mask) return undefined;
  const same = (own: string) => {
    const n = Math.min(own.length, mask.length);
    return n >= 3 && own.slice(-n) === mask.slice(-n);
  };
  const found = accounts.filter((a) => [a.mask, ...a.altMasks].some(same));
  return found.length === 1 ? found[0] : undefined;
}

function findEmi(state: AppState, sms: ParsedSms, text: string): Emi | undefined {
  if (!/\b(?:nach|ecs|ach|emi|auto-?debit|loan)\b/i.test(text)) return undefined;
  const near = state.emis.filter((e) => Math.abs(e.monthlyAmount - sms.amount) <= 2);
  const lower = text.toLowerCase();
  return (
    near.find((e) => e.lender && lower.includes(e.lender.toLowerCase().split(' ')[0]!)) ??
    (near.length === 1 ? near[0] : undefined)
  );
}

const isIncoming = (t: Pick<TxDraft, 'type'>) => t.type === 'income' || t.type === 'refund';

function toDraft(sms: ParsedSms, account: Account, at: number, state: AppState): TxDraft {
  const date = toISO(new Date(at));
  const base = {
    amount: sms.amount,
    date,
    occurredAt: at,
    accountId: account.id,
    mode: sms.mode,
    note: '',
    source: 'sms' as const,
    ...(sms.ref && { ref: sms.ref }),
  };
  const guess = autoCategorize(sms.merchant ?? '');
  switch (sms.kind) {
    case 'atm': {
      const cash = state.accounts.find((a) => a.type === 'cash');
      return {
        ...base,
        title: 'ATM withdrawal',
        category: 'Cash',
        type: cash ? 'transfer' : 'expense',
        ...(cash && { toAccountId: cash.id }),
      };
    }
    case 'card-payment':
      return {
        ...base,
        title: `${account.name} bill payment`,
        category: 'Bills',
        type: 'transfer',
        accountId: defaultAccount(state)?.id ?? account.id,
        toAccountId: account.id,
      };
    case 'refund':
      return { ...base, title: sms.merchant ?? 'Refund', category: guess, type: 'refund' };
    case 'credit':
      return { ...base, title: sms.merchant ?? 'Bank credit', category: 'Income', type: 'income' };
    default:
      return { ...base, title: sms.merchant ?? 'Bank debit', category: guess, type: 'expense' };
  }
}

function pushReview(state: AppState, item: Omit<ReviewItem, 'id' | 'createdAt'>, at: number) {
  state.review.push({ ...item, id: newId('rev'), createdAt: at });
}

/** A message about the other side of a transfer already recorded. */
function joinOwnTransfer(state: AppState, draft: TxDraft): boolean {
  if (!draft.ref) return false;
  const other = state.transactions.find(
    (t) =>
      t.ref === draft.ref &&
      t.amount === draft.amount &&
      t.accountId !== draft.accountId &&
      ((t.type === 'expense' && draft.type === 'income') ||
        (t.type === 'income' && draft.type === 'expense')),
  );
  if (!other) return false;
  const [from, to] =
    other.type === 'expense' ? [other.accountId, draft.accountId] : [draft.accountId, other.accountId];
  Object.assign(other, {
    type: 'transfer',
    accountId: from,
    toAccountId: to,
    title: 'Transfer between accounts',
    category: 'UPI/Transfers',
  });
  return true;
}

/** A card-bill message whose bank debit was already recorded as spending. */
function joinCardPayment(state: AppState, draft: TxDraft): boolean {
  const at = draft.occurredAt ?? 0;
  const debit = state.transactions.find(
    (t) =>
      t.amount === draft.amount &&
      (t.type === 'expense' || (t.type === 'transfer' && t.toAccountId === draft.toAccountId)) &&
      state.accounts.find((a) => a.id === t.accountId)?.type === 'savings' &&
      !t.emiId &&
      Math.abs((t.occurredAt ?? t.createdAt) - at) < 5 * 86_400_000 &&
      (t.type === 'transfer' || /\b(card|cred|bill|cc)\b/i.test(`${t.title} ${t.note}`)),
  );
  if (!debit) return false;
  debit.type = 'transfer';
  debit.toAccountId = draft.toAccountId!;
  debit.category = 'Bills';
  debit.title = draft.title;
  return true;
}

function possibleDuplicate(state: AppState, draft: TxDraft): Transaction | undefined {
  return state.transactions.find((t) => {
    if (t.amount !== draft.amount || t.accountId !== draft.accountId) return false;
    if (isIncoming(t) !== isIncoming(draft)) return false;
    if (t.ref && draft.ref) return false;
    if (t.occurredAt !== undefined) return Math.abs(t.occurredAt - (draft.occurredAt ?? 0)) < TEN_MINUTES;
    return t.date === draft.date;
  });
}

function syncBalance(state: AppState, account: Account, reported: number, at: number): boolean {
  if (account.type === 'credit' || at < Math.max(account.openedAt, account.balanceAsOf ?? 0)) return false;
  account.balanceAsOf = at;
  const delta = round2(reported - balanceOf(state, account.id));
  if (Math.abs(delta) >= 0.01) {
    addTransaction(state, {
      title: 'Balance correction',
      amount: delta,
      type: 'adjustment',
      category: 'UPI/Transfers',
      date: toISO(new Date(at)),
      occurredAt: at,
      accountId: account.id,
      mode: 'Bank',
      note: `Matched to the balance reported by your bank (${formatINR(reported, { paise: true })})`,
      source: 'sms',
    });
  }
  return true;
}

/**
 * Turns bank messages into transactions. Anything ambiguous goes to the review
 * list and leaves balances untouched until you confirm it.
 */
export function ingestSms(state: AppState, messages: IncomingSms[]): IngestResult {
  const result = emptyResult();
  const seen = new Set(state.seen);
  const remember = (key: string) => {
    seen.add(key);
    state.seen.push(key);
  };

  for (const { text, at } of [...messages].sort((a, b) => a.at - b.at)) {
    const sms = parseBankSms(text);
    if (!sms) {
      result.ignored++;
      continue;
    }
    // Day-stamped, so an identical text without a reference can recur later.
    const print = `sms:${fingerprint(text)}${sms.ref ? '' : `:${toISO(new Date(at))}`}`;
    if (seen.has(print)) {
      result.duplicates++;
      continue;
    }
    remember(print);

    if (sms.kind === 'emi-booked') {
      pushReview(
        state,
        {
          reason: 'New EMI found',
          text,
          emi: {
            name: sms.merchant ? `${sms.merchant} EMI` : 'New EMI',
            lender: matchByMask(state.accounts, sms.mask)?.name ?? '',
            monthlyAmount: sms.amount,
            totalMonths: sms.months ?? 6,
          },
        },
        at,
      );
      result.review++;
      continue;
    }

    const matched = matchByMask(state.accounts, sms.mask);
    const fallback = matched ?? defaultAccount(state);
    if (!fallback) {
      result.ignored++;
      continue;
    }
    const draft = toDraft(sms, fallback, at, state);

    if (!matched) {
      pushReview(
        state,
        {
          reason: sms.mask ? `No account ends in ${sms.mask}` : 'Which account was this?',
          text,
          draft,
          ...(sms.mask && { unknownMask: sms.mask }),
        },
        at,
      );
      result.review++;
      continue;
    }

    if (joinOwnTransfer(state, draft)) {
      result.added++;
      if (sms.balance !== undefined && syncBalance(state, matched, sms.balance, at)) result.balancesSynced++;
      continue;
    }
    if (
      draft.ref &&
      state.transactions.some(
        (t) => t.ref === draft.ref && t.accountId === draft.accountId && isIncoming(t) === isIncoming(draft),
      )
    ) {
      result.duplicates++;
      continue;
    }

    if (sms.kind === 'card-payment') {
      if (joinCardPayment(state, draft)) result.added++;
      else {
        pushReview(state, { reason: 'Card bill payment: check which account paid', text, draft }, at);
        result.review++;
      }
      continue;
    }

    const emi = sms.kind === 'debit' ? findEmi(state, sms, text) : undefined;
    if (emi) {
      const status = emiStatus(state, emi, draft.date, getCycle(draft.date, state.profile.salaryCycleDay));
      if (status.paidThisCycle || status.remaining === 0) {
        pushReview(state, { reason: `${emi.name} is already marked paid this month`, text, draft }, at);
        result.review++;
        continue;
      }
      Object.assign(draft, { title: `${emi.name} EMI`, category: 'EMI', emiId: emi.id });
      result.emisMatched++;
    } else if (possibleDuplicate(state, draft)) {
      pushReview(state, { reason: 'Looks like something you already added', text, draft }, at);
      result.review++;
      continue;
    }

    addTransaction(state, draft, at);
    result.added++;
    if (sms.balance !== undefined && syncBalance(state, matched, sms.balance, at)) result.balancesSynced++;
  }
  return result;
}

/** Accepts a reviewed transaction and learns the account's unknown digits. */
export function acceptReview(state: AppState, id: string, draft: TxDraft, learnFor?: string): void {
  const item = state.review.find((r) => r.id === id);
  if (!item) return;
  addTransaction(state, draft, item.createdAt);
  const account = state.accounts.find((a) => a.id === learnFor);
  if (item.unknownMask && account && !matchByMask(state.accounts, item.unknownMask)) {
    if (account.mask) account.altMasks.push(item.unknownMask);
    else account.mask = item.unknownMask;
  }
  dismissReview(state, id);
}

export function dismissReview(state: AppState, id: string): void {
  state.review = state.review.filter((r) => r.id !== id);
}

/** Whether a statement row is probably the same event as a recorded entry. */
function sameEvent(t: Transaction, row: CsvRow, accountId: string): boolean {
  if (t.amount !== row.amount || (t.ref && row.ref)) return false;
  if (t.type === 'adjustment' || Math.abs(daysBetween(t.date, row.date)) > 1) return false;
  if (t.type === 'transfer') return (row.incoming ? t.toAccountId : t.accountId) === accountId;
  return t.accountId === accountId && (t.type !== 'expense') === row.incoming;
}

export function ingestStatement(state: AppState, rows: CsvRow[], accountId: string): IngestResult {
  const result = emptyResult();
  const seen = new Set(state.seen);
  const repeats = new Map<string, number>();
  const existing = state.transactions.filter((t) => t.source !== 'csv');
  for (const row of rows) {
    const base = fingerprint(`${accountId}|${row.date}|${row.amount}|${row.incoming}|${row.description}`);
    // Two identical rows in one file are two real transactions.
    const n = (repeats.get(base) ?? 0) + 1;
    repeats.set(base, n);
    const key = `csv:${base}:${n}`;
    const known =
      row.ref !== undefined &&
      state.transactions.some(
        (t) => t.ref === row.ref && (t.accountId === accountId || t.toAccountId === accountId),
      );
    if (seen.has(key) || known) {
      result.duplicates++;
      continue;
    }
    seen.add(key);
    state.seen.push(key);
    // Already typed in or captured from SMS. Each entry can absorb one row only.
    const twin = existing.findIndex((t) => sameEvent(t, row, accountId));
    if (twin >= 0) {
      existing.splice(twin, 1);
      result.duplicates++;
      continue;
    }
    const guess = autoCategorize(row.description.replace(/[/_-]/g, ' '));
    const refund = row.incoming && /\b(refund|reversal|cashback)\b/i.test(row.description);
    addTransaction(state, {
      title: row.description.slice(0, 60),
      amount: row.amount,
      type: refund ? 'refund' : row.incoming ? 'income' : 'expense',
      category: row.incoming && !refund ? 'Income' : guess,
      date: row.date,
      accountId,
      mode: /\bupi\b/i.test(row.description) ? 'UPI' : 'Bank',
      note: 'Imported from statement',
      source: 'csv',
      ...(row.ref && { ref: row.ref }),
    });
    result.added++;
  }
  return result;
}
