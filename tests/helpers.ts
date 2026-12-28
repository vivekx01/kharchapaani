import { emptyState } from '../src/core/demo';
import type { Account, AppState, TxDraft } from '../src/core/types';

export const TODAY = '2026-12-28';
export const at = (iso: string, time = '12:00') => new Date(`${iso}T${time}:00`).getTime();

export function account(patch: Partial<Account> & Pick<Account, 'id'>): Account {
  return {
    name: patch.id,
    short: patch.id.slice(0, 4).toUpperCase(),
    type: 'savings',
    mask: '',
    altMasks: [],
    openingBalance: 0,
    openedAt: at('2026-12-01', '00:00'),
    color: '#1D4ED8',
    ...patch,
  };
}

export function testState(): AppState {
  return {
    ...emptyState(),
    onboarded: true,
    accounts: [
      account({ id: 'hdfc', name: 'HDFC Bank', mask: '4821', openingBalance: 100000 }),
      account({ id: 'sbi', name: 'SBI Savings', mask: '9104', openingBalance: 50000 }),
      account({ id: 'cash', type: 'cash', openingBalance: 1000 }),
      account({ id: 'cc', name: 'HDFC Card', type: 'credit', mask: '7742', openingBalance: 5000 }),
    ],
  };
}

export const draft = (patch: Partial<TxDraft> = {}): TxDraft => ({
  title: 'Test',
  amount: 100,
  type: 'expense',
  category: 'Food',
  date: TODAY,
  accountId: 'hdfc',
  mode: 'UPI',
  note: '',
  source: 'manual',
  ...patch,
});
