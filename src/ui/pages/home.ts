import { CATEGORIES, categoryIcon } from '../../core/categories';
import { formatShortDate, fromISO } from '../../core/dates';
import { settlementOf, sortedTransactions } from '../../core/ledger';
import { computeMetrics, personalShare } from '../../core/metrics';
import { formatINR } from '../../core/money';
import type { Transaction } from '../../core/types';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';
import { icons } from '../icons';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
}

export function transactionRow(tx: Transaction): Html {
  const account = app.state.accounts.find((a) => a.id === tx.accountId);
  const to = app.state.accounts.find((a) => a.id === tx.toAccountId);
  const settled = tx.split && settlementOf(app.state, tx.id);
  const sign = {
    expense: '-',
    income: '+',
    refund: '+',
    settlement: '+',
    transfer: '⇄ ',
    adjustment: tx.amount < 0 ? '-' : '+',
  }[tx.type];
  const tone = tx.type === 'settlement' ? 'income' : tx.type === 'adjustment' ? 'transfer' : tx.type;
  const badges = [
    account?.type === 'cash' && html`<span class="micro-badge b-cash">Cash</span>`,
    tx.split && html`<span class="micro-badge b-split">${settled ? 'Settled' : 'Split'}</span>`,
    tx.type === 'refund' && html`<span class="micro-badge b-refund">Refund</span>`,
    to?.type === 'credit' && html`<span class="micro-badge b-cc">Card bill</span>`,
    tx.source === 'sms' && tx.type !== 'adjustment' && html`<span class="micro-badge b-cc">Auto</span>`,
  ]
    .filter(Boolean)
    .slice(0, 2);
  return html`
    <button class="tx-card" data-act="tx-detail" data-id="${tx.id}">
      <span class="tx-icon-box" aria-hidden="true">${categoryIcon(tx.category)}</span>
      <span class="tx-info">
        <span class="tx-title-row"><span class="tx-title">${tx.title}</span>${badges}</span>
        <span class="tx-sub" style="display:block">${tx.category} • ${formatShortDate(tx.date, today())} • ${account?.short}${to && html` → ${to.short}`}</span>
      </span>
      <span class="tx-amount ${tone} tabular">
        ${sign}${formatINR(Math.abs(tx.amount), { paise: true })}
        ${tx.split && !settled && html`<span class="inf" style="display:block;font-size:11px">Share ${formatINR(personalShare(tx))}</span>`}
      </span>
    </button>`;
}

export function renderHome(): Html {
  const { state } = app;
  const m = computeMetrics(state, today());
  const name = state.profile.name || 'there';
  const list = sortedTransactions(state)
    .filter((t) => app.homeCategory === 'All' || t.category === app.homeCategory)
    .slice(0, 8);
  const firstPending = m.pending[0];
  const day = (iso: string) => String(fromISO(iso).getDate()).padStart(2, '0');
  const used = Math.round((m.spent / Math.max(1, state.profile.monthlyBudget)) * 100);

  return html`
    <header class="top-header">
      <div class="grow">
        <div class="greeting-sub"><span>${greeting()}</span></div>
        <h1 class="brand-title truncate">${name}</h1>
      </div>
      <div class="header-actions">
        <span class="mono-tag">Cycle ${day(m.cycle.start)}→${day(m.cycle.end)}</span>
        <button class="icon-btn" data-act="settings" aria-label="Settings">${icons.settings}</button>
      </div>
    </header>

    ${
      state.demoMode &&
      html`
      <div class="demo-banner">
        <span>✦ <strong>You're exploring sample data</strong></span>
        <button class="btn btn-primary btn-sm" data-act="start-fresh">Start fresh</button>
      </div>`
    }

    <div class="hero-tilt-stage">
      <section class="hero-balance-card" id="hero">
        <div class="hero-glint"></div>
        <div class="hero-label-row"><span>Total Balance</span></div>
        <div class="hero-amount-display hero-num extruded">${rolling(formatINR(m.net))}</div>
        <div class="hero-sub-grid">
          <div class="hero-sub-tile">
            <div class="hero-sub-icon inc">${icons.in}</div>
            <div><div class="label">Income</div><div class="hero-num sub-title">${rolling(formatINR(m.income))}</div></div>
          </div>
          <div class="hero-sub-tile">
            <div class="hero-sub-icon exp">${icons.out}</div>
            <div><div class="label">Expenses</div><div class="hero-num sub-title">${rolling(formatINR(m.spent))}</div></div>
          </div>
        </div>
      </section>
    </div>

    ${
      state.review.length > 0 &&
      html`
      <div class="udhaar-strip review-strip">
        <div>
          <div class="label">⚠ Needs your review</div>
          <div class="strong">${state.review.length} bank ${state.review.length === 1 ? 'message' : 'messages'} to confirm</div>
        </div>
        <button class="btn btn-primary btn-sm" data-act="review">Review</button>
      </div>`
    }

    <section class="card pulse-card">
      <div class="row gap-b">
        <div>
          <div class="muted">Safe to Spend</div>
          <div class="hero-num fig pos">${rolling(formatINR(m.safeToSpend))}</div>
        </div>
        <div class="right">
          <div class="tabular strong">${formatINR(m.dailySafe)}/day</div>
          <div class="muted">⚡ ${m.upiShare}% UPI • ${m.cycle.daysLeft}d left</div>
        </div>
      </div>
      <div class="progress-track" role="img" aria-label="${used}% of your monthly budget used">
        <div class="progress-fill ${used > 100 ? 'danger' : used > 85 ? 'warn' : ''}" style="width:${Math.min(100, used)}%"></div>
      </div>
      <div class="muted gap-t">${formatINR(m.spent)} of your ${formatINR(state.profile.monthlyBudget)} budget</div>
    </section>

    ${
      firstPending?.split &&
      html`
      <div class="udhaar-strip">
        <div class="grow">
          <div class="label inf">🤝 Pending Udhaar</div>
          <div class="strong">${firstPending.split.person} ${m.pending.length > 1 && html`+ ${m.pending.length - 1} more `}owe <span class="tabular pos">${formatINR(m.recoverable)}</span></div>
        </div>
        ${
          m.pending.length === 1
            ? html`<button class="btn btn-primary btn-sm" data-act="settle" data-id="${firstPending.id}">Mark Settled</button>`
            : html`<button class="btn btn-primary btn-sm" data-act="show-udhaar">View</button>`
        }
      </div>`
    }

    <div class="section-header">
      <h2 class="section-title">Transactions</h2>
      <button class="link-accent" data-act="page" data-page="expenses">See all →</button>
    </div>
    <div class="pills-scroll">
      ${['All', ...CATEGORIES.map((c) => c.id)].map(
        (c) => html`
        <button class="cat-pill ${app.homeCategory === c ? 'active' : ''}" data-act="home-category" data-value="${c}" aria-pressed="${String(app.homeCategory === c)}">${c !== 'All' && categoryIcon(c)} ${c}</button>`,
      )}
    </div>
    <section class="card tx-list-container">
      ${list.length ? list.map(transactionRow) : html`<div class="empty-state">${app.homeCategory === 'All' ? 'Nothing here yet. Tap + to add your first transaction.' : `Nothing in ${app.homeCategory} yet.`}</div>`}
    </section>`;
}
