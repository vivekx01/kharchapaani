import { describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/core/backup';
import { demoState } from '../src/core/demo';
import { acceptReview, ingestSms, ingestStatement } from '../src/core/ingest';
import { addTransaction, balanceOf, getBalances, settlementOf } from '../src/core/ledger';
import { computeMetrics } from '../src/core/metrics';
import { at, draft, testState, TODAY } from './helpers';

const sms = (text: string, time = '12:00', day = TODAY) => ({ text, at: at(day, time) });
const debit = (amount: number, ref: string, mask = '4821', tail = '') =>
  `Rs ${amount} debited from A/c XX${mask} to RAVI STORES on 28-12-26. Ref ${ref}.${tail}`;

describe('ingestSms', () => {
  it('adds a clear match once, however often it is delivered', () => {
    const s = testState();
    const m = sms(debit(250, '100000000001'));
    expect(ingestSms(s, [m, m])).toMatchObject({ added: 1, duplicates: 1 });
    expect(ingestSms(s, [m])).toMatchObject({ added: 0, duplicates: 1 });
    expect(balanceOf(s, 'hdfc')).toBe(99750);
    expect(s.transactions[0]).toMatchObject({ title: 'Ravi Stores', source: 'sms', date: TODAY });
  });

  it('does not bring back a deleted transaction', () => {
    const s = testState();
    const m = sms(debit(250, '100000000001'));
    ingestSms(s, [m]);
    s.transactions = [];
    expect(ingestSms(s, [m]).added).toBe(0);
  });

  it('sends unknown accounts to review and learns the digits', () => {
    const s = testState();
    expect(ingestSms(s, [sms(debit(250, '100000000001', '5555'))])).toMatchObject({ added: 0, review: 1 });
    expect(balanceOf(s, 'hdfc')).toBe(100000);
    const item = s.review[0]!;
    acceptReview(s, item.id, { ...item.draft!, accountId: 'sbi' }, 'sbi');
    expect(s.review).toHaveLength(0);
    expect(balanceOf(s, 'sbi')).toBe(49750);
    expect(ingestSms(s, [sms(debit(100, '100000000002', '5555'))]).added).toBe(1);
    expect(balanceOf(s, 'sbi')).toBe(49650);
  });

  it('asks about something already typed in by hand', () => {
    const s = testState();
    addTransaction(s, draft({ amount: 250 }));
    expect(ingestSms(s, [sms(debit(250, '100000000001'))])).toMatchObject({ added: 0, review: 1 });
  });

  it('corrects the balance to what the bank reports, but never from an older message', () => {
    const s = testState();
    ingestSms(s, [sms(debit(250, '100000000001', '4821', ' Avl Bal: Rs 90,000.00'), '12:00')]);
    expect(balanceOf(s, 'hdfc')).toBe(90000);
    ingestSms(s, [sms(debit(10, '100000000002', '4821', ' Avl Bal: Rs 95,000.00'), '09:00')]);
    expect(balanceOf(s, 'hdfc')).toBe(89990);
    expect(computeMetrics(s, TODAY).spent).toBe(260);
  });

  it('leaves balances alone for messages older than the account', () => {
    const s = testState();
    const r = ingestSms(s, [
      sms(debit(250, '100000000001', '4821', ' Avl Bal: Rs 1.00'), '12:00', '2026-11-20'),
    ]);
    expect(r).toMatchObject({ added: 1, balancesSynced: 0 });
    expect(balanceOf(s, 'hdfc')).toBe(100000);
  });

  it('joins both sides of a transfer between your own accounts', () => {
    const s = testState();
    ingestSms(s, [
      sms(debit(5000, '100000000001')),
      sms('Rs 5000 credited to A/c XX9104 on 28-12-26 from SELF. Ref 100000000001.', '12:01'),
    ]);
    expect(s.transactions).toHaveLength(1);
    expect(s.transactions[0]).toMatchObject({ type: 'transfer', accountId: 'hdfc', toAccountId: 'sbi' });
    expect([balanceOf(s, 'hdfc'), balanceOf(s, 'sbi')]).toEqual([95000, 55000]);
    expect(computeMetrics(s, TODAY)).toMatchObject({ income: 0, spent: 0 });
  });

  it('does not count a card bill as spending', () => {
    const s = testState();
    ingestSms(s, [
      sms('Rs 5000 debited from A/c XX4821 to CRED on 28-12-26. Ref 100000000001.'),
      sms('Payment of Rs 5,000 received towards your Credit Card ending 7742.', '12:05'),
    ]);
    expect(s.transactions).toHaveLength(1);
    expect(balanceOf(s, 'cc')).toBe(0);
    expect(computeMetrics(s, TODAY).spent).toBe(0);
  });

  it('moves ATM withdrawals into cash', () => {
    const s = testState();
    ingestSms(s, [sms('Rs.2000 withdrawn from A/c x4821 at MG ROAD ATM on 28-12-26.')]);
    expect(balanceOf(s, 'cash')).toBe(3000);
  });

  it('matches EMI debits once per cycle', () => {
    const s = demoState(TODAY);
    const text = (ref: string) =>
      `Rs. 6,850.00 debited from A/c XX9104 towards NACH-Bajaj Finance EMI. UTR ${ref}.`;
    expect(ingestSms(s, [sms(text('9981223401'))]).emisMatched).toBe(1);
    expect(computeMetrics(s, TODAY).emis[1]).toMatchObject({ paid: 15, paidThisCycle: true });
    expect(ingestSms(s, [sms(text('9981223402'))])).toMatchObject({ added: 0, review: 1 });
  });
});

describe('ingestStatement', () => {
  const row = { date: TODAY, description: 'Coffee', amount: 120, incoming: false };

  it('keeps identical rows in one file but skips a re-import', () => {
    const s = testState();
    expect(ingestStatement(s, [row, row], 'hdfc').added).toBe(2);
    expect(ingestStatement(s, [row, row], 'hdfc')).toMatchObject({ added: 0, duplicates: 2 });
  });

  it('skips rows already captured by SMS or by hand, one each', () => {
    const s = testState();
    ingestSms(s, [sms(debit(250, '100000000001'))]);
    addTransaction(s, draft({ amount: 120 }));
    const upi = { ...row, amount: 250, description: 'UPI-100000000001', ref: '100000000001' };
    expect(ingestStatement(s, [upi, row, row], 'hdfc')).toMatchObject({ added: 1, duplicates: 2 });
  });
});

describe('backup', () => {
  it('round-trips everything', () => {
    const s = demoState(TODAY);
    ingestSms(s, [sms(debit(250, '100000000001', '5555'))]);
    expect(importBackup(exportBackup(s))).toEqual(s);
  });

  it('imports the web prototype format with the same balances', () => {
    const s = importBackup(
      JSON.stringify({
        demoMode: false,
        profile: { name: 'A', theme: 'notboring', salaryCycleDay: 1, monthlyBudget: 1000 },
        seenRefs: ['X'],
        accounts: [
          {
            id: 'a',
            name: 'Bank',
            short: 'BANK',
            type: 'savings',
            mask: '1111',
            balance: 900,
            color: '#1D4ED8',
          },
          { id: 'c', name: 'Card', short: 'CC', type: 'credit', mask: '2222', balance: 400, limit: 1000 },
        ],
        transactions: [
          {
            id: 't',
            title: 'Dinner',
            amount: 400,
            type: 'expense',
            category: 'Food',
            date: TODAY,
            accountId: 'c',
            isSplit: true,
            recoverableAmount: 300,
            splitPerson: 'R',
            splitSettled: true,
          },
        ],
        emis: [
          {
            id: 'e',
            name: 'Phone',
            lender: 'X',
            monthlyAmount: 100,
            totalMonths: 6,
            paidMonths: 2,
            debitDay: 5,
          },
        ],
      }),
    );
    expect(Object.fromEntries(getBalances(s))).toEqual({ a: 900, c: 400 });
    expect(settlementOf(s, 't')?.amount).toBe(300);
    expect(s.emis[0]?.paidBefore).toBe(2);
    expect(s.profile.theme).toBe('tactile');
  });

  it('discards unsafe values', () => {
    const s = importBackup(
      JSON.stringify({
        accounts: [{ id: 'a', name: 'B', type: 'evil', color: 'red;background:url(x)', balance: 'NaN' }],
        transactions: [{ id: 't', amount: 5, date: 'yesterday', accountId: 'a' }, null, 3],
        emis: [],
      }),
    );
    expect(s.accounts[0]).toMatchObject({ type: 'savings', color: '#0284C7' });
    expect(s.transactions).toEqual([]);
  });

  it.each(['nope', '[]', '{}', '{"app":"kharchapaani","version":99,"state":{}}'])('rejects %s', (json) =>
    expect(() => importBackup(json)).toThrow(),
  );
});
