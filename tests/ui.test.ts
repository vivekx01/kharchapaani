// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoState } from '../src/core/demo';
import { addTransaction, balanceOf } from '../src/core/ledger';
import { fromRecords, Store, toRecords, webBackend, type Backend } from '../src/store/store';
import { app, commit, connect, snapshot, today, undoable } from '../src/ui/app';
import { html } from '../src/ui/html';
import { renderBanks } from '../src/ui/pages/banks';
import { renderEmis } from '../src/ui/pages/emis';
import { renderExpenses } from '../src/ui/pages/expenses';
import { renderGullak } from '../src/ui/pages/gullak';
import { renderHome } from '../src/ui/pages/home';
import { openBillSheet, openGoalSheet, openSettleLoan } from '../src/ui/sheets/planning';
import { openEmiSheet } from '../src/ui/sheets/emi';
import { openLevels, openWrapped } from '../src/ui/sheets/levels';
import { openReview } from '../src/ui/sheets/review';
import { openDetail, openTransactionSheet } from '../src/ui/sheets/transaction';
import { draft, TODAY } from './helpers';

const EVIL = '"><img src=x onerror=alert(1)>';

beforeEach(() => {
  document.body.innerHTML =
    '<div id="shell"><div id="toasts"></div><div id="stage"></div><nav id="nav"></nav><div id="overlay"></div></div>';
  app.state = demoState(today());
  connect(new Store({ load: async () => [], apply: async () => undefined }), () => undefined);
});

describe('escaping', () => {
  it('escapes values and keeps nested templates', () => {
    expect(html`<b>${EVIL}</b>${[html`<i>${1}</i>`, false, null]}`.value).toBe(
      '<b>&quot;&gt;&lt;img src=x onerror=alert(1)&gt;</b><i>1</i>',
    );
  });

  it('never lets stored text become markup, on any screen', () => {
    const s = app.state;
    for (const a of s.accounts) a.name = a.short = EVIL;
    for (const e of s.emis) e.name = e.lender = EVIL;
    for (const t of s.transactions) t.title = t.note = t.category = EVIL;
    for (const b of s.bills) b.name = EVIL;
    for (const l of s.loans) l.person = l.note = EVIL;
    for (const g of s.goals) g.name = EVIL;
    for (const i of s.impulses) i.name = EVIL;
    for (const e of s.emis) e.emiType = EVIL;
    s.emis[0]!.paidBefore = s.emis[0]!.totalMonths;
    s.profile.name = app.search = EVIL;
    s.transactions.find((t) => t.split)!.split!.person = EVIL;
    s.review = [
      {
        id: EVIL,
        reason: EVIL,
        text: EVIL,
        createdAt: 0,
        draft: draft({ title: EVIL, accountId: 'demo_hdfc' }),
      },
    ];
    const tab = (name: typeof app.expensesTab) => () => {
      app.expensesTab = name;
      return renderExpenses();
    };
    const pages = [
      renderHome,
      tab('bills'),
      tab('udhaar'),
      tab('list'),
      renderBanks,
      renderEmis,
      renderGullak,
    ]
      .map((r) => r().value)
      .join('');
    expect(pages).toContain('Gullak Total');
    document.getElementById('stage')!.innerHTML = pages;
    expect(document.querySelector('img')).toBeNull();
    for (const open of [
      openReview,
      () => openBillSheet(s.bills[0]),
      () => openGoalSheet(s.goals[0]),
      () => openEmiSheet(s.emis[0]),
      openLevels,
      openWrapped,
      () => openSettleLoan(s.loans[0]!),
      () => openDetail(s.transactions[0]!.id),
      () => openTransactionSheet({}, s.transactions[0]),
    ]) {
      open();
      expect(document.querySelector('img')).toBeNull();
    }
    app.search = '';
  });
});

describe('transaction sheet', () => {
  const submit = (values: Record<string, string>, mode?: string) => {
    const form = document.querySelector('form')!;
    if (mode) form.querySelector<HTMLElement>(`[data-mode=${mode}]`)!.click();
    for (const [k, v] of Object.entries(values)) (form.elements.namedItem(k) as HTMLInputElement).value = v;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
  };

  it('saves a split with half shares by default', () => {
    openTransactionSheet();
    submit({ amount: '500', title: 'Pizza' }, 'split');
    expect(app.state.transactions.at(-1)).toMatchObject({
      title: 'Pizza',
      type: 'expense',
      split: { recoverable: 250 },
    });
  });

  it('refuses a transfer to the same account, or no amount', () => {
    const before = app.state.transactions.length;
    openTransactionSheet({ mode: 'transfer' });
    submit({ amount: '500', account: 'demo_sbi', to: 'demo_sbi' });
    submit({ amount: '', to: 'demo_hdfc' });
    expect(app.state.transactions).toHaveLength(before);
  });

  it('accepts a sum as the amount', () => {
    openTransactionSheet();
    submit({ amount: '120+45×2', title: 'Chai' });
    expect(app.state.transactions.at(-1)).toMatchObject({ title: 'Chai', amount: 210 });
  });

  it('edits in place and moves the balance', () => {
    const tx = addTransaction(app.state, draft({ accountId: 'demo_hdfc', amount: 100, date: today() }));
    const before = balanceOf(app.state, 'demo_hdfc');
    openTransactionSheet({}, tx);
    submit({ amount: '150' });
    expect(balanceOf(app.state, 'demo_hdfc')).toBe(before - 50);
  });
});

describe('bill sheet', () => {
  const save = (due: string, monthly: boolean) => {
    const form = document.querySelector('form')!;
    const set = (name: string, value: string) =>
      ((form.elements.namedItem(name) as HTMLInputElement).value = value);
    set('name', 'Insurance');
    set('amount', '900');
    set('due', due);
    (form.elements.namedItem('monthly') as HTMLInputElement).checked = monthly;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
  };

  it('saves the date, and whether the bill repeats', () => {
    openBillSheet();
    save('2027-03-31', false);
    const bill = app.state.bills.at(-1)!;
    expect(bill).toMatchObject({ startsOn: '2027-03-31', dueDay: 31, once: true });
    openBillSheet(bill);
    save('2027-03-31', true);
    expect(bill.once).toBeUndefined();
    expect(bill).toMatchObject({ startsOn: '2027-03-31', dueDay: 31 });
  });
});

describe('undo', () => {
  it('puts everything back, and is withdrawn by the next change', async () => {
    const before = snapshot();
    const change = async () => {
      const b = snapshot();
      addTransaction(app.state, draft({ accountId: 'demo_hdfc' }));
      await commit();
      undoable('Saved', b);
    };
    await change();
    document.querySelector<HTMLElement>('.toast-undo')!.click();
    expect(snapshot()).toBe(before);
    await change();
    await commit();
    expect(document.querySelector('.toast-undo')).toBeNull();
  });
});

describe('Store', () => {
  it('opens data saved by version 0.1.0 without losing anything', () => {
    const s = demoState(TODAY);
    const old = [...toRecords(s).values()]
      .filter((r) => !['bills', 'loans', 'goals', 'impulses'].includes(r.collection))
      .map((r) => {
        const data = JSON.parse(r.json) as {
          sip?: unknown;
          game?: unknown;
          profile?: Record<string, unknown>;
        };
        if (r.collection === 'meta') {
          delete data.sip;
          delete data.game;
          for (const key of ['led', 'vibe', 'tourSeen']) delete data.profile![key];
        }
        return { ...r, json: JSON.stringify(data) };
      });
    const loaded = fromRecords(old);
    expect(loaded.transactions).toHaveLength(s.transactions.length);
    expect(loaded.profile.name).toBe(s.profile.name);
    expect(loaded.profile.led).toBe('orange');
    expect(loaded.bills).toEqual([]);
    expect(loaded.game.xp).toBe(s.transactions.length * 10);
    expect(loaded.sip.years).toBeGreaterThan(0);
    for (const a of s.accounts) expect(balanceOf(loaded, a.id)).toBe(balanceOf(s, a.id));
  });

  it('round-trips state through records', () => {
    const s = demoState(TODAY);
    const loaded = fromRecords([...toRecords(s).values()]);
    expect({ ...loaded, transactions: null, seen: null }).toEqual({ ...s, transactions: null, seen: null });
    expect(new Set(loaded.transactions.map((t) => t.id))).toEqual(new Set(s.transactions.map((t) => t.id)));
  });

  it('writes only what changed, and retries after a failure', async () => {
    const apply = vi.fn<Backend['apply']>(async () => undefined);
    const store = new Store({ load: async () => [], apply });
    await store.load();
    const s = demoState(TODAY);
    await store.save(s);
    await store.save(s);
    expect(apply).toHaveBeenCalledTimes(1);

    addTransaction(s, draft({ accountId: 'demo_hdfc' }));
    apply.mockRejectedValueOnce(new Error('disk full'));
    await expect(store.save(s)).rejects.toThrow('disk full');
    s.emis.pop();
    await store.save(s);
    const [puts, deletes] = apply.mock.calls.at(-1)!;
    expect(puts.map((p) => p.collection)).toEqual(['transactions']);
    expect(deletes.map((d) => d.collection)).toEqual(['emis']);
  });

  it('persists in browser storage', async () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => void memory.set(k, v),
    } as Storage;
    const s = demoState(TODAY);
    const store = new Store(webBackend(storage));
    await store.load();
    await store.save(s);
    expect((await new Store(webBackend(storage)).load()).emis).toEqual(s.emis);
  });
});
