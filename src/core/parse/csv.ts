import { parseIndianDate } from '../dates';
import { parseAmount } from '../money';

export interface CsvRow {
  date: string;
  description: string;
  amount: number;
  incoming: boolean;
  ref?: string;
}

export interface CsvResult {
  rows: CsvRow[];
  /** Data rows that could not be read. */
  unreadable: number;
}

/** Splits CSV text into cells, honouring quotes, embedded commas and newlines. */
export function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (c === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((r) => r.some(Boolean));
}

const HEADERS = {
  date: /\bdate\b/i,
  description: /\b(narration|description|particulars?|merchant|remarks?|details|title)\b/i,
  debit: /\b(debit|withdrawals?|dr)\b/i,
  credit: /\b(credit|deposits?|cr)\b/i,
  amount: /\bamount\b/i,
  kind: /\b(type|dr ?\/ ?cr|cr ?\/ ?dr)\b/i,
  ref: /\b(ref|reference|utr|chq|cheque)\b/i,
};

/** Reads a bank statement export. Returns null if no header row is recognised. */
export function parseStatement(text: string): CsvResult | null {
  const table = splitCsv(text);
  // Banks often put account details above the real header.
  const headerAt = table
    .slice(0, 40)
    .findIndex(
      (r) =>
        r.some((c) => HEADERS.date.test(c)) &&
        r.some((c) => HEADERS.description.test(c)) &&
        r.some((c) => HEADERS.debit.test(c) || HEADERS.amount.test(c)),
    );
  if (headerAt < 0) return null;
  const header = table[headerAt]!;
  const find = (re: RegExp) => header.findIndex((c) => re.test(c) && !/\bbal/i.test(c));
  const kind = find(HEADERS.kind);
  const other = (re: RegExp) => header.findIndex((c, i) => i !== kind && re.test(c) && !/\bbal/i.test(c));
  const col = {
    date: find(HEADERS.date),
    description: find(HEADERS.description),
    debit: other(HEADERS.debit),
    credit: other(HEADERS.credit),
    amount: other(HEADERS.amount),
    ref: find(HEADERS.ref),
  };

  const rows: CsvRow[] = [];
  let unreadable = 0;
  for (const cells of table.slice(headerAt + 1)) {
    const at = (i: number) => (i >= 0 ? cells[i] : undefined);
    const date = parseIndianDate(at(col.date) ?? '');
    const debit = parseAmount(at(col.debit));
    const credit = parseAmount(at(col.credit));
    let signed = debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null;
    if (signed === null) {
      const raw = at(col.amount) ?? '';
      const value = parseAmount(raw.replace(/\s*(dr|cr)\.?$/i, ''));
      const flag = `${at(kind) ?? ''} ${raw}`;
      if (value)
        signed = /\b(dr|debit)\b/i.test(flag)
          ? -Math.abs(value)
          : /\b(cr|credit)\b/i.test(flag)
            ? Math.abs(value)
            : value;
    }
    if (!date || !signed) {
      unreadable++;
      continue;
    }
    const description = at(col.description) || 'Bank entry';
    const ref = `${description} ${at(col.ref) ?? ''}`.match(/(?<!\d)\d{12}(?!\d)/)?.[0];
    rows.push({ date, description, amount: Math.abs(signed), incoming: signed > 0, ...(ref && { ref }) });
  }
  return { rows, unreadable };
}
