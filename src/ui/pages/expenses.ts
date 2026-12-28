import { formatShortDate, toISO } from '../../core/dates';
import { openLoans, sortedTransactions } from '../../core/ledger';
import { computeMetrics } from '../../core/metrics';
import { formatINR } from '../../core/money';
import { app, today } from '../app';
import { html, type Html } from '../html';
import { say } from '../vibes';
import { pageHeader } from './header';
import { transactionRow } from './home';

const TYPES = [
  ['all', 'All'],
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['refund', 'Refund'],
  ['transfer', 'Transfer'],
] as const;

const CASH_CHIPS = [
  ['💵', 'Auto', 40],
  ['☕', 'Chai', 30],
  ['🥪', 'Snacks', 60],
  ['🥬', 'Groceries', 150],
] as const;

export function renderList(): Html {
  const q = app.search.trim().toLowerCase();
  const found = sortedTransactions(app.state).filter((t) => {
    if (app.type !== 'all' && t.type !== app.type) return false;
    return (
      !q ||
      `${t.title} ${t.category} ${t.note} ${t.split?.person ?? ''} ${Math.abs(t.amount)}`
        .toLowerCase()
        .includes(q)
    );
  });
  if (!found.length)
    return html`<div class="empty-state">${app.state.transactions.length ? 'No matching entries.' : 'Nothing here yet. Try "Swiggy 340" above.'}</div>`;
  return html`${found.slice(0, app.shown).map((t) => transactionRow(t, true))}
    ${found.length > app.shown && html`<button class="btn btn-ghost" data-act="more">Show more (${found.length - app.shown} left)</button>`}`;
}

function renderBills(): Html {
  const m = computeMetrics(app.state, today());
  return html`
    <div class="section-header">
      <h2 class="section-title">${say('bills')} (${formatINR(m.billsUnpaid)})</h2>
      <button class="btn btn-primary btn-sm" data-act="add-bill">+ Bill</button>
    </div>
    <div class="stack">
      ${
        m.bills.length
          ? [...m.bills]
              .sort((a, b) => Number(a.paid) - Number(b.paid) || a.due.localeCompare(b.due))
              .map(
                ({ bill, paid, due, overdue, later }) => html`
            <div class="tx-card">
              <span class="tx-icon-box" aria-hidden="true">🧾</span>
              <div class="tx-info" data-act="edit-bill" data-id="${bill.id}" role="button" tabindex="0">
                <div class="tx-title-row"><span class="tx-title">${bill.name}</span>${bill.once && html`<span class="micro-badge b-split">One-time</span>`}</div>
                <div class="tx-sub"><span class="status-pill ${paid ? 'st-paid' : overdue ? 'st-late' : later ? 'st-up' : 'st-pend'}">${paid ? 'Paid ✓' : overdue ? `Was due ${formatShortDate(due, today())}` : `Due ${formatShortDate(due, today())}`}</span></div>
              </div>
              <div class="tx-side">
                <div class="tx-amount ${paid ? 'transfer' : 'expense'} tabular">${formatINR(bill.amount)}</div>
                ${!paid && (!later || bill.once) && html`<button class="btn btn-primary btn-xs" data-act="pay-bill" data-id="${bill.id}">Mark paid</button>`}
              </div>
            </div>`,
              )
          : html`<div class="empty-state">No bills yet. Add rent, electricity or Wi-Fi, and they come off ${say('safe')} until paid.</div>`
      }
    </div>`;
}

function renderUdhaar(): Html {
  const { state } = app;
  const m = computeMetrics(state, today());
  const loans = [...openLoans(state, 'lena'), ...openLoans(state, 'dena')];
  return html`
    <div class="grid-2 gap-b">
      <div class="card pad"><div class="muted">${say('lena')}</div><div class="fig strong pos">${formatINR(m.lena)}</div></div>
      <div class="card pad"><div class="muted">${say('dena')}</div><div class="fig strong neg">${formatINR(m.dena)}</div></div>
    </div>
    <button class="btn btn-primary wide gap-b" data-act="add-loan">+ Add Udhaar Entry</button>
    <div class="stack">
      ${m.pending.map(
        (t) => html`
        <div class="tx-card">
          <span class="tx-icon-box" aria-hidden="true">📥</span>
          <div class="tx-info" data-act="tx-detail" data-id="${t.id}" role="button" tabindex="0">
            <div class="tx-title-row"><span class="tx-title">${t.split!.person}</span><span class="micro-badge b-split">Split</span></div>
            <div class="tx-sub">${t.title} • ${formatShortDate(t.date, today())}</div>
          </div>
          <div class="tx-side">
            <div class="tx-amount income tabular">${formatINR(t.split!.recoverable, { paise: true })}</div>
            <div class="row-start">
              <button class="btn btn-ghost btn-xs" data-act="nudge" data-id="${t.id}">💬 Nudge</button>
              <button class="btn btn-primary btn-xs" data-act="settle" data-id="${t.id}">Settle</button>
            </div>
          </div>
        </div>`,
      )}
      ${loans.map(
        (l) => html`
        <div class="tx-card">
          <span class="tx-icon-box" aria-hidden="true">${l.direction === 'lena' ? '📥' : '📤'}</span>
          <div class="tx-info">
            <div class="tx-title-row"><span class="tx-title">${l.person}</span><span class="micro-badge ${l.direction === 'lena' ? 'b-refund' : 'b-dena'}">${l.direction === 'lena' ? 'Lena' : 'Dena'}</span></div>
            <div class="tx-sub">${l.note || formatShortDate(toISO(new Date(l.createdAt)), today())}</div>
          </div>
          <div class="tx-side">
            <div class="tx-amount ${l.direction === 'lena' ? 'income' : 'expense'} tabular">${formatINR(l.amount, { paise: true })}</div>
            <div class="row-start">
              ${l.direction === 'lena' && html`<button class="btn btn-ghost btn-xs" data-act="nudge" data-id="${l.id}">💬 Nudge</button>`}
              <button class="btn btn-primary btn-xs" data-act="settle-loan" data-id="${l.id}">Settle</button>
            </div>
          </div>
        </div>`,
      )}
      ${!m.pending.length && !loans.length && html`<div class="empty-state">Zero pending udhaar. Peaceful life!</div>`}
    </div>`;
}

const TABS = [
  ['list', 'Transactions'],
  ['bills', 'Bills'],
  ['udhaar', 'Udhaar'],
] as const;

export function renderExpenses(): Html {
  const tab = app.expensesTab;
  return html`
    ${pageHeader(say('expensesTitle'), say('expensesSub'))}
    <div class="sub-tabs" data-tour="tabs">
      ${TABS.map(([id, label]) => html`<button class="sub-tab ${tab === id ? 'active' : ''}" data-act="expenses-tab" data-value="${id}" aria-pressed="${String(tab === id)}">${label}</button>`)}
    </div>
    ${tab === 'bills' ? renderBills() : tab === 'udhaar' ? renderUdhaar() : renderTransactions()}`;
}

function renderTransactions(): Html {
  const { state } = app;
  const { regretted } = computeMetrics(state, today());
  return html`
    <section class="card pad gap-b">
      <form class="row" data-submit="quick-add">
        <input class="glass-input" name="line" autocomplete="off" enterkeyhint="done" aria-label="Quick entry" placeholder='Try "Swiggy 340" or "Dinner 2400 split 4"' />
        <button class="btn btn-primary">Add</button>
      </form>
      ${
        state.accounts.some((a) => a.type === 'cash') &&
        html`
        <div class="quick-cash-row">
          ${CASH_CHIPS.map(([icon, title, amount]) => html`<button class="cash-chip tactile-press" data-act="quick-cash" data-title="${title}" data-amount="${amount}">${icon} ${title} ₹${amount}</button>`)}
        </div>`
      }
    </section>

    <section class="card gap-b" style="overflow:hidden">
      <button class="row pad wide" style="background:none;border:0;text-align:left;cursor:pointer" data-act="toggle-capture" aria-expanded="${String(app.captureOpen)}">
        <span><span class="strong" style="display:block">📩 ${say('capture')}</span><span class="muted">${app.smsEnabled ? 'Automatic SMS capture is on' : 'Paste messages or import a statement'}</span></span>
        <span class="acc label">${app.captureOpen ? 'Hide ▲' : 'Open ▼'}</span>
      </button>
      ${
        app.captureOpen &&
        html`
        <div class="pad" style="padding-top:0">
          <div class="grid-2 gap-b">
            <button class="btn ${app.captureTab === 'sms' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-act="capture-tab" data-value="sms">💬 Bank SMS</button>
            <button class="btn ${app.captureTab === 'csv' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-act="capture-tab" data-value="csv">📄 Bank CSV</button>
          </div>
          ${
            app.captureTab === 'sms'
              ? html`<form data-submit="paste-sms">
                <textarea class="glass-textarea" name="text" rows="4" aria-label="Bank messages" placeholder="Paste one or more bank messages, with a blank line between them"></textarea>
                <button class="btn btn-primary wide gap-t">Read messages</button>
              </form>`
              : html`<label class="form-lbl" for="csv-account">Which account is this statement for?</label>
              <select class="glass-input" id="csv-account">${state.accounts.filter((a) => a.type !== 'cash').map((a) => html`<option value="${a.id}">${a.name}</option>`)}</select>
              <button class="btn btn-primary wide gap-t" data-act="pick-csv">Choose CSV file</button>
              <p class="muted gap-t">Rows you already have are skipped.</p>`
          }
        </div>`
      }
    </section>

    <input class="glass-input" type="search" id="search" value="${app.search}" aria-label="Search" placeholder="Search name, category, note or amount" style="margin-bottom:9px" />
    <div class="pills-scroll">
      ${TYPES.map(([id, label]) => html`<button class="cat-pill ${app.type === id ? 'active' : ''}" data-act="type" data-value="${id}" aria-pressed="${String(app.type === id)}">${label}</button>`)}
    </div>
    ${regretted > 0 && html`<div class="card pad row gap-b regret-card"><span class="label">😭 Regret spend this cycle</span><strong class="tabular">${formatINR(regretted)}</strong></div>`}
    <section class="card tx-list-container" id="tx-list">${renderList()}</section>`;
}
