import { describe, expect, it } from 'vitest';
import {
  addDays,
  debitDateInCycle,
  formatShortDate,
  getCycle,
  monthLabel,
  parseIndianDate,
} from '../src/core/dates';

describe('getCycle', () => {
  it.each([
    ['2026-12-28', 1, '2026-12-01', '2026-12-31', 4],
    ['2026-12-28', 25, '2026-12-25', '2027-01-24', 28],
    ['2027-01-10', 25, '2026-12-25', '2027-01-24', 15],
    ['2026-12-31', 1, '2026-12-01', '2026-12-31', 1],
    // Payday on the 31st falls back to the last day of shorter months.
    ['2027-02-28', 31, '2027-02-28', '2027-03-30', 31],
    ['2027-02-27', 31, '2027-01-31', '2027-02-27', 1],
    ['2028-02-29', 30, '2028-02-29', '2028-03-29', 30],
  ])('%s paid on %i', (today, day, start, end, daysLeft) => {
    expect(getCycle(today, day)).toEqual({ start, end, daysLeft });
  });

  it('covers every day of two years without gaps or overlaps', () => {
    for (const payday of [1, 15, 28, 29, 30, 31]) {
      let previous = getCycle('2027-01-01', payday);
      for (let d = '2027-01-02'; d < '2029-01-01'; d = addDays(d, 1)) {
        const c = getCycle(d, payday);
        expect(d >= c.start && d <= c.end && c.daysLeft >= 1).toBe(true);
        if (c.start !== previous.start) expect(c.start).toBe(addDays(previous.end, 1));
        previous = c;
      }
    }
  });
});

it('places a monthly debit inside the cycle', () => {
  const c = getCycle('2027-01-10', 25);
  expect(debitDateInCycle(c, 28)).toBe('2026-12-28');
  expect(debitDateInCycle(c, 5)).toBe('2027-01-05');
  expect(debitDateInCycle(getCycle('2027-02-10', 1), 31)).toBe('2027-02-28');
});

it('labels dates relative to the real today, not a fixed one', () => {
  expect(formatShortDate('2026-12-28', '2026-12-28')).toBe('Today');
  expect(formatShortDate('2026-12-28', '2026-12-29')).toBe('Yesterday');
  expect(formatShortDate('2026-12-31', '2027-01-01')).toBe('Yesterday');
  expect(monthLabel('2026-12-28', 4)).toBe('Apr 2027');
});

it.each([
  ['28/12/26', '2026-12-28'],
  ['28-12-2026', '2026-12-28'],
  ['2026-12-28', '2026-12-28'],
  ['28 Dec 2026', '2026-12-28'],
  ['28-DEC-26', '2026-12-28'],
  ['28Dec26', '2026-12-28'],
  ['05/06/2026', '2026-06-05'],
  ['31/02/2026', null],
  ['12/28/2026', null],
  ['hello', null],
])('parses %s', (raw, iso) => expect(parseIndianDate(raw)).toBe(iso));
