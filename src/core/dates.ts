import type { ISODate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fromISO(iso: ISODate): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISO(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && toISO(fromISO(iso)) === iso;
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Whole days from `a` to `b`. Rounding absorbs daylight-saving shifts. */
export const daysBetween = (a: ISODate, b: ISODate): number =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

/** The given day of a month, clamped to the month's length (31 Feb becomes 28 Feb). */
export function dayInMonth(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

export interface Cycle {
  start: ISODate;
  end: ISODate;
  /** Days remaining, counting today. */
  daysLeft: number;
}

/** The salary cycle containing `today`, for someone paid on `startDay`. */
export function getCycle(today: ISODate, startDay: number): Cycle {
  const day = Math.min(31, Math.max(1, Math.trunc(startDay) || 1));
  const now = fromISO(today);
  const y = now.getFullYear();
  const m = now.getMonth();
  const thisMonth = dayInMonth(y, m, day);
  const started = now >= thisMonth;
  const start = started ? thisMonth : dayInMonth(y, m - 1, day);
  const next = started ? dayInMonth(y, m + 1, day) : thisMonth;
  const end = addDays(toISO(next), -1);
  return { start: toISO(start), end, daysLeft: daysBetween(today, end) + 1 };
}

export const inCycle = (date: ISODate, c: Cycle) => date >= c.start && date <= c.end;

/** The date on which a monthly debit falls inside a cycle. */
export function debitDateInCycle(c: Cycle, debitDay: number): ISODate {
  const s = fromISO(c.start);
  const first = toISO(dayInMonth(s.getFullYear(), s.getMonth(), debitDay));
  if (first >= c.start) return first <= c.end ? first : c.end;
  const second = toISO(dayInMonth(s.getFullYear(), s.getMonth() + 1, debitDay));
  return second <= c.end ? second : c.end;
}

export function formatShortDate(iso: ISODate, today: ISODate): string {
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return fromISO(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Label such as "Apr 2027" for the month `offset` months after today's. */
export function monthLabel(today: ISODate, offset: number, withYear = true): string {
  const d = fromISO(today);
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).toLocaleDateString('en-IN', {
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Parses dates as Indian banks write them (day first). Returns null if unsure. */
export function parseIndianDate(raw: string): ISODate | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = s.match(/^(\d{1,2})[\s/-]?([a-z]{3})[a-z]*[\s/,-]*(\d{4}|\d{2})(?!\d)/i))) {
    d = Number(match[1]);
    m = MONTHS.indexOf(match[2]!.toLowerCase()) + 1;
    y = Number(match[3]);
  } else return null;
  if (y < 100) y += 2000;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return isValidISO(iso) ? iso : null;
}
