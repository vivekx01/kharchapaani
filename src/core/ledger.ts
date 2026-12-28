import { toISO } from './dates';
import { round2 } from './money';
import type { Account, AppState, Emi, ISODate, Loan, Transaction, TxDraft } from './types';

/**
 * Balances are never stored. They are always worked out from the opening
 * balance plus every transaction, so adding, editing and deleting can never
 * leave a balance out of step with the list.
 */

export const newId = (prefix: string): string => `${prefix}_${crypto.randomUUID()}`;

/** Whether a transaction happened after the account's opening balance was taken. */
export function countsTowards(tx: Transaction, account: Account): boolean {
  if (tx.occurredAt !== undefined) return tx.occurredAt >= account.openedAt;
  return tx.date >= toISO(new Date(account.openedAt));
}

/**
 * Signed change a transaction makes to an account's own figure. For credit
 * cards that figure is the amount owed, so spending raises it.
 */
export function effectOn(tx: Transaction, account: Account): number {
  if (!countsTowards(tx, account)) return 0;
  let money = 0; // Money entering the account.
  if (tx.accountId === account.id) {
    if (tx.type === 'adjustment') return tx.amount;
    money += tx.type === 'expense' || tx.type === 'transfer' ? -tx.amount : tx.amount;
  }
  if (tx.type === 'transfer' && tx.toAccountId === account.id) money += tx.amount;
  return account.type === 'credit' ? -money : money;
}

export function getBalances(state: AppState): Map<string, number> {
  const balances = new Map<string, number>();
  for (const a of state.accounts) {
    let sum = a.openingBalance;
    for (const tx of state.transactions) sum += effectOn(tx, a);
    balances.set(a.id, round2(sum));
  }
  return balances;
}

export const balanceOf = (state: AppState, id: string): number => getBalances(state).get(id) ?? 0;

export function sortedTransactions(state: AppState): Transaction[] {
  return [...state.transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.occurredAt ?? b.createdAt) - (a.occurredAt ?? a.createdAt),
  );
}

export function addTransaction(state: AppState, draft: TxDraft, now = Date.now()): Transaction {
  if (!Number.isFinite(draft.amount) || draft.amount === 0) throw new Error('Invalid amount');
  if (draft.type === 'transfer' && draft.toAccountId === draft.accountId)
    throw new Error('Pick two different accounts');
  const tx: Transaction = { ...draft, id: newId('tx'), createdAt: now };
  const signed = tx.type === 'adjustment' || tx.type === 'settlement';
  tx.amount = round2(signed ? tx.amount : Math.abs(tx.amount));
  state.transactions.push(tx);
  return tx;
}

export function updateTransaction(state: AppState, id: string, patch: Partial<TxDraft>): void {
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx) return;
  Object.assign(tx, patch);
  const repayment = settlementOf(state, id);
  if (repayment) {
    if (tx.split) repayment.amount = tx.split.recoverable;
    else state.transactions = state.transactions.filter((t) => t !== repayment);
  }
}

/** Deletes a transaction, along with the repayment linked to it, if any. */
export function deleteTransaction(state: AppState, id: string): void {
  const tx = state.transactions.find((t) => t.id === id);
  const loan = state.loans.find((l) => l.id === tx?.loanId);
  if (tx && loan && isRepayment(tx, loan)) delete loan.settledOn;
  state.transactions = state.transactions.filter((t) => t.id !== id && t.linkedTxId !== id);
}

export const settlementOf = (state: AppState, splitId: string): Transaction | undefined =>
  state.transactions.find((t) => t.type === 'settlement' && t.linkedTxId === splitId);

export const pendingSplits = (state: AppState): Transaction[] =>
  sortedTransactions(state).filter((t) => t.split && t.split.recoverable > 0 && !settlementOf(state, t.id));

/** Records that friends repaid their share. It is not counted as income. */
export function settleSplit(
  state: AppState,
  splitId: string,
  date: ISODate,
  accountId?: string,
): Transaction | undefined {
  const tx = state.transactions.find((t) => t.id === splitId);
  const target = accountId ?? defaultAccount(state)?.id;
  if (!tx?.split || !target || settlementOf(state, splitId)) return undefined;
  return addTransaction(state, {
    title: `${tx.split.person} repaid: ${tx.title}`,
    amount: tx.split.recoverable,
    type: 'settlement',
    category: tx.category,
    date,
    accountId: target,
    mode: 'UPI',
    note: '',
    source: 'manual',
    linkedTxId: splitId,
  });
}

export const defaultAccount = (state: AppState): Account | undefined =>
  state.accounts.find((a) => a.type === 'savings') ??
  state.accounts.find((a) => a.type !== 'credit') ??
  state.accounts[0];

/** Changes an account's current balance by moving its opening balance. */
export function setCurrentBalance(state: AppState, accountId: string, target: number): void {
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account) return;
  const delta = target - balanceOf(state, accountId);
  account.openingBalance = round2(account.openingBalance + delta);
}

export const accountInUse = (state: AppState, id: string): boolean =>
  state.transactions.some((t) => t.accountId === id || t.toAccountId === id) ||
  state.emis.some((e) => e.accountId === id) ||
  state.bills.some((b) => b.accountId === id);

export const emiPayments = (state: AppState, emiId: string): Transaction[] =>
  state.transactions.filter((t) => t.emiId === emiId);

export const paidMonths = (state: AppState, emi: Emi): number =>
  Math.min(emi.totalMonths, emi.paidBefore + emiPayments(state, emi.id).length);

/** Removes an EMI but keeps its past payments in the ledger. */
export function deleteEmi(state: AppState, emiId: string): void {
  state.emis = state.emis.filter((e) => e.id !== emiId);
  for (const t of emiPayments(state, emiId)) delete t.emiId;
}

const isRepayment = (tx: Transaction, loan: Loan) => tx.amount > 0 === (loan.direction === 'lena');

function moveLoanMoney(
  state: AppState,
  loan: Loan,
  title: string,
  amount: number,
  date: ISODate,
  to: string,
) {
  addTransaction(state, {
    title,
    amount,
    type: 'settlement',
    category: 'Udhaar',
    date,
    accountId: to,
    mode: 'UPI',
    note: loan.note,
    source: 'manual',
    loanId: loan.id,
  });
}

/** Adds udhaar. Pass an account if the money moved now, so its balance follows. */
export function addLoan(
  state: AppState,
  draft: Omit<Loan, 'id' | 'createdAt' | 'settledOn'>,
  date: ISODate,
  accountId?: string,
): Loan {
  const loan: Loan = { ...draft, id: newId('loan'), createdAt: Date.now() };
  state.loans.push(loan);
  if (accountId) {
    const lent = loan.direction === 'lena';
    const title = lent ? `Lent to ${loan.person}` : `Borrowed from ${loan.person}`;
    moveLoanMoney(state, loan, title, lent ? -loan.amount : loan.amount, date, accountId);
  }
  return loan;
}

/** Marks udhaar repaid. Without an account, no balance changes. */
export function settleLoan(state: AppState, id: string, date: ISODate, accountId?: string): boolean {
  const loan = state.loans.find((l) => l.id === id);
  if (!loan || loan.settledOn) return false;
  loan.settledOn = date;
  if (accountId) {
    const lent = loan.direction === 'lena';
    const title = lent ? `${loan.person} repaid you` : `Repaid ${loan.person}`;
    moveLoanMoney(state, loan, title, lent ? loan.amount : -loan.amount, date, accountId);
  }
  return true;
}

/** Removes udhaar but keeps any money movements in the ledger. */
export function deleteLoan(state: AppState, id: string): void {
  state.loans = state.loans.filter((l) => l.id !== id);
  for (const t of state.transactions) if (t.loanId === id) delete t.loanId;
}

export const openLoans = (state: AppState, direction: Loan['direction']): Loan[] =>
  state.loans.filter((l) => !l.settledOn && l.direction === direction);

/** Removes a bill but keeps its past payments in the ledger. */
export function deleteBill(state: AppState, id: string): void {
  state.bills = state.bills.filter((b) => b.id !== id);
  for (const t of state.transactions) if (t.billId === id) delete t.billId;
}
