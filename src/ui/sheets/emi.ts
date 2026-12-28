import { defaultAccount, deleteEmi, emiPayments, newId, paidMonths } from '../../core/ledger';
import type { Emi, EmiDraft } from '../../core/types';
import { app, commit, today } from '../app';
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

const METHODS: [string, string][] = [
  ['Bank NACH', 'Bank auto-debit'],
  ['Credit Card EMI', 'Credit card'],
];
const CUSTOM = '__custom__';
export const emiMethod = (type: string): string => METHODS.find(([id]) => id === type)?.[1] ?? type;

/** The usual methods, any the user has already made up, and a way to add another. */
const methods = (): [string, string][] => {
  const own = new Set(app.state.emis.map((e) => e.emiType).filter((t) => t && emiMethod(t) === t));
  return [...METHODS, ...[...own].map((t): [string, string] => [t, t]), [CUSTOM, '+ Something else']];
};

export function openEmiSheet(existing?: Emi, prefill?: EmiDraft, onSaved?: () => void): void {
  const { state } = app;
  const account = defaultAccount(state);
  if (!account) return toast('Add an account first');
  const from = existing ?? prefill;
  const linked = existing ? emiPayments(state, existing.id).length : 0;
  const sheet = openSheet(
    existing ? 'Edit EMI' : 'Add Ongoing EMI',
    html`
      <form>
        ${block('What is it for?', input('name', from?.name ?? '', { placeholder: 'e.g. Phone, bike loan', maxlength: 60, required: '' }))}
        <div class="grid-2">
          ${block('Lender', input('lender', from?.lender ?? '', { placeholder: 'e.g. Bajaj Finance', maxlength: 40 }))}
          ${block('Paid through', select('emiType', methods(), existing?.emiType))}
        </div>
        <div class="hidden" id="custom-method">${block('Name this payment method', input('customType', '', { placeholder: 'e.g. UPI mandate, cash', maxlength: 40 }))}</div>
        <div class="grid-2">
          ${block(
            'Account or card',
            select(
              'account',
              state.accounts.map((a) => [a.id, a.name]),
              existing?.accountId ?? account.id,
            ),
          )}
          ${block('Debit day', count('debitDay', existing?.debitDay ?? 5, 1, 31))}
        </div>
        <div class="grid-3">
          ${block('Monthly ₹', money('monthly', from?.monthlyAmount ?? '', { required: '', min: 1 }))}
          ${block('Total months', count('total', from?.totalMonths ?? 12, 1, 480))}
          ${block('Paid so far', count('paid', existing ? paidMonths(state, existing) : 0, 0, 480))}
        </div>
        ${!existing && html`<label class="toggle-row check-row"><input type="checkbox" name="already" /> <span>This month's instalment is already paid (and counted above)</span></label>`}
        <button class="btn btn-primary btn-lg">Save EMI</button>
        ${existing && html`<button type="button" class="btn btn-danger-soft wide gap-t" id="remove">Remove EMI</button>`}
      </form>`,
  );
  const form = sheet.querySelector('form')!;
  const method = form.elements.namedItem('emiType') as HTMLSelectElement;
  method.onchange = () =>
    sheet.querySelector('#custom-method')!.classList.toggle('hidden', method.value !== CUSTOM);
  form.onsubmit = (e) => {
    e.preventDefault();
    const emiType = method.value === CUSTOM ? field(form, 'customType') : method.value;
    if (!emiType) return toast('Name the payment method');
    const total = Math.max(1, Math.trunc(numberField(form, 'total')));
    const paid = Math.max(0, Math.trunc(numberField(form, 'paid')));
    if (paid > total) return toast('Paid months cannot be more than the total');
    if (paid < linked) return toast(`${linked} payments are already recorded. Delete those to lower this`);
    const values = {
      name: field(form, 'name'),
      lender: field(form, 'lender'),
      emiType,
      accountId: field(form, 'account'),
      monthlyAmount: numberField(form, 'monthly'),
      totalMonths: total,
      paidBefore: paid - linked,
      debitDay: Math.min(31, Math.max(1, Math.trunc(numberField(form, 'debitDay')) || 5)),
    };
    if (existing) Object.assign(existing, values);
    else
      state.emis.push({
        ...values,
        id: newId('emi'),
        createdAt: Date.now(),
        ...(field(form, 'already') && { alreadyPaidOn: today() }),
      });
    onSaved?.();
    sound.chord();
    closeSheet();
    void commit();
  };
  const remove = sheet.querySelector<HTMLElement>('#remove');
  if (remove && existing)
    remove.onclick = async () => {
      if (
        !(await confirmSheet(
          'Remove EMI?',
          `${existing.name} will be removed. Payments you already recorded stay in your expenses.`,
          'Remove',
        ))
      )
        return;
      deleteEmi(state, existing.id);
      void commit();
    };
}
