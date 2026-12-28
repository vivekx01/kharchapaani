import { balanceOf, defaultAccount, addTransaction } from '../core/ledger';
import { ingestSms, ingestStatement } from '../core/ingest';
import { calculateEmi, payEmi } from '../core/metrics';
import { formatINR, round2 } from '../core/money';
import { parseStatement } from '../core/parse/csv';
import { parseQuickEntry } from '../core/parse/quick';
import { splitMessages } from '../core/parse/sms';
import { app, commit, describe, redraw, today, type Page } from './app';
import { rollDigits, sparks, toast } from './effects';
import { setHtml } from './html';
import { renderList } from './pages/expenses';
import { finishOnboarding, startDemo } from './pages/onboarding';
import { closeSheet } from './sheet';
import { openAccountSheet } from './sheets/account';
import { openEmiSheet } from './sheets/emi';
import { openReview } from './sheets/review';
import { eraseAll, openSettings, pickFile, restoreBackup } from './sheets/settings';
import { openDetail, openTransactionSheet, settle } from './sheets/transaction';
import { sound } from './sound';

export function showPage(page: Page): void {
  app.page = page;
  app.shown = 60;
  redraw(true);
  document.getElementById('main')!.scrollTop = 0;
}

function quickAdd(form: HTMLFormElement): void {
  const line = form.elements.namedItem('line') as HTMLInputElement;
  const entry = parseQuickEntry(line.value);
  const { accounts } = app.state;
  if (!entry) return toast('Try "Swiggy 340" or "Dinner 2400 split 4"');
  const words = line.value.toLowerCase().split(/\s+/);
  const named = accounts.find(
    (a) => a.type !== 'cash' && words.includes(a.name.toLowerCase().split(' ')[0]!),
  );
  const account =
    (entry.cash && accounts.find((a) => a.type === 'cash')) ||
    (entry.card && accounts.find((a) => a.type === 'credit')) ||
    named ||
    defaultAccount(app.state);
  if (!account) return;
  addTransaction(app.state, {
    title: entry.title,
    amount: entry.amount,
    type: entry.type,
    category: entry.category,
    date: today(),
    accountId: account.id,
    mode: account.type === 'cash' ? 'Cash' : account.type === 'credit' ? 'Card' : 'UPI',
    note: entry.ways ? `Split ${entry.ways} ways` : '',
    source: 'manual',
    ...(entry.ways && {
      split: {
        recoverable: round2(entry.amount - entry.amount / entry.ways),
        person: `${entry.ways - 1} ${entry.ways === 2 ? 'friend' : 'friends'}`,
      },
    }),
  });
  sound.thock();
  toast(`${formatINR(entry.amount, { paise: true })} • ${entry.title} • ${account.name}`);
  void commit();
}

async function importCsv(): Promise<void> {
  const accountId = document.querySelector<HTMLSelectElement>('#csv-account')?.value;
  if (!accountId) return toast('Add a bank account first');
  const text = await pickFile('.csv,text/csv,text/comma-separated-values,text/plain');
  if (text === null) return;
  const parsed = parseStatement(text);
  if (!parsed) return toast('No date, description and amount columns found in that file');
  const result = ingestStatement(app.state, parsed.rows, accountId);
  sound.chord();
  toast(describe(result) || 'Nothing new in that file');
  void commit();
}

const actions: Record<string, (el: HTMLElement) => unknown> = {
  page: (el) => (sound.thock(), showPage(el.dataset.page as Page)),
  add: () => openTransactionSheet(),
  settings: () => openSettings(),
  'close-sheet': () => closeSheet(),
  'start-fresh': () => eraseAll(),
  erase: () => eraseAll(),
  demo: () => startDemo(),
  restore: () => restoreBackup(),
  review: () => openReview(),
  settle: (el) => settle(el.dataset.id!, el),
  'tx-detail': (el) => (sound.tick(), openDetail(el.dataset.id!)),
  'show-udhaar': () => {
    app.type = 'udhaar';
    showPage('expenses');
  },
  'home-category': (el) => {
    sound.tick();
    app.homeCategory = el.dataset.value!;
    redraw();
  },
  type: (el) => {
    sound.tick();
    app.type = el.dataset.value!;
    redraw();
  },
  more: () => {
    app.shown += 60;
    refreshList();
  },
  'quick-cash': (el) => {
    const cash = app.state.accounts.find((a) => a.type === 'cash');
    if (!cash) return;
    const amount = Number(el.dataset.amount);
    addTransaction(app.state, {
      title: el.dataset.title!,
      amount,
      type: 'expense',
      category: 'Cash',
      date: today(),
      accountId: cash.id,
      mode: 'Cash',
      note: '',
      source: 'manual',
    });
    sound.thock();
    toast(`${formatINR(amount)} • ${el.dataset.title} • Cash`);
    void commit();
  },
  'toggle-capture': () => {
    app.captureOpen = !app.captureOpen;
    redraw();
  },
  'capture-tab': (el) => {
    app.captureTab = el.dataset.value as 'sms' | 'csv';
    redraw();
  },
  'pick-csv': () => importCsv(),
  'add-account': () => openAccountSheet(),
  'edit-account': (el) => openAccountSheet(app.state.accounts.find((a) => a.id === el.dataset.id)),
  transfer: () => openTransactionSheet({ mode: 'transfer', heading: 'Transfer' }),
  atm: (el) =>
    openTransactionSheet({
      mode: 'transfer',
      heading: 'ATM Withdrawal',
      title: 'ATM withdrawal',
      accountId: app.state.accounts.find((a) => a.type === 'savings')?.id,
      toAccountId: el.dataset.id,
    }),
  'pay-card': (el) => {
    const card = app.state.accounts.find((a) => a.id === el.dataset.id)!;
    openTransactionSheet({
      mode: 'transfer',
      heading: 'Pay Card Bill',
      title: `${card.name} bill`,
      amount: balanceOf(app.state, card.id),
      toAccountId: card.id,
    });
  },
  'add-emi': () => openEmiSheet(),
  'edit-emi': (el) => openEmiSheet(app.state.emis.find((e) => e.id === el.dataset.id)),
  'pay-emi': (el) => {
    const paid = payEmi(app.state, el.dataset.id!, today());
    if (!paid) return;
    sound.chord();
    sparks(el);
    toast(`${paid.title} recorded • ${formatINR(paid.amount)}`);
    void commit();
  },
  'toggle-calculator': () => {
    app.calculatorOpen = !app.calculatorOpen;
    redraw();
  },
};

const forms: Record<string, (form: HTMLFormElement) => unknown> = {
  onboard: finishOnboarding,
  'quick-add': quickAdd,
  'paste-sms': (form) => {
    const text = (form.elements.namedItem('text') as HTMLTextAreaElement).value;
    const now = Date.now();
    const result = ingestSms(
      app.state,
      splitMessages(text).map((t) => ({ text: t, at: now })),
    );
    sound.chord();
    toast(describe(result) || 'No bank transactions found in that text');
    void commit();
  },
};

function refreshList(): void {
  const list = document.getElementById('tx-list');
  if (list) setHtml(list, renderList());
}

function updateCalculator(): void {
  const form = document.querySelector<HTMLFormElement>('#calculator');
  if (!form) return;
  const get = (n: string) => Number((form.elements.namedItem(n) as HTMLInputElement).value) || 0;
  const { monthly, interest } = calculateEmi(get('p'), get('r'), get('n'));
  document.getElementById('calc-result')!.textContent =
    `${formatINR(monthly)}/mo • ${formatINR(interest)} interest in total`;
}

/** One listener for the whole app, so redrawn markup never needs re-binding. */
export function bindEvents(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (target.id === 'overlay') return closeSheet();
    const el = target.closest<HTMLElement>('[data-act]');
    if (el) void actions[el.dataset.act!]?.(el);
  });
  root.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    const name = form.dataset.submit;
    e.preventDefault();
    if (name) forms[name]?.(form);
  });
  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'search') {
      app.search = el.value;
      app.shown = 60;
      refreshList();
    } else if (el.closest('#calculator')) updateCalculator();
  });
  root.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if (e.key === 'Escape') closeSheet();
    if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute('role') === 'button') {
      e.preventDefault();
      el.click();
    }
  });
}

export function afterRender(roll: boolean): void {
  updateCalculator();
  if (roll) rollDigits();
}
