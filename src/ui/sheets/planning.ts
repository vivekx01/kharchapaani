import { fromISO, getCycle } from '../../core/dates';
import { COOL_OFF_HOURS } from '../../core/game';
import { addLoan, defaultAccount, deleteBill, deleteLoan, newId, settleLoan } from '../../core/ledger';
import { billStatus } from '../../core/metrics';
import { formatINR, round2 } from '../../core/money';
import type { Bill, Goal, Loan } from '../../core/types';
import { app, commit, snapshot, today, undoable } from '../app';
import { toast } from '../effects';
import { html, type Html } from '../html';
import { block, closeSheet, field, input, money, numberField, openSheet, select } from '../sheet';
import { sound } from '../sound';
import { say } from '../vibes';

const NO_MOVE = '';
const accountOptions = (): [string, string][] => app.state.accounts.map((a) => [a.id, a.name]);

/** Opens a form sheet. `save` returns a message for the undo toast, or null if something is missing. */
function formSheet(
  title: string,
  body: Html,
  save: (form: HTMLFormElement) => string | null,
  remove?: { label: string; run: () => void; message: string },
): void {
  const sheet = openSheet(
    title,
    html`<form>${body}
      <button class="btn btn-primary btn-lg">Save</button>
      ${remove && html`<button type="button" class="btn btn-danger-soft wide gap-t" id="remove">${remove.label}</button>`}
    </form>`,
  );
  const form = sheet.querySelector('form')!;
  form.onsubmit = (e) => {
    e.preventDefault();
    const before = snapshot();
    const message = save(form);
    if (message === null) return;
    closeSheet();
    sound.thock();
    void commit();
    undoable(message, before);
  };
  const button = sheet.querySelector<HTMLElement>('#remove');
  if (button && remove)
    button.onclick = () => {
      const before = snapshot();
      remove.run();
      closeSheet();
      void commit();
      undoable(remove.message, before);
    };
}

const amountOf = (form: HTMLFormElement, name = 'amount'): number | null => {
  const amount = round2(numberField(form, name));
  if (amount > 0) return amount;
  toast('Enter an amount');
  return null;
};

export function openBillSheet(existing?: Bill): void {
  const { state } = app;
  const account = defaultAccount(state);
  if (!account) return toast('Add an account first');
  const due = existing
    ? billStatus(state, existing, today(), getCycle(today(), state.profile.salaryCycleDay)).due
    : today();
  formSheet(
    existing ? 'Edit Bill' : 'Add Bill',
    html`
      ${block('Bill', input('name', existing?.name ?? '', { placeholder: 'e.g. Electricity, Wi-Fi', maxlength: 60, required: '' }))}
      <div class="grid-2">
        ${block('Amount (₹)', money('amount', existing?.amount ?? ''))}
        ${block('Due date', input('due', due, { type: 'date', required: '' }))}
      </div>
      <label class="toggle-row check-row"><input type="checkbox" name="monthly"${!existing?.once && html` checked`} /> <span>Repeats every month</span></label>
      ${block('Paid from', select('account', accountOptions(), existing?.accountId ?? account.id))}`,
    (form) => {
      const amount = amountOf(form);
      if (amount === null) return null;
      const date = field(form, 'due') || today();
      const once = !field(form, 'monthly');
      const values = {
        name: field(form, 'name'),
        amount,
        accountId: field(form, 'account'),
        // Left alone if the date was not touched, so that 31 does not become 28 after February.
        dueDay: existing && date === due ? existing.dueDay : fromISO(date).getDate(),
        ...((date !== due || !existing) && { startsOn: date }),
        ...(once ? { once, startsOn: date } : { once: undefined }),
      };
      if (existing) Object.assign(existing, values);
      else state.bills.push({ ...values, id: newId('bill'), createdAt: Date.now() });
      return existing ? 'Bill updated' : 'Bill added';
    },
    existing && {
      label: 'Remove bill',
      run: () => deleteBill(state, existing.id),
      message: 'Bill removed. Past payments stay in your list',
    },
  );
}

export function openLoanSheet(): void {
  const { state } = app;
  formSheet(
    'Add Udhaar',
    html`
      ${block('Person', input('person', '', { placeholder: 'e.g. Rohan', maxlength: 40, required: '' }))}
      <div class="grid-2">
        ${block(
          'Direction',
          select('direction', [
            ['lena', 'Lena hai (owes me)'],
            ['dena', 'Dena hai (I owe)'],
          ]),
        )}
        ${block('Amount (₹)', money('amount', ''))}
      </div>
      ${block('Did money move just now?', select('account', [[NO_MOVE, 'No, only note it'], ...accountOptions().map(([id, name]): [string, string] => [id, `Yes, through ${name}`])]))}
      ${block('Note (optional)', input('note', '', { placeholder: 'e.g. Dinner split', maxlength: 120 }))}`,
    (form) => {
      const amount = amountOf(form);
      if (amount === null) return null;
      addLoan(
        state,
        {
          person: field(form, 'person'),
          direction: field(form, 'direction') === 'dena' ? 'dena' : 'lena',
          amount,
          note: field(form, 'note'),
        },
        today(),
        field(form, 'account') || undefined,
      );
      return 'Udhaar saved';
    },
  );
}

export function openSettleLoan(loan: Loan): void {
  const { state } = app;
  const lent = loan.direction === 'lena';
  formSheet(
    lent ? `${loan.person} repaid you` : `Repay ${loan.person}`,
    html`
      <p class="muted gap-b">${formatINR(loan.amount, { paise: true })}${loan.note && html` • ${loan.note}`}</p>
      ${block(lent ? 'Received in' : 'Paid from', select('account', [...accountOptions(), [NO_MOVE, 'Do not change any balance']], defaultAccount(state)?.id))}
      <p class="muted gap-b">If a bank SMS already added this payment, choose “Do not change any balance”.</p>`,
    (form) => {
      settleLoan(state, loan.id, today(), field(form, 'account') || undefined);
      return say('settled');
    },
    { label: 'Delete this udhaar', run: () => deleteLoan(state, loan.id), message: 'Udhaar deleted' },
  );
}

export function openGoalSheet(existing?: Goal): void {
  const { state } = app;
  formSheet(
    existing ? 'Edit Goal' : 'New Gullak Goal',
    html`
      ${block('Goal', input('name', existing?.name ?? '', { placeholder: 'e.g. New bike, Goa', maxlength: 60, required: '' }))}
      <div class="grid-2">
        ${block('Target (₹)', money('target', existing?.target ?? 25000))}
        ${block('Saved so far (₹)', money('saved', existing?.saved ?? ''))}
      </div>`,
    (form) => {
      const target = amountOf(form, 'target');
      if (target === null) return null;
      const values = {
        name: field(form, 'name'),
        target,
        saved: Math.max(0, round2(numberField(form, 'saved'))),
      };
      if (existing) Object.assign(existing, values);
      else state.goals.push({ ...values, id: newId('goal'), createdAt: Date.now() });
      return existing ? 'Goal updated' : 'Gullak created! 🐷';
    },
    existing && {
      label: 'Remove goal',
      run: () => (state.goals = state.goals.filter((g) => g.id !== existing.id)),
      message: 'Goal removed',
    },
  );
}

export function openImpulseSheet(): void {
  formSheet(
    '🛡️ Hold for 24 Hours',
    html`
      ${block('What do you want to buy?', input('name', '', { placeholder: 'e.g. Sneakers', maxlength: 60, required: '' }))}
      ${block('Price (₹)', money('amount', ''))}`,
    (form) => {
      const amount = amountOf(form);
      if (amount === null) return null;
      app.state.impulses.push({
        id: newId('impulse'),
        name: field(form, 'name'),
        amount,
        createdAt: Date.now(),
      });
      return `Cooling off for ${COOL_OFF_HOURS} hours`;
    },
  );
}
