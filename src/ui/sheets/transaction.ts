import { CATEGORIES } from '../../core/categories';
import { formatShortDate, toISO } from '../../core/dates';
import {
  addTransaction,
  countsTowards,
  defaultAccount,
  deleteTransaction,
  settlementOf,
  settleSplit,
  updateTransaction,
} from '../../core/ledger';
import { evaluate, formatINR, round2 } from '../../core/money';
import type { Transaction, TxDraft } from '../../core/types';
import { app, commit, snapshot, today, undoable } from '../app';
import { toast } from '../effects';
import { html } from '../html';
import { block, closeSheet, field, input, money, numberField, openSheet, select } from '../sheet';
import { XP } from '../../core/game';
import { reward } from '../rewards';
import { sound } from '../sound';
import { say } from '../vibes';

type Mode = 'expense' | 'income' | 'split' | 'refund' | 'transfer';
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '⌫', '+'];
const MODES: Mode[] = ['expense', 'income', 'split', 'refund', 'transfer'];

export interface Preset {
  mode?: Mode;
  title?: string;
  amount?: number;
  accountId?: string;
  toAccountId?: string;
  heading?: string;
}

/** Adds a transaction, or edits `existing`. */
export function openTransactionSheet(preset: Preset = {}, existing?: Transaction): void {
  const { accounts } = app.state;
  if (!accounts.length) return toast('Add an account first');
  let mode: Mode = existing
    ? existing.split
      ? 'split'
      : (existing.type as Mode)
    : (preset.mode ?? 'expense');
  let category =
    existing?.category ?? (mode === 'income' ? 'Income' : mode === 'transfer' ? 'UPI/Transfers' : 'Food');
  const from = existing?.accountId ?? preset.accountId ?? defaultAccount(app.state)!.id;
  const to = existing?.toAccountId ?? preset.toAccountId ?? accounts.find((a) => a.id !== from)?.id;
  const options = accounts.map((a): [string, string] => [a.id, a.name]);
  const keypad = app.state.profile.theme === 'tactile';
  const share = existing?.split ? round2(existing.amount - existing.split.recoverable) : '';

  const sheet = openSheet(
    preset.heading ?? (existing ? 'Edit Transaction' : 'Add Transaction'),
    html`
      <form>
        <div class="add-amount-box">
          <label class="label muted" for="amount">AMOUNT</label>
          <div class="amount-input-wrap">
            <span class="strong acc" style="font-size:36px" aria-hidden="true">₹</span>
            <input class="amount-big-input tabular" id="amount" name="amount" type="text" inputmode="${keypad ? 'none' : 'decimal'}" autocomplete="off" maxlength="40" placeholder="0" value="${existing?.amount ?? (preset.amount || '')}" />
          </div>
          <div class="muted" id="total" aria-live="polite"></div>
          ${keypad && html`<div class="calc-grid">${KEYS.map((k) => html`<button type="button" class="calc-key ${'÷×−+'.includes(k) ? 'op' : ''}" data-key="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`)}</div>`}
          <div class="seg-5">${MODES.map((m) => html`<button type="button" class="seg-btn" data-mode="${m}">${m[0]!.toUpperCase() + m.slice(1)}</button>`)}</div>
        </div>
        <div class="grid-2" data-only="split">
          ${block('Your share (₹)', money('share', share, { placeholder: 'Half' }))}
          ${block('Split with', input('person', existing?.split?.person ?? '', { placeholder: 'Rahul, Amit' }))}
        </div>
        ${block('Title', input('title', existing?.title ?? preset.title ?? '', { placeholder: 'e.g. Swiggy dinner, Metro', maxlength: 80 }))}
        <div class="grid-2">
          ${block('Account', select('account', options, from))}
          ${block('Date', input('date', existing?.date ?? today(), { type: 'date', required: '' }))}
        </div>
        <div data-only="transfer">${block('To account or card', select('to', options, to))}</div>
        <div class="form-block" data-hide="transfer">
          <span class="form-lbl">Category</span>
          <div class="wrap">${CATEGORIES.map((c) => html`<button type="button" class="cat-pill" data-category="${c.id}">${c.id}</button>`)}</div>
        </div>
        ${block('Note (optional)', input('note', existing?.note ?? '', { maxlength: 200 }))}
        <button class="btn btn-primary btn-lg">${existing ? 'Save Changes' : 'Save Transaction'}</button>
      </form>`,
    { full: true },
  );

  const form = sheet.querySelector('form')!;
  const amount = sheet.querySelector<HTMLInputElement>('#amount')!;
  const total = sheet.querySelector<HTMLElement>('#total')!;
  const fit = () => {
    amount.style.width = `${Math.max(1, amount.value.length) + 0.4}ch`;
    const sum = evaluate(amount.value);
    total.textContent =
      sum !== null && /[-+*/×÷−]/.test(amount.value) ? `= ${formatINR(sum, { paise: true })}` : '';
  };
  const refresh = () => {
    sheet.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
    sheet.querySelectorAll<HTMLElement>('[data-category]').forEach((b) => {
      b.classList.toggle('active', b.dataset.category === category);
      b.setAttribute('aria-pressed', String(b.dataset.category === category));
    });
    sheet
      .querySelectorAll<HTMLElement>('[data-only]')
      .forEach((e) => e.classList.toggle('hidden', e.dataset.only !== mode));
    sheet
      .querySelectorAll<HTMLElement>('[data-hide]')
      .forEach((e) => e.classList.toggle('hidden', e.dataset.hide === mode));
  };
  fit();
  refresh();
  if (!existing && !preset.amount) amount.focus();
  amount.oninput = () => {
    sound.tick();
    fit();
  };
  form.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-mode],[data-category],[data-key]');
    if (!b) return;
    if (b.dataset.key) {
      sound.thock();
      amount.value = b.dataset.key === '⌫' ? amount.value.slice(0, -1) : amount.value + b.dataset.key;
      return fit();
    }
    sound.tick();
    if (b.dataset.category) category = b.dataset.category;
    else {
      mode = b.dataset.mode as Mode;
      if (mode === 'income') category = 'Income';
      else if (category === 'Income') category = 'Food';
    }
    refresh();
  });

  form.onsubmit = (e) => {
    e.preventDefault();
    const value = evaluate(field(form, 'amount'));
    if (value === null || value <= 0) return toast('Enter an amount');
    const accountId = field(form, 'account');
    const toAccountId = field(form, 'to');
    if (mode === 'transfer' && accountId === toAccountId) return toast('Pick two different accounts');
    const own = field(form, 'share') === '' ? round2(value / 2) : round2(numberField(form, 'share'));
    if (mode === 'split' && (own < 0 || own >= value)) return toast('Your share must be less than the total');
    const account = accounts.find((a) => a.id === accountId);
    const date = field(form, 'date') || today();
    const draft: TxDraft = {
      title: field(form, 'title') || (mode === 'transfer' ? 'Transfer' : category),
      amount: value,
      type: mode === 'split' ? 'expense' : mode,
      category,
      date,
      accountId,
      toAccountId: mode === 'transfer' ? toAccountId : undefined,
      mode:
        existing?.mode ?? (account?.type === 'cash' ? 'Cash' : account?.type === 'credit' ? 'Card' : 'UPI'),
      note: field(form, 'note'),
      source: existing?.source ?? 'manual',
      split:
        mode === 'split'
          ? { recoverable: round2(value - own), person: field(form, 'person') || 'Friends' }
          : undefined,
    };
    const before = snapshot();
    // The exact time only holds while the date is unchanged.
    if (existing)
      updateTransaction(app.state, existing.id, {
        ...draft,
        ...(existing.date !== date && { occurredAt: undefined }),
      });
    else {
      addTransaction(app.state, draft);
      reward(XP.entry);
    }
    closeSheet();
    if (mode === 'income' || mode === 'refund') sound.chord();
    else sound.thock();
    void commit();
    undoable(
      `${existing ? 'Updated' : say('saved')} (${formatINR(value, { paise: true })})${existing ? '' : ` • +${XP.entry} XP`}`,
      before,
    );
  };
}

export function openDetail(id: string): void {
  const { state } = app;
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx) return;
  const account = state.accounts.find((a) => a.id === tx.accountId);
  const to = state.accounts.find((a) => a.id === tx.toAccountId);
  const editable = tx.type !== 'settlement' && tx.type !== 'adjustment';
  const openSplit = tx.split && !settlementOf(state, tx.id);
  const excluded = account && !countsTowards(tx, account);
  const sheet = openSheet(
    tx.title,
    html`
      <div class="card pad gap-b" style="text-align:center">
        <div class="hero-num fig-lg">${tx.type === 'adjustment' && tx.amount > 0 && '+'}${formatINR(tx.amount, { paise: true })}</div>
        <div class="muted">${tx.category} • ${formatShortDate(tx.date, today())} • ${account?.name}${to && html` → ${to.name}`}</div>
        ${tx.note && html`<div class="muted">${tx.note}</div>`}
        ${tx.ref && html`<div class="muted">Ref ${tx.ref}</div>`}
      </div>
      ${excluded && html`<p class="quote gap-b">This is from before you added ${account.name} (${formatShortDate(toISO(new Date(account.openedAt)), today())}), so it does not change that account's balance.</p>`}
      ${openSplit && html`<button class="btn btn-primary wide gap-b" id="settle">Mark Udhaar Settled (${formatINR(tx.split!.recoverable, { paise: true })})</button>`}
      <div class="grid-2">
        ${editable && html`<button class="btn btn-ghost" id="edit">Edit</button>`}
        <button class="btn btn-danger-soft" id="delete">Delete</button>
      </div>`,
  );
  const on = (sel: string, fn: () => void) => {
    const el = sheet.querySelector<HTMLElement>(sel);
    if (el) el.onclick = fn;
  };
  on('#edit', () => openTransactionSheet({}, tx));
  on('#settle', () => {
    settle(tx.id);
    closeSheet();
  });
  on('#delete', () => {
    const before = snapshot();
    deleteTransaction(state, tx.id);
    closeSheet();
    sound.thock();
    void commit();
    undoable('Deleted, and balances put back', before);
  });
}

export function settle(id: string): void {
  const before = snapshot();
  const paid = settleSplit(app.state, id, today());
  if (!paid) return;
  const account = app.state.accounts.find((a) => a.id === paid.accountId);
  sound.chord();
  reward(XP.settle, 'Settled');
  void commit();
  undoable(`${say('settled')} ${formatINR(paid.amount, { paise: true })} added to ${account?.name}`, before);
}
