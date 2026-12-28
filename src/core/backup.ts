import { isValidISO, toISO } from './dates';
import { emptyState, openToReach } from './demo';
import {
  LEDS,
  MOODS,
  SOUND_LEVELS,
  VIBES,
  type Account,
  type AccountType,
  type AppState,
  type Bill,
  type Emi,
  type Game,
  type Goal,
  type Impulse,
  type Loan,
  type ReviewItem,
  type Transaction,
  type TxDraft,
  type TxType,
} from './types';

export const BACKUP_VERSION = 3;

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
  const signed = type === 'adjustment' || type === 'settlement';
  const amount = signed ? num(t.amount) : Math.abs(num(t.amount));
  if (!amount || !isValidISO(str(t.date)) || !str(t.id)) return null;
  const split = isObject(t.split)
    ? {
        recoverable: Math.min(amount, Math.max(0, num(t.split.recoverable))),
        person: str(t.split.person, 'Friends'),
      }
    : undefined;
  const mood = MOODS.find((m) => m === t.mood);
  const optional = (key: 'toAccountId' | 'ref' | 'linkedTxId' | 'emiId' | 'billId' | 'loanId') =>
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
    ...optional('billId'),
    ...optional('loanId'),
    ...(mood && { mood }),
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

const readBill = (b: Raw): Bill => ({
  id: str(b.id),
  name: str(b.name, 'Bill') || 'Bill',
  amount: Math.max(0, num(b.amount)),
  dueDay: day(b.dueDay, 10),
  ...(isValidISO(str(b.startsOn)) && { startsOn: str(b.startsOn), ...(b.once === true && { once: true }) }),
  accountId: str(b.accountId),
  createdAt: num(b.createdAt),
});

const readLoan = (l: Raw): Loan => ({
  id: str(l.id),
  person: str(l.person, 'Friend') || 'Friend',
  direction: l.direction === 'dena' ? 'dena' : 'lena',
  amount: Math.max(0, num(l.amount)),
  note: str(l.note),
  createdAt: num(l.createdAt),
  ...(isValidISO(str(l.settledOn)) && { settledOn: str(l.settledOn) }),
});

const readGoal = (g: Raw): Goal => ({
  id: str(g.id),
  name: str(g.name, 'Goal') || 'Goal',
  target: Math.max(1, num(g.target, 1)),
  saved: Math.max(0, num(g.saved)),
  createdAt: num(g.createdAt),
});

const readImpulse = (i: Raw): Impulse => ({
  id: str(i.id),
  name: str(i.name, 'Something') || 'Something',
  amount: Math.max(0, num(i.amount)),
  createdAt: num(i.createdAt),
});

/** People coming from an older version start with credit for what they already logged. */
function readGame(raw: unknown, logged: number): Game {
  const g = isObject(raw) ? raw : {};
  const date = (v: unknown) => (isValidISO(str(v)) ? str(v) : '');
  return {
    xp: Math.max(0, Math.trunc(num(g.xp, logged * 10))),
    day: date(g.day),
    goalDay: date(g.goalDay),
    freezes: list(g.freezes)
      .map((f) => ({ day: date(f.day), usedOn: date(f.usedOn) }))
      .filter((f) => f.day && f.usedOn),
    salaryCycle: date(g.salaryCycle),
  };
}

const clamp = (v: unknown, fallback: number, min: number, max: number) =>
  Math.min(max, Math.max(min, num(v, fallback)));

/** Rebuilds state from untrusted data, keeping only fields the app knows. */
export function readState(raw: Raw): AppState {
  const base = emptyState();
  const p = isObject(raw.profile) ? raw.profile : {};
  const sip = isObject(raw.sip) ? raw.sip : {};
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
      led: LEDS.find((l) => l === p.led) ?? base.profile.led,
      vibe: VIBES.find((v) => v === p.vibe) ?? base.profile.vibe,
      tourSeen: p.tourSeen === true,
      checkUpdates: p.checkUpdates !== false,
      soundEnabled: p.soundEnabled !== false,
      soundLevel: SOUND_LEVELS.find((l) => l === p.soundLevel) ?? base.profile.soundLevel,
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
    bills: list(raw.bills)
      .map(readBill)
      .filter((b) => b.id && b.amount > 0 && known.has(b.accountId)),
    loans: list(raw.loans)
      .map(readLoan)
      .filter((l) => l.id && l.amount > 0),
    goals: list(raw.goals)
      .map(readGoal)
      .filter((g) => g.id),
    impulses: list(raw.impulses)
      .map(readImpulse)
      .filter((i) => i.id && i.amount > 0),
    game: readGame(raw.game, list(raw.transactions).length),
    sip: {
      monthly: clamp(sip.monthly, base.sip.monthly, 50, 1_000_000),
      rate: clamp(sip.rate, base.sip.rate, 1, 30),
      years: clamp(sip.years, base.sip.years, 1, 40),
    },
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
