import { addDays, fromISO, toISO } from './dates';
import { effectOn } from './ledger';
import { round2 } from './money';
import type { Account, AppState, ISODate, Transaction } from './types';

export function emptyState(): AppState {
  return {
    onboarded: false,
    demoMode: false,
    profile: {
      name: '',
      theme: 'amoled',
      led: 'orange',
      vibe: 'hinglish',
      tourSeen: false,
      checkUpdates: true,
      soundEnabled: true,
      soundLevel: 'loud',
      salaryCycleDay: 1,
      monthlyBudget: 40000,
    },
    accounts: [],
    transactions: [],
    emis: [],
    bills: [],
    loans: [],
    goals: [],
    impulses: [],
    game: { xp: 0, day: '', goalDay: '', freezes: [], salaryCycle: '' },
    sip: { monthly: 5000, rate: 12, years: 10 },
    review: [],
    seen: [],
  };
}

/** Sample data with dates placed around `today`. */
export function demoState(today: ISODate): AppState {
  const t = fromISO(today);
  const monthDay = (day: number) =>
    toISO(new Date(t.getFullYear(), t.getMonth(), Math.min(day, t.getDate())));
  const openedAt = new Date(t.getFullYear(), t.getMonth() - 1, 1).getTime();
  const account = (a: Partial<Account> & Pick<Account, 'id' | 'name' | 'short' | 'type'>) => ({
    mask: '',
    altMasks: [],
    openedAt,
    openingBalance: 0,
    color: '#1D4ED8',
    ...a,
  });
  let n = 0;
  const tx = (
    title: string,
    amount: number,
    category: string,
    date: ISODate,
    accountId: string,
    mode: string,
    rest: Partial<Transaction> = {},
  ): Transaction => ({
    id: `demo_tx_${++n}`,
    title,
    amount,
    type: 'expense',
    category,
    date,
    createdAt: openedAt + 1000 - n,
    accountId,
    mode,
    note: '',
    source: 'manual',
    ...rest,
  });

  const state: AppState = {
    ...emptyState(),
    onboarded: true,
    demoMode: true,
    profile: { ...emptyState().profile, name: 'Alex', monthlyBudget: 45000 },
    accounts: [
      account({ id: 'demo_hdfc', name: 'HDFC Bank', short: 'HDFC', type: 'savings', mask: '4821' }),
      account({
        id: 'demo_sbi',
        name: 'SBI Savings',
        short: 'SBI',
        type: 'savings',
        mask: '9104',
        color: '#0284C7',
      }),
      account({ id: 'demo_upi', name: 'UPI Lite Wallet', short: 'UPI', type: 'wallet', color: '#15803D' }),
      account({ id: 'demo_cash', name: 'Cash Wallet', short: 'CASH', type: 'cash', color: '#B45309' }),
      account({
        id: 'demo_cc',
        name: 'HDFC Millennia CC',
        short: 'CC',
        type: 'credit',
        mask: '7742',
        color: '#4338CA',
        limit: 150000,
        billDay: 15,
        dueDay: 5,
      }),
    ],
    transactions: [
      tx('Swiggy Instamart', 840, 'Food', today, 'demo_hdfc', 'UPI', { note: 'Groceries and fruit' }),
      tx('Dinner at Social', 2400, 'Food', addDays(today, -1), 'demo_cc', 'Card', {
        note: 'Split 4 ways',
        split: { recoverable: 1800, person: 'Rahul & 2 others' },
        mood: 'worth',
      }),
      tx('Auto to Metro', 50, 'Cash', addDays(today, -1), 'demo_cash', 'Cash'),
      tx('Zomato Order Refund', 220, 'Food', addDays(today, -2), 'demo_hdfc', 'UPI', { type: 'refund' }),
      tx('MacBook Air M3 EMI', 8333, 'EMI', monthDay(15), 'demo_cc', 'Credit Card EMI', {
        emiId: 'demo_emi_1',
        note: 'Instalment 8/12',
        source: 'emi',
      }),
      tx('Jio Fiber Broadband', 1178, 'Bills', monthDay(10), 'demo_sbi', 'UPI', { billId: 'demo_bill_2' }),
      tx('House Rent', 22000, 'Bills', monthDay(3), 'demo_hdfc', 'IMPS'),
      tx('Salary Credit', 112000, 'Income', monthDay(1), 'demo_hdfc', 'NEFT', { type: 'income' }),
    ],
    emis: [
      {
        id: 'demo_emi_1',
        name: 'MacBook Air M3',
        lender: 'HDFC Card EMI',
        emiType: 'Credit Card EMI',
        accountId: 'demo_cc',
        monthlyAmount: 8333,
        totalMonths: 12,
        paidBefore: 7,
        debitDay: 15,
        createdAt: 1,
      },
      {
        id: 'demo_emi_2',
        name: 'Royal Enfield Hunter 350',
        lender: 'Bajaj Finance',
        emiType: 'Bank NACH',
        accountId: 'demo_sbi',
        monthlyAmount: 6850,
        totalMonths: 24,
        paidBefore: 14,
        debitDay: 18,
        createdAt: 2,
      },
      {
        id: 'demo_emi_3',
        name: 'LG Split AC (No-Cost)',
        lender: 'ICICI No-Cost',
        emiType: 'Bank NACH',
        accountId: 'demo_hdfc',
        monthlyAmount: 3200,
        totalMonths: 9,
        paidBefore: 7,
        debitDay: 29,
        createdAt: 3,
      },
    ],
    bills: [
      {
        id: 'demo_bill_1',
        name: 'Electricity (Tata Power)',
        amount: 2450,
        dueDay: 5,
        accountId: 'demo_hdfc',
        createdAt: 1,
      },
      {
        id: 'demo_bill_2',
        name: 'Jio Fiber Broadband',
        amount: 1178,
        dueDay: 10,
        accountId: 'demo_sbi',
        createdAt: 2,
      },
    ],
    loans: [
      { id: 'demo_loan_1', person: 'Priya', direction: 'lena', amount: 500, note: 'Cab share', createdAt: 1 },
      { id: 'demo_loan_2', person: 'Aman', direction: 'dena', amount: 400, note: 'Coffee', createdAt: 2 },
    ],
    goals: [
      { id: 'demo_goal_1', name: 'Emergency Fund', target: 100000, saved: 42000, createdAt: 1 },
      { id: 'demo_goal_2', name: 'Ladakh Trip', target: 45000, saved: 18500, createdAt: 2 },
    ],
    impulses: [{ id: 'demo_impulse_1', name: 'Mechanical keyboard', amount: 4500, createdAt: Date.now() }],
    game: { ...emptyState().game, xp: 120, day: today },
    sip: { monthly: 5000, rate: 12, years: 10 },
  };
  const target: Record<string, number> = {
    demo_hdfc: 142850,
    demo_sbi: 68400,
    demo_upi: 1850,
    demo_cash: 2450,
    demo_cc: 14280,
  };
  openToReach(state, (a) => target[a.id] ?? 0);
  return state;
}

/** Sets opening balances so that current balances come out as given. */
export function openToReach(state: AppState, target: (a: Account) => number): void {
  for (const a of state.accounts) {
    const change = state.transactions.reduce((s, t) => s + effectOn(t, a), 0);
    a.openingBalance = round2(target(a) - change);
  }
}
