/** Rounds to whole paise, removing floating-point drift. */
export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Formats rupees with Indian digit grouping. Paise appear only when asked for and present. */
export function formatINR(value: number, opts: { paise?: boolean } = {}): string {
  const n = round2(Number(value) || 0);
  const showPaise = opts.paise === true && !Number.isInteger(n);
  const digits = showPaise ? 2 : 0;
  const text = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${n < 0 && text !== '0' ? '-' : ''}₹${text}`;
}

/** Reads "1,42,310.50" as a number. Returns null for anything that is not one. */
export function parseAmount(raw: string | undefined): number | null {
  const s = (raw ?? '').replace(/[,\s₹]/g, '');
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return null;
  return round2(Number(s));
}
