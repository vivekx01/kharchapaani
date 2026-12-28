import { describe, expect, it } from 'vitest';
import { autoCategorize } from '../src/core/categories';
import { parseStatement } from '../src/core/parse/csv';
import { parseQuickEntry } from '../src/core/parse/quick';
import { parseBankSms, splitMessages } from '../src/core/parse/sms';

describe('parseQuickEntry', () => {
  it.each([
    ['Swiggy 340', 'Swiggy', 340],
    ['7up 40', '7up', 40],
    ['1mg 250', '1mg', 250],
    ['iPhone 16 case 499', 'IPhone 16 case', 499],
    ['₹1,250.50 petrol', 'Petrol', 1250.5],
    ['rs 90 for 2 chai', 'For 2 chai', 90],
    ['rent 22k', 'Rent', 22000],
    ['340', 'Quick spend', 340],
  ])('%s', (raw, title, amount) => expect(parseQuickEntry(raw)).toMatchObject({ title, amount }));

  it('reads splits, cash, refunds and income', () => {
    expect(parseQuickEntry('Dinner 2400 split 4')).toMatchObject({
      title: 'Dinner',
      amount: 2400,
      ways: 4,
      category: 'Food',
    });
    expect(parseQuickEntry('split 3 ways cab 600')).toMatchObject({ amount: 600, ways: 3 });
    expect(parseQuickEntry('parcel 60 cash')).toMatchObject({ cash: true, category: 'Cash' });
    expect(parseQuickEntry('cashew 200')).toMatchObject({ cash: false });
    expect(parseQuickEntry('Zomato refund 220')).toMatchObject({ type: 'refund', title: 'Zomato' });
    expect(parseQuickEntry('salary 90000')).toMatchObject({ type: 'income', category: 'Income' });
  });

  it.each(['', 'chai', '7up', 'tea 0'])('rejects "%s"', (raw) => expect(parseQuickEntry(raw)).toBeNull());
});

it.each([
  ['chocolate', 'UPI/Transfers'],
  ['Ola ride', 'Transport'],
  ['premium plan', 'UPI/Transfers'],
  ['media kit', 'UPI/Transfers'],
  ['SWIGGYINSTAMART', 'Food'],
  ['Apollo Pharmacy', 'Health'],
  ['House rent', 'Bills'],
])('categorises %s', (text, category) => expect(autoCategorize(text)).toBe(category));

/* Every message below is invented, in the style banks use. */
describe('parseBankSms', () => {
  it.each([
    [
      'Sent Rs.540.00\nFrom HDFC Bank A/C x4821\nTo SWIGGY LIMITED\nOn 28/12/26\nRef 100000000001\nNot You?\nCall 18000000000/SMS BLOCK UPI to 7300000000',
      { kind: 'debit', amount: 540, mask: '4821', merchant: 'Swiggy Limited', ref: '100000000001' },
    ],
    [
      'HDFC Bank: Rs. 540.00 debited from A/c XX4821 to VPA swiggy@axisbank. Ref No 100000000002. Avl Bal: Rs. 1,42,310.00',
      {
        kind: 'debit',
        amount: 540,
        mask: '4821',
        merchant: 'Swiggy',
        ref: '100000000002',
        balance: 142310,
        mode: 'UPI',
      },
    ],
    [
      'Dear UPI user A/C X9104 debited by 250.0 on date 28Dec26 trf to RAVI STORES Refno 100000000003. If not u? call 1800000000. -SBI',
      { kind: 'debit', amount: 250, mask: '9104', merchant: 'Ravi Stores', ref: '100000000003' },
    ],
    [
      'Dear SBI User, your A/c X9104-credited by Rs.500 on 28Dec26 transfer from ASHA K Ref No 100000000004 -SBI',
      { kind: 'credit', amount: 500, mask: '9104', merchant: 'Asha K', ref: '100000000004' },
    ],
    [
      'ICICI Bank Acct XX123 debited for Rs 240.00 on 28-Dec-26; ZOMATO credited. UPI:100000000005. Call 18000000 for dispute.',
      { kind: 'debit', amount: 240, mask: '123', merchant: 'Zomato', ref: '100000000005' },
    ],
    [
      'Spent Rs.1299 On HDFC Bank Card 7742 At AMAZON On 2026-12-28:13:02:11. Not You? Call 1800000000',
      { kind: 'debit', amount: 1299, mask: '7742', merchant: 'Amazon', mode: 'Card' },
    ],
    [
      'INR 450.00 spent using ICICI Bank Card XX7742 on 28-Dec-26 on BLINKIT. Avl Limit: INR 1,20,000.00.',
      { kind: 'debit', amount: 450, mask: '7742', merchant: 'Blinkit', mode: 'Card' },
    ],
    [
      'Rs.2000 withdrawn from HDFC Bank A/c x4821 at MG ROAD ATM on 28-12-26. Avl bal Rs.98,000.00',
      { kind: 'atm', amount: 2000, mask: '4821', balance: 98000 },
    ],
    [
      'Update! INR 1,12,000.00 deposited in HDFC Bank A/c XX4821 on 01-DEC-26 for NEFT ACME PAYROLL. Avl bal INR 2,10,000.00.',
      { kind: 'credit', amount: 112000, mask: '4821', balance: 210000 },
    ],
    [
      'SBI: Rs. 6,850.00 debited from A/c XX9104 towards NACH-Bajaj Finance EMI. UTR 9981223401. Avl Bal: Rs. 61,550',
      {
        kind: 'debit',
        amount: 6850,
        mask: '9104',
        merchant: 'Bajaj Finance EMI',
        ref: '9981223401',
        balance: 61550,
        mode: 'NACH',
      },
    ],
    [
      'Payment of Rs 14,280.00 received towards your HDFC Bank Credit Card ending 7742 on 28-12-26.',
      { kind: 'card-payment', amount: 14280, mask: '7742' },
    ],
    [
      'Refund of Rs.220.00 from ZOMATO credited to your HDFC Bank A/c XX4821 on 28-12-26.',
      { kind: 'refund', amount: 220, mask: '4821', merchant: 'Zomato' },
    ],
    [
      'Avl Bal Rs 5,000.00 in A/c XX4821 after Rs 100.00 debited at CAFE on 28-12-26',
      { kind: 'debit', amount: 100, balance: 5000 },
    ],
  ])('%s', (text, expected) => expect(parseBankSms(text)).toMatchObject(expected));

  it('never reads a credit limit as a balance', () => {
    expect(
      parseBankSms('INR 450 spent using Card XX7742 on 28-Dec-26 on BLINKIT. Avl Limit: INR 1,20,000')
        ?.balance,
    ).toBeUndefined();
  });

  it('reads newly booked EMIs', () => {
    expect(
      parseBankSms('ICICI Bank: Your No-Cost EMI booked for Rs. 4,200 for 6 months on Amazon.'),
    ).toMatchObject({
      kind: 'emi-booked',
      amount: 4200,
      months: 6,
      merchant: 'Amazon',
    });
  });

  it.each([
    '123456 is your OTP for a transaction of Rs 540.00 at SWIGGY. Do not share it.',
    'Rs 499.00 will be debited from A/c XX4821 on 30-12-26 for NETFLIX autopay.',
    'RAVI has requested money from you. Rs 200 will be debited on approving.',
    'Your transaction of Rs 1,200 on Card XX7742 was declined.',
    'Your HDFC Bank Credit Card XX7742 statement is ready. Total due Rs 14,280. Pay by 05-01-27.',
    'You are eligible for a pre-approved loan of Rs 5,00,000. Apply now!',
    'Your A/c XX4821 KYC is complete.',
    'Meeting moved to 5pm',
  ])('ignores: %s', (text) => expect(parseBankSms(text)).toBeNull());

  it('splits pasted text without breaking multi-line messages', () => {
    expect(splitMessages('Sent Rs.540\nFrom A/C x4821\nTo SWIGGY')).toHaveLength(1);
    expect(splitMessages('Rs 1 debited\nRs 2 debited')).toHaveLength(2);
    expect(splitMessages('Sent Rs.1\nTo A\n\nSent Rs.2\nTo B')).toHaveLength(2);
    expect(splitMessages('  ')).toEqual([]);
  });

  it('stays fast on hostile input', () => {
    const start = performance.now();
    for (const s of [
      'a '.repeat(20000),
      'to '.repeat(20000),
      '1,'.repeat(40000),
      'Rs 1 debited to ' + 'x'.repeat(40000),
    ])
      parseBankSms(s);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('parseStatement', () => {
  it('reads an HDFC-style export with a preamble and quoted commas', () => {
    const csv = [
      'Account No,XX4821',
      '',
      'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      '01/12/26,"NEFT CR-ACME, PAYROLL",N1,01/12/26,,"1,12,000.00","2,10,000.00"',
      '03/12/26,UPI-RAVI STORES-100000000009,0000100000000009,03/12/26,250.00,,"2,09,750.00"',
      'Total,,,,250.00,112000.00,',
    ].join('\r\n');
    expect(parseStatement(csv)).toEqual({
      rows: [
        { date: '2026-12-01', description: 'NEFT CR-ACME, PAYROLL', amount: 112000, incoming: true },
        {
          date: '2026-12-03',
          description: 'UPI-RAVI STORES-100000000009',
          amount: 250,
          incoming: false,
          ref: '100000000009',
        },
      ],
      unreadable: 1,
    });
  });

  it('does not mistake "Description" for a credit column', () => {
    const r = parseStatement('Date,Description,Debit,Credit\n2026-12-28,Coffee,120,');
    expect(r?.rows).toEqual([{ date: '2026-12-28', description: 'Coffee', amount: 120, incoming: false }]);
  });

  it('reads a single amount column with a Dr/Cr marker', () => {
    const r = parseStatement(
      'Txn Date,Remarks,Amount,Dr/Cr\n28 Dec 2026,Coffee,120.50,DR\n28 Dec 2026,Interest,10,CR',
    );
    expect(r?.rows.map((x) => [x.amount, x.incoming])).toEqual([
      [120.5, false],
      [10, true],
    ]);
  });

  it('rejects files that are not statements', () => {
    expect(parseStatement('hello,world\n1,2')).toBeNull();
    expect(parseStatement('')).toBeNull();
  });
});
