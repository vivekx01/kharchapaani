import { isValidISO, toISO } from './dates';
import { emptyState, openToReach } from './demo';
import type { Account, AccountType, AppState, Emi, ReviewItem, Transaction, TxDraft, TxType } from './types';

export const BACKUP_VERSION = 1;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v.slice(0, 2000) : fallback);
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
const day = (v: unknown, fallback: number) => Math.min(31, Math.max(1, Math.trunc(num(v, fallback))));
const color = (v: unknown) => (/^#[0-9a-f]{6}$/i.test(str(v)) ? str(v) : '#0284C7');

const ACCOUNT_TYPES: AccountType[] = ['savings', 'credit', 'wallet', 'cash'];
const TX_TYPES: TxType[] = ['expense', 'income', 'refund', 'transfer', 'settlement', 'adjustment'];

export const exportBackup = (state: AppState): string =>
  JSON.stringify(
    { app: 'kharchapaani', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), state },
    null,
    2,
  );

function readAccount(a: Raw): Account {
  const type = ACCOUNT_TYPES.includes(a.type as AccountType) ? (a.type as AccountType) : 'savings';
  const name = str(a.name, 'Account') || 'Account';
  return {
    id: str(a.id),
    name,
    short: str(a.short, name.slice(0, 4).toUpperCase()).slice(0, 6),
    type,
    mask: str(a.mask).replace(/\D/g, ''),
    altMasks: strings(a.altMasks).filter((m) => /^\d{3,6}$/.test(m)),
    openingBalance: num(a.openingBalance),
    openedAt: num(a.openedAt),
    color: color(a.color),
    ...(type === 'credit' && {
      limit: Math.max(0, num(a.limit)),
      billDay: day(a.billDay, 15),
      dueDay: day(a.dueDay, 5),
    }),
    ...(a.balanceAsOf !== undefined && { balanceAsOf: num(a.balanceAsOf) }),
  };
}

function readTransaction(t: Raw): Transaction | null {
  const type = TX_TYPES.includes(t.type as TxType) ? (t.type as TxType) : 'expense';
  const amount = type === 'adjustment' ? num(t.amount) : Math.abs(num(t.amount));
  if (!amount || !isValidISO(str(t.date)) || !str(t.id)) return null;
  const split = isObject(t.split)
    ? {
        recoverable: Math.min(amount, Math.max(0, num(t.split.recoverable))),
        person: str(t.split.person, 'Friends'),
      }
    : undefined;
  const optional = (key: 'toAccountId' | 'ref' | 'linkedTxId' | 'emiId') =>
    str(t[key]) ? { [key]: str(t[key]) } : {};
  return {
    id: str(t.id),
    title: str(t.title, 'Transaction') || 'Transaction',
    amount,
    type,
    category: str(t.category, 'UPI/Transfers'),
    date: str(t.date),
    createdAt: num(t.createdAt),
    accountId: str(t.accountId),
    mode: str(t.mode, 'UPI'),
    note: str(t.note),
    source: t.source === 'sms' || t.source === 'csv' || t.source === 'emi' ? t.source : 'manual',
    ...(t.occurredAt !== undefined && { occurredAt: num(t.occurredAt) }),
    ...(split && { split }),
    ...optional('toAccountId'),
    ...optional('ref'),
    ...optional('linkedTxId'),
    ...optional('emiId'),
  };
}

function readDraft(raw: unknown): TxDraft | null {
  const tx = isObject(raw) ? readTransaction({ ...raw, id: 'draft' }) : null;
  if (!tx) return null;
  const { id: _id, createdAt: _createdAt, ...draft } = tx;
  return draft;
}

function readEmi(e: Raw): Emi {
  const totalMonths = Math.max(1, Math.trunc(num(e.totalMonths, 12)));
  return {
    id: str(e.id),
    name: str(e.name, 'EMI') || 'EMI',
    lender: str(e.lender),
    emiType: str(e.emiType, 'Bank NACH'),
    accountId: str(e.accountId),
    monthlyAmount: Math.max(0, num(e.monthlyAmount)),
    totalMonths,
    paidBefore: Math.min(totalMonths, Math.max(0, Math.trunc(num(e.paidBefore)))),
    debitDay: day(e.debitDay, 5),
    createdAt: num(e.createdAt),
    ...(isValidISO(str(e.alreadyPaidOn)) && { alreadyPaidOn: str(e.alreadyPaidOn) }),
  };
}

/** Rebuilds state from untrusted data, keeping only fields the app knows. */
export function readState(raw: Raw): AppState {
  const base = emptyState();
  const p = isObject(raw.profile) ? raw.profile : {};
  const accounts = list(raw.accounts)
    .map(readAccount)
    .filter((a) => a.id);
  const known = new Set(accounts.map((a) => a.id));
  return {
    onboarded: raw.onboarded !== false && accounts.length > 0,
    demoMode: raw.demoMode === true,
    profile: {
      name: str(p.name).slice(0, 60),
      theme: p.theme === 'tactile' || p.theme === 'notboring' ? 'tactile' : 'amoled',
      soundEnabled: p.soundEnabled !== false,
      salaryCycleDay: day(p.salaryCycleDay, 1),
      monthlyBudget: Math.max(0, num(p.monthlyBudget, base.profile.monthlyBudget)),
    },
    accounts,
    transactions: list(raw.transactions)
      .map(readTransaction)
      .filter((t): t is Transaction => t !== null && known.has(t.accountId)),
    emis: list(raw.emis)
      .map(readEmi)
      .filter((e) => e.id),
    review: list(raw.review).flatMap((r): ReviewItem[] => {
      const draft = readDraft(r.draft);
      const e = isObject(r.emi) ? readEmi({ ...r.emi, id: 'draft' }) : null;
      if (!str(r.id) || (!draft && !e)) return [];
      return [
        {
          id: str(r.id),
          reason: str(r.reason),
          text: str(r.text),
          createdAt: num(r.createdAt),
          ...(draft && { draft }),
          ...(e && {
            emi: {
              name: e.name,
              lender: e.lender,
              monthlyAmount: e.monthlyAmount,
              totalMonths: e.totalMonths,
            },
          }),
          ...(str(r.unknownMask) && { unknownMask: str(r.unknownMask) }),
        },
      ];
    }),
    seen: strings(raw.seen),
  };
}

/**
 * Converts the original web prototype's format, which stored live balances
 * and flags where this app stores linked transactions.
 */
function fromPrototype(raw: Raw): AppState {
  const today = toISO(new Date());
  const oldTx = list(raw.transactions);
  const state = readState({
    ...raw,
    onboarded: true,
    transactions: oldTx.map((t) => ({
      ...t,
      ...(t.isSplit === true && { split: { recoverable: t.recoverableAmount, person: t.splitPerson } }),
    })),
    emis: list(raw.emis).map((e) => ({
      ...e,
      paidBefore: e.paidMonths,
      ...(str(e.lastPaidCycle) === today.slice(0, 7) && { alreadyPaidOn: today }),
    })),
    seen: strings(raw.seenRefs).map((s) => `old:${s}`),
  });
  for (const a of state.accounts) a.openedAt = 0;
  for (const old of oldTx) {
    const tx = state.transactions.find((t) => t.id === old.id);
    if (!old.splitSettled || !tx?.split) continue;
    const target = state.accounts.find((a) => a.type === 'savings') ?? state.accounts[0]!;
    state.transactions.push({
      ...tx,
      id: `${tx.id}_settled`,
      title: `${tx.split.person} repaid: ${tx.title}`,
      amount: tx.split.recoverable,
      type: 'settlement',
      accountId: target.id,
      split: undefined,
      linkedTxId: tx.id,
    });
  }
  const balances = new Map(list(raw.accounts).map((a) => [str(a.id), num(a.balance)]));
  openToReach(state, (a) => balances.get(a.id) ?? 0);
  return state;
}

/** Reads a backup file. Throws with a readable message if it is not one. */
export function importBackup(json: string): AppState {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON');
  }
  if (!isObject(data)) throw new Error('That is not a KharchaPaani backup');
  if (data.app === 'kharchapaani' && isObject(data.state)) {
    if (num(data.version) > BACKUP_VERSION)
      throw new Error('This backup is from a newer version. Update the app first');
    return readState(data.state);
  }
  if (Array.isArray(data.accounts) && Array.isArray(data.transactions) && Array.isArray(data.emis))
    return fromPrototype(data);
  throw new Error('That is not a KharchaPaani backup');
}
