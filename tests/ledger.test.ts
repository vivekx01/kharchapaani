import { describe, expect, it } from 'vitest';
import { demoState } from '../src/core/demo';
import {
  addTransaction,
  balanceOf,
  deleteEmi,
  deleteTransaction,
  addLoan,
  deleteBill,
  deleteLoan,
  settleLoan,
  getBalances,
  paidMonths,
  pendingSplits,
  setCurrentBalance,
  settleSplit,
  updateTransaction,
} from '../src/core/ledger';
import {
  calculateEmi,
  computeMetrics,
  emiForecast,
  noSpendStreak,
  payBill,
  payEmi,
  sipValue,
} from '../src/core/metrics';
import { exportBackup, importBackup } from '../src/core/backup';
import { evaluate, formatINR, parseAmount } from '../src/core/money';
import type { AppState, TxDraft, TxType } from '../src/core/types';
import { draft, testState, TODAY } from './helpers';

const snapshot = (s: AppState) => Object.fromEntries(getBalances(s));

describe('balances', () => {
  it('moves money the right way for savings and cards', () => {
    const s = testState();
    addTransaction(s, draft({ amount: 100 }));
    expect(balanceOf(s, 'hdfc')).toBe(99900);
    addTransaction(s, draft({ amount: 100, accountId: 'cc' }));
    expect(balanceOf(s, 'cc')).toBe(5100);
    addTransaction(s, draft({ amount: 40, accountId: 'cc', type: 'refund' }));
    expect(balanceOf(s, 'cc')).toBe(5060);
    addTransaction(s, draft({ amount: 5060, type: 'transfer', toAccountId: 'cc' }));
    expect(balanceOf(s, 'cc')).toBe(0);
    expect(balanceOf(s, 'hdfc')).toBe(94840);
  });

  it('restores both accounts when a transfer is deleted', () => {
    const s = testState();
    const before = snapshot(s);
    const t = addTransaction(s, draft({ amount: 2000, type: 'transfer', toAccountId: 'cash' }));
    expect(balanceOf(s, 'cash')).toBe(3000);
    deleteTransaction(s, t.id);
    expect(snapshot(s)).toEqual(before);
  });

  it('removes the repayment when a settled split is deleted', () => {
    const s = testState();
    const before = snapshot(s);
    const t = addTransaction(
      s,
      draft({ amount: 2400, accountId: 'cc', split: { recoverable: 1800, person: 'Rahul' } }),
    );
    settleSplit(s, t.id, TODAY);
    expect(balanceOf(s, 'hdfc')).toBe(101800);
    expect(settleSplit(s, t.id, TODAY)).toBeUndefined();
    deleteTransaction(s, t.id);
    expect(snapshot(s)).toEqual(before);
  });

  it('reopens a split when its repayment is deleted', () => {
    const s = testState();
    const t = addTransaction(s, draft({ split: { recoverable: 50, person: 'Rahul' } }));
    const paid = settleSplit(s, t.id, TODAY)!;
    expect(pendingSplits(s)).toHaveLength(0);
    deleteTransaction(s, paid.id);
    expect(pendingSplits(s)).toHaveLength(1);
  });

  it('keeps a repayment in step with edits to its split', () => {
    const s = testState();
    const t = addTransaction(s, draft({ amount: 400, split: { recoverable: 300, person: 'Rahul' } }));
    settleSplit(s, t.id, TODAY);
    updateTransaction(s, t.id, { split: { recoverable: 200, person: 'Rahul' } });
    expect(balanceOf(s, 'hdfc')).toBe(100000 - 400 + 200);
    updateTransaction(s, t.id, { split: undefined });
    expect(balanceOf(s, 'hdfc')).toBe(100000 - 400);
  });

  it('ignores transactions from before the opening balance', () => {
    const s = testState();
    addTransaction(s, draft({ date: '2026-11-30' }));
    expect(balanceOf(s, 'hdfc')).toBe(100000);
  });

  it('sets the current balance exactly', () => {
    const s = testState();
    addTransaction(s, draft({ amount: 12.34 }));
    setCurrentBalance(s, 'hdfc', 500.5);
    expect(balanceOf(s, 'hdfc')).toBe(500.5);
  });

  it('returns to the start after any sequence of adds, edits and deletes', () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const ids = ['hdfc', 'sbi', 'cash', 'cc'];
    const types: TxType[] = ['expense', 'income', 'refund', 'transfer', 'adjustment'];
    const random = (): TxDraft => {
      const type = types[rand(5)]!;
      const from = rand(4);
      const amount = (rand(500000) + 1) / 100;
      return draft({
        type,
        amount,
        accountId: ids[from]!,
        toAccountId: type === 'transfer' ? ids[(from + 1 + rand(3)) % 4]! : undefined,
        split: type === 'expense' && rand(3) === 0 ? { recoverable: amount / 2, person: 'A' } : undefined,
      });
    };
    for (let round = 0; round < 30; round++) {
      const s = testState();
      const before = snapshot(s);
      for (let i = 0; i < 60; i++) {
        const pick = s.transactions[rand(Math.max(1, s.transactions.length))];
        const action = rand(5);
        if (action === 0 && pick) deleteTransaction(s, pick.id);
        else if (action === 1 && pick && pick.type !== 'settlement') updateTransaction(s, pick.id, random());
        else if (action === 2 && pick) settleSplit(s, pick.id, TODAY, ids[rand(4)]);
        else addTransaction(s, random());
      }
      while (s.transactions.length) deleteTransaction(s, s.transactions[rand(s.transactions.length)]!.id);
      expect(snapshot(s)).toEqual(before);
    }
  });

  it('rejects impossible transactions', () => {
    const s = testState();
    expect(() => addTransaction(s, draft({ amount: 0 }))).toThrow();
    expect(() => addTransaction(s, draft({ amount: NaN }))).toThrow();
    expect(() => addTransaction(s, draft({ type: 'transfer', toAccountId: 'hdfc' }))).toThrow();
  });
});

describe('metrics', () => {
  it('matches the demo figures and counts paid EMIs once', () => {
    const m = computeMetrics(demoState(TODAY), TODAY);
    expect(m).toMatchObject({
      net: 201270,
      liquid: 215550,
      cardDues: 14280,
      income: 112000,
      spent: 32781,
      safeToSpend: 127870,
      emiBurden: 18383,
      emiRemaining: 108232,
      lena: 2300,
      dena: 400,
      billsUnpaid: 2450,
      gullak: 60500,
    });
    expect(m.dailySafe).toBe(31967);
  });

  it('keeps the demo balances on any day of the year', () => {
    for (const day of ['2027-01-01', '2027-02-28', '2027-03-02', '2028-02-29', '2027-07-16'])
      expect(computeMetrics(demoState(day), day).net).toBe(201270);
  });

  it('does not change Safe to Spend when an expected EMI is paid', () => {
    const s = demoState(TODAY);
    const before = computeMetrics(s, TODAY).safeToSpend;
    payEmi(s, 'demo_emi_2', TODAY);
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(before);
  });

  it('records one payment per EMI per cycle, and undoes it on delete', () => {
    const s = demoState(TODAY);
    const emi = s.emis[1]!;
    const t = payEmi(s, emi.id, TODAY)!;
    expect(paidMonths(s, emi)).toBe(15);
    expect(payEmi(s, emi.id, TODAY)).toBeUndefined();
    deleteTransaction(s, t.id);
    expect(paidMonths(s, emi)).toBe(14);
    payEmi(s, emi.id, TODAY);
    expect(payEmi(s, emi.id, '2027-01-18')).toBeDefined();
  });

  it('works out finish months from what is still unpaid', () => {
    const m = computeMetrics(demoState(TODAY), TODAY);
    expect(m.emis.map((e) => e.monthsToFinish)).toEqual([4, 9, 1]);
    expect(m.emis.map((e) => e.overdue)).toEqual([false, true, false]);
    expect(emiForecast(m.activeEmis)).toEqual([10050, 18383, 15183, 15183, 15183, 6850]);
    const owed = m.activeEmis.reduce((n, e) => n + e.remaining * e.emi.monthlyAmount, 0);
    expect(emiForecast(m.activeEmis, 24).reduce((a, b) => a + b, 0)).toBe(owed);
  });

  it('keeps past payments when an EMI is removed', () => {
    const s = demoState(TODAY);
    const net = computeMetrics(s, TODAY).net;
    deleteEmi(s, 'demo_emi_1');
    expect(computeMetrics(s, TODAY).net).toBe(net);
  });

  it('takes everything already promised off Safe to Spend, and never goes below zero', () => {
    const s = testState();
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(146000);
    s.goals.push({ id: 'g', name: 'Goa', target: 9000, saved: 6000, createdAt: 0 });
    addLoan(s, { person: 'A', direction: 'dena', amount: 500, note: '' }, TODAY);
    addLoan(s, { person: 'B', direction: 'lena', amount: 900, note: '' }, TODAY);
    s.bills.push({ id: 'b', name: 'Wi-Fi', amount: 1000, dueDay: 10, accountId: 'hdfc', createdAt: 0 });
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(138500);
    payBill(s, 'b', TODAY);
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(138500);
    s.goals[0]!.saved = 999999;
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(0);
  });

  it('calculates EMIs', () => {
    expect(calculateEmi(50000, 12, 12)).toEqual({ monthly: 4442, interest: 3309 });
    expect(calculateEmi(12000, 0, 12)).toEqual({ monthly: 1000, interest: 0 });
  });
});

it('formats and reads rupees', () => {
  expect(formatINR(201270)).toBe('₹2,01,270');
  expect(formatINR(-1500)).toBe('-₹1,500');
  expect(formatINR(540.5)).toBe('₹541');
  expect(formatINR(540.5, { paise: true })).toBe('₹540.50');
  expect(parseAmount('1,42,310.50')).toBe(142310.5);
  expect(parseAmount('12abc')).toBeNull();
  expect(parseAmount('')).toBeNull();
});

it('works out typed sums without running them as code', () => {
  expect(evaluate('120+45×2')).toBe(210);
  expect(evaluate('1,000 − 250 ÷ 2')).toBe(875);
  expect(evaluate('0.1+0.2')).toBe(0.3);
  for (const bad of ['', '5+', '5/0', '--5', 'alert(1)', '2**9']) expect(evaluate(bad)).toBeNull();
});

describe('bills', () => {
  const withBill = () => {
    const s = testState();
    s.bills.push({
      id: 'b',
      name: 'Jio Fiber',
      amount: 1178,
      dueDay: 5,
      accountId: 'hdfc',
      createdAt: 0,
    });
    return s;
  };
  const status = (s: AppState, day = TODAY) => computeMetrics(s, day).bills[0]!;

  it('pays once per cycle and reopens when the payment is deleted', () => {
    const s = withBill();
    expect(status(s)).toMatchObject({ paid: false, overdue: true, due: '2026-12-05' });
    const paid = payBill(s, 'b', TODAY)!;
    expect(paid.linked).toBe(false);
    expect(balanceOf(s, 'hdfc')).toBe(100000 - 1178);
    expect(payBill(s, 'b', TODAY)).toBeUndefined();
    expect(status(s, '2027-01-02')).toMatchObject({ paid: false, overdue: false });
    deleteTransaction(s, paid.tx.id);
    expect(status(s).paid).toBe(false);
  });

  it('links a payment already in the list instead of counting it twice', () => {
    const s = withBill();
    addTransaction(s, draft({ title: 'Lunch', amount: 1178 }));
    const sms = addTransaction(s, draft({ title: 'JIO PAYMENTS', amount: 1178 }));
    expect(payBill(s, 'b', TODAY)).toMatchObject({ linked: true, tx: { id: sms.id } });
    expect(s.transactions).toHaveLength(2);
  });

  it('keeps past payments when a bill is removed', () => {
    const s = withBill();
    payBill(s, 'b', TODAY);
    deleteBill(s, 'b');
    expect(s.transactions).toHaveLength(1);
    expect(s.transactions[0]!.billId).toBeUndefined();
  });
});

describe('udhaar', () => {
  it.each([
    ['lena', 99500],
    ['dena', 100500],
  ] as const)('moves %s money out and back', (direction, after) => {
    const s = testState();
    const loan = addLoan(s, { person: 'Priya', direction, amount: 500, note: '' }, TODAY, 'hdfc');
    expect(balanceOf(s, 'hdfc')).toBe(after);
    expect(settleLoan(s, loan.id, TODAY, 'hdfc')).toBe(true);
    expect(settleLoan(s, loan.id, TODAY, 'hdfc')).toBe(false);
    expect(balanceOf(s, 'hdfc')).toBe(100000);
    expect(computeMetrics(s, TODAY)).toMatchObject({ income: 0, spent: 0, lena: 0, dena: 0 });
    deleteTransaction(s, s.transactions.at(-1)!.id);
    expect(loan.settledOn).toBeUndefined();
    deleteLoan(s, loan.id);
    expect(s.transactions).toHaveLength(1);
  });

  it('can be noted without touching any balance', () => {
    const s = testState();
    const loan = addLoan(s, { person: 'Priya', direction: 'lena', amount: 500, note: '' }, TODAY);
    settleLoan(s, loan.id, TODAY);
    expect(s.transactions).toHaveLength(0);
  });
});

it('counts days since the last chosen spend', () => {
  const s = testState();
  expect(noSpendStreak(s, TODAY)).toBe(27);
  addTransaction(s, draft({ date: '2026-12-25' }));
  addTransaction(s, draft({ date: '2026-12-27', category: 'Bills' }));
  expect(noSpendStreak(s, TODAY)).toBe(3);
});

it('estimates a SIP', () => {
  expect(sipValue({ monthly: 10000, rate: 12, years: 10 })).toBe(2323391);
  expect(sipValue({ monthly: 1000, rate: 0, years: 2 })).toBe(24000);
});

describe('backups', () => {
  it('keeps bills, udhaar, goals and preferences', () => {
    const s = demoState(TODAY);
    s.profile.vibe = 'marathi';
    s.profile.led = 'cyan';
    s.sip.monthly = 2500;
    const back = importBackup(exportBackup(s));
    for (const key of ['bills', 'loans', 'goals', 'impulses', 'game', 'sip'] as const)
      expect(back[key]).toEqual(s[key]);
    expect(back.profile).toMatchObject({ vibe: 'marathi', led: 'cyan' });
    expect(snapshot(back)).toEqual(snapshot(s));
  });

  it('reads a version 0.1.0 backup, which has none of them', () => {
    const file = JSON.parse(exportBackup(testState())) as {
      version: number;
      state: Record<string, unknown> & { profile: Record<string, unknown> };
    };
    file.version = 1;
    for (const key of ['bills', 'loans', 'goals', 'sip']) delete file.state[key];
    for (const key of ['led', 'vibe', 'tourSeen']) delete file.state.profile[key];
    const back = importBackup(JSON.stringify(file));
    expect(back).toMatchObject({ bills: [], loans: [], goals: [], profile: { led: 'orange' } });
    expect(snapshot(back)).toEqual(snapshot(testState()));
  });
});
