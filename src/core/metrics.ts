import { daysBetween, debitDateInCycle, getCycle, inCycle, toISO, type Cycle } from './dates';
import {
  addTransaction,
  deleteTransaction,
  emiPayments,
  getBalances,
  openLoans,
  paidMonths,
  pendingSplits,
} from './ledger';
import { round2 } from './money';
import type { AppState, Bill, Emi, ISODate, Sip, Transaction } from './types';

export interface EmiStatus {
  emi: Emi;
  paid: number;
  remaining: number;
  paidThisCycle: boolean;
  /** The debit date has passed without a recorded payment. */
  overdue: boolean;
  /** Months from now until the last instalment. */
  monthsToFinish: number;
}

export function emiStatus(state: AppState, emi: Emi, today: ISODate, cycle: Cycle): EmiStatus {
  const paid = paidMonths(state, emi);
  const remaining = Math.max(0, emi.totalMonths - paid);
  const paidThisCycle =
    emiPayments(state, emi.id).some((t) => inCycle(t.date, cycle)) ||
    (emi.alreadyPaidOn !== undefined && inCycle(emi.alreadyPaidOn, cycle));
  return {
    emi,
    paid,
    remaining,
    paidThisCycle,
    overdue: remaining > 0 && !paidThisCycle && today > debitDateInCycle(cycle, emi.debitDay),
    monthsToFinish: paidThisCycle ? remaining : Math.max(0, remaining - 1),
  };
}

/** Records this cycle's instalment. Does nothing if it is already paid. */
export function payEmi(state: AppState, emiId: string, today: ISODate): Transaction | undefined {
  const emi = state.emis.find((e) => e.id === emiId);
  if (!emi) return undefined;
  const status = emiStatus(state, emi, today, getCycle(today, state.profile.salaryCycleDay));
  if (status.paidThisCycle || status.remaining === 0) return undefined;
  return addTransaction(state, {
    title: `${emi.name} EMI`,
    amount: emi.monthlyAmount,
    type: 'expense',
    category: 'EMI',
    date: today,
    accountId: emi.accountId,
    mode: emi.emiType,
    note: `Instalment ${status.paid + 1}/${emi.totalMonths}`,
    source: 'emi',
    emiId,
  });
}

/**
 * Takes back this cycle's instalment. A payment that came from the bank stays in
 * the list and is only unlinked. Returns whether the app itself had recorded it.
 */
export function undoEmi(state: AppState, emiId: string, today: ISODate): boolean {
  const emi = state.emis.find((e) => e.id === emiId);
  if (!emi) return false;
  const cycle = getCycle(today, state.profile.salaryCycleDay);
  const payment = emiPayments(state, emiId).find((t) => inCycle(t.date, cycle));
  if (!payment) {
    if (emi.alreadyPaidOn !== undefined && inCycle(emi.alreadyPaidOn, cycle)) {
      delete emi.alreadyPaidOn;
      emi.paidBefore = Math.max(0, emi.paidBefore - 1);
    }
    return false;
  }
  if (payment.source === 'emi') deleteTransaction(state, payment.id);
  else delete payment.emiId;
  return payment.source === 'emi';
}

export interface BillStatus {
  bill: Bill;
  paid: boolean;
  due: ISODate;
  overdue: boolean;
  /** Not due until a later cycle, so nothing is set aside for it yet. */
  later: boolean;
}

export function billStatus(state: AppState, bill: Bill, today: ISODate, cycle: Cycle): BillStatus {
  const paid = state.transactions.some((t) => t.billId === bill.id && (bill.once || inCycle(t.date, cycle)));
  const monthly = debitDateInCycle(cycle, bill.dueDay);
  const due = bill.startsOn && (bill.once || monthly < bill.startsOn) ? bill.startsOn : monthly;
  return { bill, paid, due, overdue: !paid && today > due, later: !paid && due > cycle.end };
}

/**
 * Pays this cycle's bill. If the payment is already in the list, for example
 * from a bank SMS, that entry is linked instead of adding it a second time.
 */
export function payBill(
  state: AppState,
  billId: string,
  today: ISODate,
): { tx: Transaction; linked: boolean } | undefined {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return undefined;
  const cycle = getCycle(today, state.profile.salaryCycleDay);
  const status = billStatus(state, bill, today, cycle);
  // Paying a monthly bill before its cycle would leave it unpaid when that cycle starts.
  if (status.paid || (status.later && !bill.once)) return undefined;
  const words = bill.name.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  const existing = state.transactions.find(
    (t) =>
      t.type === 'expense' &&
      !t.billId &&
      !t.emiId &&
      !t.split &&
      t.amount === bill.amount &&
      inCycle(t.date, cycle) &&
      (t.category === 'Bills' || words.some((w) => t.title.toLowerCase().includes(w))),
  );
  if (existing) {
    existing.billId = bill.id;
    return { tx: existing, linked: true };
  }
  const tx = addTransaction(state, {
    title: bill.name,
    amount: bill.amount,
    type: 'expense',
    category: 'Bills',
    date: today,
    accountId: bill.accountId,
    mode: 'UPI',
    note: '',
    source: 'manual',
    billId: bill.id,
  });
  return { tx, linked: false };
}

/** The last day you chose to spend, leaving out bills, EMIs and days covered by a freeze. */
export function lastChosenSpend(state: AppState, today: ISODate): ISODate | undefined {
  const frozen = new Set(state.game.freezes.map((f) => f.day));
  return state.transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        !t.billId &&
        t.category !== 'Bills' &&
        t.category !== 'EMI' &&
        t.date <= today &&
        !frozen.has(t.date),
    )
    .map((t) => t.date)
    .sort()
    .at(-1);
}

/** Days since you last chose to spend. Bills and EMIs do not break a streak. */
export function noSpendStreak(state: AppState, today: ISODate): number {
  const started = state.accounts.map((a) => toISO(new Date(a.openedAt)));
  const since = lastChosenSpend(state, today) ?? started.sort()[0];
  return since ? Math.max(0, daysBetween(since, today)) : 0;
}

/** Value of a monthly investment, made at the start of each month. An estimate only. */
export function sipValue({ monthly, rate, years }: Sip): number {
  const r = rate / 1200;
  const n = years * 12;
  return Math.round(r > 0 ? monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r) : monthly * n);
}

/** What a transaction cost you personally, leaving out what friends owe. */
export const personalShare = (t: Transaction): number => Math.max(0, t.amount - (t.split?.recoverable ?? 0));

const sum = (list: number[]) => round2(list.reduce((a, b) => a + b, 0));

export function computeMetrics(state: AppState, today: ISODate) {
  const cycle = getCycle(today, state.profile.salaryCycleDay);
  const balances = getBalances(state);
  const total = (credit: boolean) =>
    sum(state.accounts.filter((a) => (a.type === 'credit') === credit).map((a) => balances.get(a.id) ?? 0));
  const liquid = total(false);
  const cardDues = total(true);

  const cycleTx = state.transactions.filter((t) => inCycle(t.date, cycle));
  const expenses = cycleTx.filter((t) => t.type === 'expense');
  const income = sum(cycleTx.filter((t) => t.type === 'income').map((t) => t.amount));
  const refunds = sum(cycleTx.filter((t) => t.type === 'refund').map((t) => t.amount));
  const spent = Math.max(0, round2(sum(expenses.map(personalShare)) - refunds));

  const emis = state.emis.map((e) => emiStatus(state, e, today, cycle));
  const activeEmis = emis.filter((e) => e.remaining > 0);
  const emiBurden = sum(activeEmis.map((e) => e.emi.monthlyAmount));
  const emiRemaining = sum(activeEmis.map((e) => e.remaining * e.emi.monthlyAmount));
  // Paid instalments are already in `spent`, so only unpaid ones are set aside.
  const emiUnpaid = sum(activeEmis.filter((e) => !e.paidThisCycle).map((e) => e.emi.monthlyAmount));

  const pending = pendingSplits(state);
  const recoverable = sum(pending.map((t) => t.split?.recoverable ?? 0));
  const paidNow = new Set(cycleTx.map((t) => t.billId));
  const bills = state.bills
    .map((b) => billStatus(state, b, today, cycle))
    // A one-time bill leaves the list in the cycle after it is paid.
    .filter((b) => !(b.bill.once && b.paid && !paidNow.has(b.bill.id)));
  const billsUnpaid = sum(bills.filter((b) => !b.paid && !b.later).map((b) => b.bill.amount));
  const regretted = sum(expenses.filter((t) => t.mood === 'regret').map(personalShare));
  const lena = round2(recoverable + sum(openLoans(state, 'lena').map((l) => l.amount)));
  const dena = sum(openLoans(state, 'dena').map((l) => l.amount));
  const gullak = sum(state.goals.map((g) => g.saved));
  const net = round2(liquid - cardDues);
  // Everything already promised comes off first. Money owed to you is not counted until it arrives.
  const safeToSpend = Math.max(0, round2(net - billsUnpaid - emiUnpaid - dena - gullak));
  const savingsRate =
    income > 0 ? Math.max(0, Math.round(((income - spent - emiUnpaid - billsUnpaid) / income) * 100)) : 0;

  return {
    cycle,
    balances,
    liquid,
    cardDues,
    net,
    income,
    spent,
    emis,
    activeEmis,
    emiBurden,
    emiRemaining,
    pending,
    bills,
    billsUnpaid,
    regretted,
    lena,
    dena,
    gullak,
    savingsRate,
    safeToSpend,
    dailySafe: Math.floor(safeToSpend / cycle.daysLeft),
  };
}

/** EMIs still to pay in this month and each of the ones after it. */
export const emiForecast = (active: EmiStatus[], months = 6): number[] =>
  Array.from({ length: months }, (_, i) =>
    sum(
      active
        .filter((e) => (i === 0 ? !e.paidThisCycle : e.monthsToFinish >= i))
        .map((e) => e.emi.monthlyAmount),
    ),
  );

export function calculateEmi(principal: number, annualRate: number, months: number) {
  const n = Math.max(1, Math.trunc(months) || 1);
  const r = annualRate / 1200;
  const growth = Math.pow(1 + r, n);
  const monthly = r > 0 ? (principal * r * growth) / (growth - 1) : principal / n;
  return { monthly: Math.round(monthly), interest: Math.max(0, Math.round(monthly * n - principal)) };
}
