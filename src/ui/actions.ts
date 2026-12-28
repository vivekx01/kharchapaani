import {
  addTransaction,
  balanceOf,
  defaultAccount,
  openLoans,
  pendingSplits,
  settleLoan,
  settleSplit,
} from '../core/ledger';
import { formatShortDate, getCycle } from '../core/dates';
import { SALARY_SAVE, saveToGoal, skipImpulse, useFreeze, XP } from '../core/game';
import { ingestSms, ingestStatement } from '../core/ingest';
import { calculateEmi, payBill, payEmi, undoEmi } from '../core/metrics';
import { formatINR, round2 } from '../core/money';
import { parseStatement } from '../core/parse/csv';
import { parseQuickEntry } from '../core/parse/quick';
import { splitMessages } from '../core/parse/sms';
import { MOODS, type Sip } from '../core/types';
import { app, commit, describe, redraw, save, snapshot, today, undoable, type Page } from './app';
import { rollDigits, toast } from './effects';
import { setHtml } from './html';
import { renderList } from './pages/expenses';
import { SIP_LIMITS, sipSummary, sipTitle } from './pages/gullak';
import { MOOD_LABELS } from './pages/home';
import { finishOnboarding, startDemo } from './pages/onboarding';
import { reward } from './rewards';
import { shareText } from './share';
import { closeSheet } from './sheet';
import { openAccountSheet } from './sheets/account';
import { openEmiSheet } from './sheets/emi';
import { openLevels, openWrapped } from './sheets/levels';
import {
  openBillSheet,
  openGoalSheet,
  openImpulseSheet,
  openLoanSheet,
  openSettleLoan,
} from './sheets/planning';
import { openReview } from './sheets/review';
import { eraseAll, openSettings, pickFile, restoreBackup } from './sheets/settings';
import { openDetail, openTransactionSheet, settle } from './sheets/transaction';
import { sound } from './sound';
import { endTour, go, startTour } from './tour';
import { skipUpdate } from './updates';
import { nextVibe, nudge, say } from './vibes';

export function showPage(page: Page): void {
  app.page = page;
  app.shown = 60;
  redraw(true);
  const main = document.getElementById('main')!;
  main.scrollTop = 0;
  main.classList.remove('page-in');
  void main.offsetWidth; // Restarts the animation.
  main.classList.add('page-in');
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
  const before = snapshot();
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
  reward(XP.entry);
  sound.thock();
  void commit();
  undoable(
    `${formatINR(entry.amount, { paise: true })} • ${entry.title} • ${account.name} • +${XP.entry} XP`,
    before,
  );
}

async function importCsv(): Promise<void> {
  const accountId = document.querySelector<HTMLSelectElement>('#csv-account')?.value;
  if (!accountId) return toast('Add a bank account first');
  const text = await pickFile('.csv,text/csv,text/comma-separated-values,text/plain');
  if (text === null) return;
  const parsed = parseStatement(text);
  if (!parsed) return toast('No date, description and amount columns found in that file');
  const before = snapshot();
  const result = ingestStatement(app.state, parsed.rows, accountId);
  sound.chord();
  void commit();
  undoable(describe(result) || 'Nothing new in that file', before);
}

/** Hides the payday suggestion until the next cycle. */
function answerSalary(): void {
  app.state.game.salaryCycle = getCycle(today(), app.state.profile.salaryCycleDay).start;
}

const actions: Record<string, (el: HTMLElement) => unknown> = {
  page: (el) => {
    app.expensesTab = el.dataset.tab === 'udhaar' ? 'udhaar' : 'list';
    showPage(el.dataset.page as Page);
  },
  'next-vibe': () => {
    const { profile } = app.state;
    profile.vibe = nextVibe(profile.vibe);
    void commit(false);
    toast(`${say('pill')} vibe on`);
  },
  'toggle-sound': () => {
    const { profile } = app.state;
    profile.soundEnabled = !profile.soundEnabled;
    void commit(false);
    sound.thock();
    toast(profile.soundEnabled ? '🔊 Sound on' : '🔇 Muted');
  },
  tour: () => startTour(),
  'tour-next': () => go(1),
  'tour-back': () => go(-1),
  'skip-update': () => skipUpdate(),
  'tour-skip': () => endTour(),
  add: () => openTransactionSheet(),
  settings: () => openSettings(),
  'close-sheet': () => closeSheet(),
  'start-fresh': () => eraseAll(),
  erase: () => eraseAll(),
  demo: () => startDemo(),
  restore: () => restoreBackup(),
  review: () => openReview(),
  settle: (el) => settle(el.dataset.id!),
  'tx-detail': (el) => (sound.tick(), openDetail(el.dataset.id!)),
  'settle-all': () => {
    const { state } = app;
    const account = defaultAccount(state);
    if (!account) return;
    const before = snapshot();
    for (const t of pendingSplits(state)) settleSplit(state, t.id, today(), account.id);
    for (const l of openLoans(state, 'lena')) settleLoan(state, l.id, today(), account.id);
    sound.chord();
    reward(XP.settle, 'Settled');
    void commit();
    undoable(`${say('settled')} Added to ${account.name}`, before);
  },
  'expenses-tab': (el) => {
    sound.tick();
    app.expensesTab = el.dataset.value as typeof app.expensesTab;
    redraw();
  },
  'add-bill': () => openBillSheet(),
  'edit-bill': (el) => openBillSheet(app.state.bills.find((b) => b.id === el.dataset.id)),
  'pay-bill': (el) => {
    const before = snapshot();
    const paid = payBill(app.state, el.dataset.id!, today());
    if (!paid) return;
    sound.chord();
    reward(XP.bill, 'Bill paid');
    void commit();
    undoable(
      paid.linked
        ? `Matched to “${paid.tx.title}”, already in your list`
        : `${paid.tx.title} paid • ${formatINR(paid.tx.amount)}`,
      before,
    );
  },
  'add-loan': () => openLoanSheet(),
  'settle-loan': (el) => {
    const loan = app.state.loans.find((l) => l.id === el.dataset.id);
    if (loan) openSettleLoan(loan);
  },
  'add-goal': () => openGoalSheet(),
  'edit-goal': (el) => openGoalSheet(app.state.goals.find((g) => g.id === el.dataset.id)),
  'save-to-goal': (el) => {
    const goal = app.state.goals.find((g) => g.id === el.dataset.id);
    if (!goal) return;
    const before = snapshot();
    reward(saveToGoal(app.state, goal, 500, today()), 'Gullak Drop');
    sound.thock();
    void commit();
    document.querySelector(`[data-goal="${goal.id}"]`)?.classList.add('piggy-shake');
    undoable(`₹500 set aside for ${goal.name}`, before);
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
    const before = snapshot();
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
    reward(XP.entry);
    sound.thock();
    void commit();
    undoable(`${formatINR(amount)} • ${el.dataset.title} • Cash • +${XP.entry} XP`, before);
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
    const cards = app.state.accounts.filter((a) => a.type === 'credit');
    const card = el.dataset.id
      ? cards.find((a) => a.id === el.dataset.id)
      : (cards.find((a) => balanceOf(app.state, a.id) > 0) ?? cards[0]);
    if (!card) return toast('Add a credit card first');
    openTransactionSheet({
      mode: 'transfer',
      heading: 'Pay Card Bill',
      title: `${card.name} bill`,
      amount: Math.max(0, balanceOf(app.state, card.id)),
      toAccountId: card.id,
    });
  },
  'add-emi': () => openEmiSheet(),
  'edit-emi': (el) => openEmiSheet(app.state.emis.find((e) => e.id === el.dataset.id)),
  'pay-emi': (el) => {
    const before = snapshot();
    const paid = payEmi(app.state, el.dataset.id!, today());
    if (!paid) return;
    sound.chord();
    reward(XP.emi, 'EMI paid');
    void commit();
    undoable(`⚔️ ${paid.title} recorded • ${formatINR(paid.amount)}`, before);
  },
  'undo-emi': (el) => {
    const emi = app.state.emis.find((e) => e.id === el.dataset.id);
    if (!emi) return;
    const before = snapshot();
    if (undoEmi(app.state, emi.id, today())) reward(-XP.emi);
    sound.thock();
    void commit();
    undoable(`${emi.name} is unpaid again this month`, before);
  },
  levels: () => openLevels(),
  wrapped: () => openWrapped(),
  mood: (el) => {
    const tx = app.state.transactions.find((t) => t.id === el.dataset.id);
    if (!tx) return;
    const next = MOODS[tx.mood ? MOODS.indexOf(tx.mood) + 1 : 0];
    if (next) tx.mood = next;
    else delete tx.mood;
    sound.tick();
    void commit(false);
    toast(next ? `Tagged ${MOOD_LABELS[next]}` : 'Mood cleared');
  },
  nudge: async (el) => {
    const { id } = el.dataset;
    const loan = app.state.loans.find((l) => l.id === id);
    const split = app.state.transactions.find((t) => t.id === id)?.split;
    const person = loan?.person ?? split?.person;
    if (!person) return;
    const amount = formatINR(loan?.amount ?? split!.recoverable, { paise: true });
    if (!(await shareText(nudge(person, amount)))) toast(`Reminder for ${person} copied`);
  },
  'salary-save': () => {
    const goal = app.state.goals[0];
    if (!goal) return;
    const before = snapshot();
    saveToGoal(app.state, goal, SALARY_SAVE, today());
    answerSalary();
    reward(XP.salary, 'Saved first');
    sound.chord();
    void commit();
    undoable(`${formatINR(SALARY_SAVE)} set aside for ${goal.name}`, before);
  },
  'salary-dismiss': () => {
    answerSalary();
    void commit(false);
  },
  freeze: () => {
    const before = snapshot();
    const day = useFreeze(app.state, today());
    if (!day) return toast('Your streak has nothing to protect yet');
    void commit();
    undoable(`❄️ Streak freeze used for ${formatShortDate(day, today())}`, before);
  },
  'add-impulse': () => openImpulseSheet(),
  'skip-impulse': (el) => {
    const before = snapshot();
    const skipped = skipImpulse(app.state, el.dataset.id!, today());
    if (!skipped) return;
    const { item, saved, goal } = skipped;
    reward(XP.skip, 'Impulse skipped');
    sound.chord();
    void commit();
    undoable(
      saved > 0
        ? `Skipped ${item.name}. ${formatINR(saved)} set aside for ${goal!.name}`
        : `Skipped ${item.name}`,
      before,
    );
  },
  'drop-impulse': (el) => {
    const before = snapshot();
    app.state.impulses = app.state.impulses.filter((i) => i.id !== el.dataset.id);
    void commit(false);
    undoable('Removed from the shield', before);
  },
  'toggle-panel': (el) => {
    const id = el.dataset.value!;
    if (!app.panels.delete(id)) app.panels.add(id);
    sound.tick();
    redraw();
  },
  sip: (el) => {
    const key = el.dataset.key as keyof Sip;
    if (key === 'monthly') app.sipCustom = false;
    app.state.sip[key] = Number(el.dataset.value);
    sound.tick();
    void commit(false);
  },
  'sip-custom': () => {
    app.sipCustom = true;
    redraw();
    document.querySelector<HTMLElement>('[data-sip=monthly]')?.focus();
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
    const before = snapshot();
    const result = ingestSms(
      app.state,
      splitMessages(text).map((t) => ({ text: t, at: now })),
    );
    sound.chord();
    void commit();
    undoable(describe(result) || 'No bank transactions found in that text', before);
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

function updateSip(el: HTMLInputElement): void {
  const key = el.dataset.sip as keyof Sip;
  const { sip } = app.state;
  const [min, max] = SIP_LIMITS[key];
  const value = Number(el.value);
  if (value < min || value > max) return;
  sip[key] = key === 'years' ? Math.trunc(value) : value;
  document.getElementById('sip-title')!.textContent = sipTitle(sip);
  setHtml(document.getElementById('sip-result')!, sipSummary(sip));
  document.querySelectorAll<HTMLElement>('[data-act=sip][data-key=years]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.value) === sip.years);
    b.setAttribute('aria-pressed', String(Number(b.dataset.value) === sip.years));
  });
}

/** One listener for the whole app, so redrawn markup never needs re-binding. */
export function bindEvents(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (target.id === 'overlay') return closeSheet();
    const el = target.closest<HTMLElement>('[data-act]');
    if (el) void actions[el.dataset.act!]?.(el);
  });
  root.addEventListener('pointerdown', (e) => {
    const target = e.target as Element;
    const key = target.closest('.nav-item');
    if (key) sound.latch([...document.querySelectorAll('.nav-item')].indexOf(key));
    else if (target.closest('.fab-add')) sound.plunger();
  });
  // Typing updates the figures live. Leaving the field saves, and shows the value in use.
  root.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.dataset.sip) return;
    el.value = String(app.state.sip[el.dataset.sip as keyof Sip]);
    void save();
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
    } else if (el.dataset.sip) updateSip(el);
    else if (el.closest('#calculator')) updateCalculator();
  });
  root.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if (e.key === 'Escape') {
      endTour();
      closeSheet();
    }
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
