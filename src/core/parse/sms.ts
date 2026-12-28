import { round2 } from '../money';

export type SmsKind = 'debit' | 'credit' | 'refund' | 'atm' | 'card-payment' | 'emi-booked';

export interface ParsedSms {
  kind: SmsKind;
  amount: number;
  mask?: string;
  merchant?: string;
  ref?: string;
  /** Available account balance after the transaction. Never a card's credit limit. */
  balance?: number;
  mode: 'UPI' | 'Card' | 'NACH' | 'ATM' | 'Bank';
  months?: number;
}

const CURRENCY = String.raw`(?:\brs\.?|\binr\.?|₹)\s*`;
const AMOUNT = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;

const OTP = /\b(otp|one[- ]time pass(?:word|code)?|verification code|cvv)\b/i;

/** Messages that mention money but do not report money moving. */
const NOT_A_TRANSACTION =
  /\b(?:will be|to be|shall be) (?:auto[- ]?)?(?:debited|deducted|credited|charged)|\bhas requested\b|\brequest(?:ed|ing)? (?:money|payment)|\b(?:declined|failed|unsuccessful|rejected|could not be)\b|\b(?:total|minimum|min\.?) (?:amt\.?|amount)? ?due\b|\bstatement (?:is|for|has)\b|\bpre-?approved\b|\bapply now\b|\beligible for\b|\bscheduled (?:for|on)\b|\bis due\b/i;

const toNumber = (s: string) => round2(Number(s.replace(/,/g, '')));

/** Drops help-line and fraud footers, whose phone numbers confuse matching. */
const body = (text: string) =>
  text
    .replace(/\r/g, '')
    .split(/\bnot you\b|\bif not\b|\bnot u\b|\bcall \d|\bsms block\b|\bfor dispute/i)[0]!
    .trim();

function findAmount(text: string): number | undefined {
  // Remove balances and limits first so they are never read as the amount.
  const s = text.replace(
    new RegExp(
      String.raw`\b(?:avl\.?|avail(?:able)?|a\/c|clr|updated|total|closing)?\s*(?:bal(?:ance)?|limit|lmt)\b\s*(?:is|:|-)?\s*(?:${CURRENCY})?${AMOUNT}`,
      'gi',
    ),
    ' ',
  );
  const m =
    s.match(new RegExp(CURRENCY + AMOUNT, 'i')) ??
    s.match(
      new RegExp(String.raw`\b(?:debited|credited|withdrawn|sent|paid)\s+(?:by|for|with)?\s*${AMOUNT}`, 'i'),
    );
  const n = m ? toNumber(m[1]!) : 0;
  return n > 0 ? n : undefined;
}

function findBalance(text: string): number | undefined {
  const m = text.match(
    new RegExp(
      String.raw`\b(?:avl\.?|avail(?:able)?|clr|updated|total|closing)?\s*bal(?:ance)?\b\s*(?:in [^:]{0,30})?(?:is|:|-)?\s*(?:${CURRENCY})?${AMOUNT}`,
      'i',
    ),
  );
  return m ? toNumber(m[1]!) : undefined;
}

const findMask = (text: string): string | undefined =>
  text.match(
    /(?:\ba\/c|\bacct?\b|\baccount\b|\bcard\b)\.?\s*(?:no\.?|number)?\s*(?:ending(?:\s+(?:with|in))?)?\s*[:-]?\s*[x*.]*\s*(\d{3,6})\b/i,
  )?.[1];

const findRef = (text: string): string | undefined =>
  text
    .match(
      /\b(?:utr|rrn|upi ref|ref(?:erence)?|txn|upi)(?:\s*(?:no|id|number))?\.?\s*[:#/-]?\s*([a-z]{0,6}\d[a-z\d]{5,21})\b/i,
    )?.[1]
    ?.toUpperCase();

function tidyMerchant(raw: string | undefined): string | undefined {
  let s = (raw ?? '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(?:vpa|upi|nach|ecs|ach)[\s:/-]+/i, '').replace(/[\s.,;:/-]+$/, '');
  if (s.includes('@'))
    s = s
      .split('@')[0]!
      .replace(/[._-]+/g, ' ')
      .trim();
  if (s.length < 2 || /^[\d\s]+$/.test(s) || /^(?:your|a\/c|acct?|account)\b/i.test(s)) return undefined;
  if (s === s.toUpperCase() || s === s.toLowerCase())
    s = s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return s.slice(0, 40);
}

function findMerchant(text: string, outgoing: boolean): string | undefined {
  const end = String.raw`(?=\s+on\b|\s+ref|\s+utr|\s+upi\b|\s+avl|\s+avail|\s+for\b|\s+via\b|\s+(?:credited|debited|has|is|to your)\b|\s*[\n;(]|\.\s|\.?$|,)`;
  const name = String.raw`([a-z0-9][a-z0-9 &@'._/*-]{1,48}?)`;
  const patterns = outgoing
    ? [
        String.raw`\btrf to\s+${name}${end}`,
        String.raw`\btowards\s+${name}${end}`,
        String.raw`\bto\s+${name}${end}`,
        String.raw`\bat\s+\+?${name}${end}`,
        String.raw`;\s*${name}\s+credited\b`,
        String.raw`\bon\s+(?!\d|hdfc bank|sbi|icici|axis|your)${name}${end}`,
      ]
    : [
        String.raw`\b(?:transfer |received )?from\s+${name}${end}`,
        String.raw`\bby\s+(?!rs|inr|₹|\d)${name}${end}`,
        String.raw`\bfor\s+(?!rs|inr|₹|\d)${name}${end}`,
      ];
  for (const p of patterns) {
    const found = tidyMerchant(text.match(new RegExp(p, 'i'))?.[1]);
    if (found) return found;
  }
  return undefined;
}

/** Reads one bank message. Returns null when it does not report a transaction. */
export function parseBankSms(raw: string): ParsedSms | null {
  const text = body(raw);
  if (OTP.test(raw)) return null;

  const amount = findAmount(text);
  if (!amount) return null;
  const mask = findMask(text);

  if (/\b(?:emi booked|converted (?:in)?to emi)\b/i.test(text)) {
    const months = Number(text.match(/\b(\d{1,2})\s*(?:months?|mos?|emis?)\b/i)?.[1] ?? 0);
    const merchant = tidyMerchant(text.match(/\b(?:on|at|for)\s+([a-z][a-z0-9 ]{2,30}?)(?=\.|,|$)/i)?.[1]);
    return {
      kind: 'emi-booked',
      amount,
      mode: 'Card',
      ...(mask && { mask }),
      ...(merchant && { merchant }),
      ...(months && { months }),
    };
  }
  if (NOT_A_TRANSACTION.test(text)) return null;

  const out = text.search(/\b(?:debited|spent|sent|withdrawn|paid|deducted|purchase|txn of)\b/i);
  const into = text.search(/\b(?:credited|received|deposited|refund(?:ed)?|reversed|reversal|cashback)\b/i);
  if (out < 0 && into < 0) return null;
  // Messages may use both words ("debited...; SHOP credited"). The first describes you.
  const outgoing = into < 0 || (out >= 0 && out < into);

  const isCard = /\b(?:credit card|card)\b/i.test(text);
  let kind: SmsKind = outgoing ? 'debit' : 'credit';
  if (outgoing && /\b(?:withdrawn|atm|cash withdrawal)\b/i.test(text)) kind = 'atm';
  else if (/\b(?:refund(?:ed)?|reversed|reversal|cashback)\b/i.test(text) && into >= 0) kind = 'refund';
  else if (!outgoing && /\bcredit card\b/i.test(text)) kind = 'card-payment';

  const mode = /\b(?:nach|ecs|ach|auto-?debit)\b/i.test(text)
    ? 'NACH'
    : kind === 'atm'
      ? 'ATM'
      : /\b(?:upi|vpa)\b|@[a-z]+/i.test(text)
        ? 'UPI'
        : isCard
          ? 'Card'
          : 'Bank';

  const merchant = kind === 'atm' ? undefined : findMerchant(text, outgoing);
  const ref = findRef(text);
  const balance = findBalance(text);
  return {
    kind,
    amount,
    mode,
    ...(mask && { mask }),
    ...(merchant && { merchant }),
    ...(ref && { ref }),
    ...(balance !== undefined && { balance }),
  };
}

/** Splits pasted text into messages: one per line, or per blank-line block. */
export function splitMessages(raw: string): string[] {
  const text = raw.replace(/\r/g, '').trim();
  if (!text) return [];
  if (/\n\s*\n/.test(text)) return text.split(/\n\s*\n/).map((s) => s.trim());
  const lines = text.split('\n').map((s) => s.trim());
  const currency = new RegExp(CURRENCY + AMOUNT, 'i');
  // A single message can itself span lines; only then does one line hold the amount.
  return lines.filter((l) => currency.test(l)).length > 1 ? lines : [text];
}
