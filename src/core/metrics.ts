import { debitDateInCycle, getCycle, inCycle, type Cycle } from './dates';
import { addTransaction, emiPayments, getBalances, paidMonths, pendingSplits } from './ledger';
import { round2 } from './money';
import type { AppState, Emi, ISODate, Transaction } from './types';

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
  const upiShare = expenses.length
    ? Math.round((expenses.filter((t) => t.mode === 'UPI').length / expenses.length) * 100)
    : 0;

  const emis = state.emis.map((e) => emiStatus(state, e, today, cycle));
  const activeEmis = emis.filter((e) => e.remaining > 0);
  const emiBurden = sum(activeEmis.map((e) => e.emi.monthlyAmount));
  const emiRemaining = sum(activeEmis.map((e) => e.remaining * e.emi.monthlyAmount));
  // Paid instalments are already in `spent`, so only unpaid ones are set aside.
  const emiUnpaid = sum(activeEmis.filter((e) => !e.paidThisCycle).map((e) => e.emi.monthlyAmount));

  const pending = pendingSplits(state);
  const available = income > 0 ? income : state.profile.monthlyBudget;
  const safeToSpend = Math.max(0, round2(available - spent - emiUnpaid));

  return {
    cycle,
    balances,
    liquid,
    cardDues,
    net: round2(liquid - cardDues),
    income,
    spent,
    upiShare,
    emis,
    activeEmis,
    emiBurden,
    emiRemaining,
    pending,
    recoverable: sum(pending.map((t) => t.split?.recoverable ?? 0)),
    safeToSpend,
    dailySafe: Math.floor(safeToSpend / cycle.daysLeft),
  };
}

/** EMI outflow for each of the next `months` calendar months. */
export const emiForecast = (active: EmiStatus[], months = 6): number[] =>
  Array.from({ length: months }, (_, i) =>
    sum(active.filter((e) => e.monthsToFinish > i).map((e) => e.emi.monthlyAmount)),
  );

export function calculateEmi(principal: number, annualRate: number, months: number) {
  const n = Math.max(1, Math.trunc(months) || 1);
  const r = annualRate / 1200;
  const growth = Math.pow(1 + r, n);
  const monthly = r > 0 ? (principal * r * growth) / (growth - 1) : principal / n;
  return { monthly: Math.round(monthly), interest: Math.max(0, Math.round(monthly * n - principal)) };
}
