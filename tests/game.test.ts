import { describe, expect, it } from 'vitest';
import { getCycle } from '../src/core/dates';
import {
  addXp,
  closeDay,
  freezeReady,
  hoursLeft,
  levelInfo,
  MAX_LEVEL,
  salaryNudge,
  saveToGoal,
  skipImpulse,
  useFreeze,
  weekWrapped,
  xpForLevel,
} from '../src/core/game';
import { addLoan, addTransaction, balanceOf, emiPayments } from '../src/core/ledger';
import { billStatus, computeMetrics, noSpendStreak, payBill, payEmi, undoEmi } from '../src/core/metrics';
import type { Bill, Emi } from '../src/core/types';
import { at, draft, testState, TODAY } from './helpers';

const goal = () => ({ id: 'g', name: 'Goa', target: 9000, saved: 0, createdAt: 0 });

describe('levels', () => {
  it('climbs one level at a time and stops at the top', () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, into: 0, needed: 200, rank: 'Starter' });
    expect(levelInfo(199).level).toBe(1);
    expect(levelInfo(200)).toMatchObject({ level: 2, into: 0, needed: 250 });
    let total = 0;
    for (let l = 1; l < MAX_LEVEL; l++) total += xpForLevel(l);
    expect(levelInfo(total - 1).level).toBe(99);
    expect(levelInfo(total * 5)).toMatchObject({ level: 100, percent: 100, rank: 'Wealth Master' });
  });

  it('reports a new level once, and never goes below zero', () => {
    const s = testState();
    expect(addXp(s, 199)).toBeNull();
    expect(addXp(s, 10)).toBe(2);
    expect(addXp(s, 10)).toBeNull();
    addXp(s, -9999);
    expect(s.game.xp).toBe(0);
  });
});

describe('quests', () => {
  it('judges a day only once it is over', () => {
    const s = testState();
    expect(closeDay(s, TODAY)).toBe(0);
    expect(closeDay(s, TODAY)).toBe(0);
    expect(closeDay(s, '2026-12-29')).toBe(50);
    addTransaction(s, draft({ date: '2026-12-29' }));
    expect(closeDay(s, '2026-12-30')).toBe(0);
    expect(s.game.xp).toBe(50);
  });

  it('gives nothing if the clock moves back', () => {
    const s = testState();
    closeDay(s, TODAY);
    expect(closeDay(s, '2026-12-01')).toBe(0);
  });

  it('rewards a week that ends without udhaar', () => {
    const s = testState();
    s.game.day = '2027-01-03'; // Sunday
    expect(closeDay(s, '2027-01-04')).toBe(130);
    addLoan(s, { person: 'A', direction: 'lena', amount: 10, note: '' }, TODAY);
    s.game.day = '2027-01-10';
    expect(closeDay(s, '2027-01-11')).toBe(50);
  });

  it('gives goal XP once a day', () => {
    const s = testState();
    const g = goal();
    expect(saveToGoal(s, g, 500, TODAY)).toBe(40);
    expect(saveToGoal(s, g, 500, TODAY)).toBe(0);
    expect(g.saved).toBe(1000);
  });
});

it('freezes a spending day once a month', () => {
  const s = testState();
  addTransaction(s, draft({ date: '2026-12-20' }));
  addTransaction(s, draft({ date: TODAY }));
  expect(noSpendStreak(s, TODAY)).toBe(0);
  expect(useFreeze(s, TODAY)).toBe(TODAY);
  expect(noSpendStreak(s, TODAY)).toBe(8);
  expect(useFreeze(s, TODAY)).toBeNull();
  expect(freezeReady(s, '2027-01-01')).toBe(true);
});

describe('impulse shield', () => {
  it('counts down 24 hours', () => {
    const item = { id: 'i', name: 'Shoes', amount: 1, createdAt: at(TODAY) };
    expect(hoursLeft(item, at(TODAY))).toBe(24);
    expect(hoursLeft(item, at(TODAY) + 86_400_000)).toBe(0);
  });

  it('never sets aside more than is safe to spend', () => {
    const s = testState();
    s.goals.push(goal());
    const safe = computeMetrics(s, TODAY).safeToSpend;
    s.impulses.push({ id: 'i', name: 'Car', amount: safe * 3, createdAt: 0 });
    expect(skipImpulse(s, 'i', TODAY)?.saved).toBe(safe);
    expect(s.impulses).toEqual([]);
    expect(computeMetrics(s, TODAY).safeToSpend).toBe(0);
  });

  it('works without a goal', () => {
    const s = testState();
    s.impulses.push({ id: 'i', name: 'Shoes', amount: 100, createdAt: 0 });
    expect(skipImpulse(s, 'i', TODAY)?.saved).toBe(0);
  });
});

it('suggests saving only just after payday, until answered', () => {
  const s = testState();
  expect(salaryNudge(s, '2026-12-02')).toBe(false);
  s.goals.push(goal());
  expect(salaryNudge(s, '2026-12-05')).toBe(true);
  expect(salaryNudge(s, '2026-12-06')).toBe(false);
  s.game.salaryCycle = '2026-12-01';
  expect(salaryNudge(s, '2026-12-05')).toBe(false);
  expect(salaryNudge(s, '2027-01-01')).toBe(true);
});

it('wraps up seven days, counting only your own share', () => {
  const s = testState();
  addTransaction(s, draft({ amount: 900, date: '2026-12-21' }));
  addTransaction(s, draft({ amount: 300, date: '2026-12-22', split: { recoverable: 200, person: 'A' } }));
  addTransaction(s, draft({ amount: 300, category: 'Shopping' }));
  addTransaction(s, draft({ amount: 5000, type: 'income' }));
  expect(weekWrapped(s, TODAY)).toMatchObject({ total: 400, top: { category: 'Shopping', percent: 75 } });
  expect(weekWrapped(testState(), TODAY).top).toBeNull();
});

it('adds up regretted spending in this cycle', () => {
  const s = testState();
  addTransaction(s, draft({ amount: 300, mood: 'regret' }));
  addTransaction(s, draft({ amount: 300, mood: 'worth' }));
  addTransaction(s, draft({ amount: 300, mood: 'regret', date: '2026-11-20' }));
  expect(computeMetrics(s, TODAY).regretted).toBe(300);
});

describe('undoing an EMI payment', () => {
  const emi = (patch: Partial<Emi> = {}): Emi => ({
    id: 'e',
    name: 'Phone',
    lender: '',
    emiType: 'Bank NACH',
    accountId: 'hdfc',
    monthlyAmount: 1000,
    totalMonths: 12,
    paidBefore: 3,
    debitDay: 5,
    createdAt: 0,
    ...patch,
  });
  const status = (s: ReturnType<typeof testState>) => computeMetrics(s, TODAY).emis[0]!;

  it('deletes a payment the app recorded', () => {
    const s = testState();
    s.emis.push(emi());
    payEmi(s, 'e', TODAY);
    expect(undoEmi(s, 'e', TODAY)).toBe(true);
    expect(s.transactions).toEqual([]);
    expect(balanceOf(s, 'hdfc')).toBe(100000);
  });

  it('keeps a payment that came from the bank', () => {
    const s = testState();
    s.emis.push(emi());
    addTransaction(s, draft({ amount: 1000, source: 'sms', emiId: 'e' }));
    expect(undoEmi(s, 'e', TODAY)).toBe(false);
    expect(s.transactions).toHaveLength(1);
    expect(emiPayments(s, 'e')).toEqual([]);
  });

  it('takes back one marked as paid when it was added', () => {
    const s = testState();
    s.emis.push(emi({ alreadyPaidOn: TODAY }));
    expect(status(s)).toMatchObject({ paid: 3, paidThisCycle: true });
    undoEmi(s, 'e', TODAY);
    expect(status(s)).toMatchObject({ paid: 2, paidThisCycle: false });
  });
});

describe('dated bills', () => {
  const bill = (patch: Partial<Bill>): Bill => ({
    id: 'b',
    name: 'Insurance',
    amount: 900,
    dueDay: 5,
    accountId: 'hdfc',
    createdAt: 0,
    ...patch,
  });
  const status = (b: Bill, today: string, s = testState()) => billStatus(s, b, today, getCycle(today, 1));

  it('starts a monthly bill on its first date, not in the past', () => {
    const b = bill({ startsOn: '2027-01-05' });
    expect(status(b, TODAY)).toMatchObject({ due: '2027-01-05', overdue: false, later: true });
    expect(status(b, '2027-01-02')).toMatchObject({ due: '2027-01-05', later: false });
    expect(status(b, '2027-02-02').due).toBe('2027-02-05');
    const s = testState();
    s.bills.push(b);
    expect(computeMetrics(s, TODAY).billsUnpaid).toBe(0);
    expect(payBill(s, 'b', TODAY)).toBeUndefined();
  });

  it('asks for a one-time bill once, and keeps it until paid', () => {
    const s = testState();
    s.bills.push(bill({ startsOn: '2026-12-05', once: true }));
    expect(computeMetrics(s, '2027-01-20')).toMatchObject({ billsUnpaid: 900 });
    payBill(s, 'b', '2027-01-20');
    expect(computeMetrics(s, '2027-01-21').bills[0]!.paid).toBe(true);
    expect(computeMetrics(s, '2027-02-02').bills).toEqual([]);
  });
});
