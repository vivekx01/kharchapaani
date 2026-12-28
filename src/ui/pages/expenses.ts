import { sortedTransactions } from '../../core/ledger';
import { app } from '../app';
import { html, type Html } from '../html';
import { transactionRow } from './home';

const TYPES = [
  ['all', 'All'],
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['refund', 'Refund'],
  ['transfer', 'Transfer'],
  ['udhaar', 'Udhaar'],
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
    if (
      app.type === 'udhaar' ? !t.split && t.type !== 'settlement' : app.type !== 'all' && t.type !== app.type
    )
      return false;
    return (
      !q ||
      `${t.title} ${t.category} ${t.note} ${t.split?.person ?? ''} ${Math.abs(t.amount)}`
        .toLowerCase()
        .includes(q)
    );
  });
  if (!found.length)
    return html`<div class="empty-state">${app.state.transactions.length ? 'No matching entries.' : 'Nothing here yet. Try "Swiggy 340" above.'}</div>`;
  return html`${found.slice(0, app.shown).map(transactionRow)}
    ${found.length > app.shown && html`<button class="btn btn-ghost" data-act="more">Show more (${found.length - app.shown} left)</button>`}`;
}

export function renderExpenses(): Html {
  const { state } = app;
  return html`
    <div class="section-header gap-b">
      <div>
        <h1 class="section-title page-title">Expenses</h1>
        <div class="muted">Quick entry, bank SMS and statements</div>
      </div>
    </div>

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
        <span><span class="strong" style="display:block">⚡ Smart Capture (SMS & CSV)</span><span class="muted">${app.smsEnabled ? 'Automatic SMS capture is on' : 'Paste messages or import a statement'}</span></span>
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
    <section class="card tx-list-container" id="tx-list">${renderList()}</section>`;
}
