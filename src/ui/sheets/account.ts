import { accountInUse, balanceOf, newId, setCurrentBalance } from '../../core/ledger';
import type { Account, AccountType } from '../../core/types';
import { app, commit } from '../app';
import { toast } from '../effects';
import { html } from '../html';
import {
  block,
  closeSheet,
  confirmSheet,
  count,
  field,
  input,
  money,
  numberField,
  openSheet,
  select,
} from '../sheet';
import { sound } from '../sound';

const TYPES: [AccountType, string][] = [
  ['savings', 'Savings'],
  ['credit', 'Credit card'],
  ['wallet', 'Wallet'],
  ['cash', 'Cash'],
];
const COLORS: Record<AccountType, string[]> = {
  savings: ['#1D4ED8', '#0284C7', '#0F766E', '#7C3AED'],
  credit: ['#4338CA', '#9D174D', '#7E22CE'],
  wallet: ['#15803D', '#4D7C0F'],
  cash: ['#B45309'],
};

const shortName = (name: string) => {
  const words = name.trim().split(/\s+/);
  return (words[0]!.length <= 5 ? words[0]! : name.slice(0, 4)).toUpperCase();
};

export function makeAccount(
  name: string,
  type: AccountType,
  balance: number,
  extra: Partial<Account> = {},
): Account {
  const used = app.state.accounts.filter((a) => a.type === type).length;
  return {
    id: newId('acc'),
    name,
    short: type === 'cash' ? 'CASH' : shortName(name),
    type,
    mask: '',
    altMasks: [],
    openingBalance: balance,
    openedAt: Date.now(),
    color: COLORS[type][used % COLORS[type].length]!,
    ...(type === 'credit' && { limit: 0, billDay: 15, dueDay: 5 }),
    ...extra,
  };
}

const clampDay = (n: number, fallback: number) => Math.min(31, Math.max(1, Math.trunc(n) || fallback));

export function openAccountSheet(existing?: Account): void {
  const { state } = app;
  const current = existing ? balanceOf(state, existing.id) : '';
  const sheet = openSheet(
    existing ? 'Edit Account' : 'Add Account or Card',
    html`
      <form>
        ${block('Name', input('name', existing?.name ?? '', { placeholder: 'e.g. HDFC Bank', maxlength: 40, required: '' }))}
        <div class="grid-2">
          ${
            existing
              ? html`<div class="form-block"><span class="form-lbl">Type</span><span class="strong">${TYPES.find(([t]) => t === existing.type)![1]}</span></div>`
              : block('Type', select('type', TYPES))
          }
          ${block('Last 3-6 digits', input('mask', existing?.mask ?? '', { inputmode: 'numeric', pattern: '\\d{3,6}', maxlength: 6, placeholder: 'e.g. 4821' }))}
        </div>
        ${block('Current balance, or amount due for a card (₹)', money('balance', current))}
        <div data-credit>
          ${block('Credit limit (₹)', money('limit', existing?.limit || ''))}
          <div class="grid-2">
            ${block('Bill day', count('billDay', existing?.billDay ?? 15, 1, 31))}
            ${block('Due day', count('dueDay', existing?.dueDay ?? 5, 1, 31))}
          </div>
        </div>
        ${existing && existing.altMasks.length > 0 && html`<p class="muted gap-b">Also matches SMS for: ${existing.altMasks.map((m) => `••${m}`).join(', ')}</p>`}
        <button class="btn btn-primary btn-lg">Save</button>
        ${existing && html`<button type="button" class="btn btn-danger-soft wide gap-t" id="remove">Remove Account</button>`}
      </form>`,
  );
  const form = sheet.querySelector('form')!;
  const type = () => existing?.type ?? (field(form, 'type') as AccountType);
  const refresh = () => sheet.querySelector('[data-credit]')!.classList.toggle('hidden', type() !== 'credit');
  form.onchange = refresh;
  refresh();

  form.onsubmit = (e) => {
    e.preventDefault();
    const name = field(form, 'name');
    const details: Partial<Account> = {
      mask: field(form, 'mask'),
      ...(type() === 'credit' && {
        limit: Math.max(0, numberField(form, 'limit')),
        billDay: clampDay(numberField(form, 'billDay'), 15),
        dueDay: clampDay(numberField(form, 'dueDay'), 5),
      }),
    };
    if (existing) {
      Object.assign(existing, {
        name,
        short: existing.type === 'cash' ? 'CASH' : shortName(name),
        ...details,
      });
      setCurrentBalance(state, existing.id, numberField(form, 'balance'));
    } else state.accounts.push(makeAccount(name, type(), numberField(form, 'balance'), details));
    sound.chord();
    closeSheet();
    void commit();
  };

  const remove = sheet.querySelector<HTMLElement>('#remove');
  if (remove && existing)
    remove.onclick = async () => {
      if (accountInUse(state, existing.id))
        return toast('This account has transactions or EMIs. Remove those first');
      if (state.accounts.length === 1) return toast('Keep at least one account');
      if (!(await confirmSheet('Remove account?', `${existing.name} will be removed.`, 'Remove'))) return;
      state.accounts = state.accounts.filter((a) => a.id !== existing.id);
      void commit();
    };
}
