import { autoCategorize } from '../categories';
import { round2 } from '../money';

export interface QuickEntry {
  title: string;
  amount: number;
  type: 'expense' | 'income' | 'refund';
  category: string;
  cash: boolean;
  card: boolean;
  ways?: number;
}

const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)(k)?`;
const MARKED = new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*${NUMBER}(?![\w.])`, 'i');
const BARE = new RegExp(String.raw`(?<![\w.,])${NUMBER}(?![\w.])`, 'gi');

/**
 * Reads shorthand such as "Swiggy 340", "Dinner 2400 split 4" or "chai 30 cash".
 * A ₹-marked number wins; otherwise the last standalone number is the amount,
 * so digits inside names ("7up 40", "iPhone 16 case 499") are left alone.
 */
export function parseQuickEntry(raw: string): QuickEntry | null {
  let text = raw.trim();
  const split = text.match(/\bsplit\s+(?:by\s+)?(\d{1,2})(?:\s+ways?)?\b/i);
  const ways = split ? Math.max(2, Number(split[1])) : undefined;
  if (split) text = text.replace(split[0], ' ');

  const match = text.match(MARKED) ?? [...text.matchAll(BARE)].at(-1);
  if (!match || match.index === undefined) return null;
  const amount = round2(Number(match[1]!.replace(/,/g, '')) * (match[2] ? 1000 : 1));
  if (!(amount > 0)) return null;

  const rest = text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length);
  const cash = /\bcash\b/i.test(rest);
  const refund = /\brefund\b/i.test(rest);
  const income = /\b(salary|income|received)\b/i.test(rest);
  const title = rest
    .replace(/\b(cash|refund)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const type = refund ? 'refund' : income ? 'income' : 'expense';
  const guess = autoCategorize(title);
  return {
    title: title ? title[0]!.toUpperCase() + title.slice(1) : refund ? 'Refund' : 'Quick spend',
    amount,
    type,
    category: type === 'income' ? 'Income' : cash && guess === 'UPI/Transfers' ? 'Cash' : guess,
    cash,
    card: /\b(credit card|card|cc)\b/i.test(rest),
    ...(ways && type === 'expense' ? { ways } : {}),
  };
}
