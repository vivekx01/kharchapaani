import { CATEGORIES, categoryIcon } from '../../core/categories';
import { formatShortDate } from '../../core/dates';
import { levelInfo, SALARY_SAVE, salaryNudge } from '../../core/game';
import { openLoans, settlementOf, sortedTransactions } from '../../core/ledger';
import { computeMetrics, personalShare } from '../../core/metrics';
import { formatINR } from '../../core/money';
import type { Mood, Transaction } from '../../core/types';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';
import { icons } from '../icons';
import { downloadLink } from '../updates';
import { say } from '../vibes';
import { pageHeader } from './header';

export const MOOD_LABELS: Record<Mood, string> = {
  worth: '🔥 Worth it',
  regret: '😭 Regret',
  essential: '🫡 Essential',
};

export function transactionRow(tx: Transaction, showMood = false): Html {
  const account = app.state.accounts.find((a) => a.id === tx.accountId);
  const to = app.state.accounts.find((a) => a.id === tx.toAccountId);
  const settled = tx.split && settlementOf(app.state, tx.id);
  const sign = {
    expense: '-',
    income: '+',
    refund: '+',
    settlement: tx.amount < 0 ? '-' : '+',
    transfer: '⇄ ',
    adjustment: tx.amount < 0 ? '-' : '+',
  }[tx.type];
  const tone =
    tx.type === 'settlement'
      ? tx.amount < 0
        ? 'expense'
        : 'income'
      : tx.type === 'adjustment'
        ? 'transfer'
        : tx.type;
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
    <div class="tx-card" data-act="tx-detail" data-id="${tx.id}">
      <span class="tx-icon-box" aria-hidden="true">${categoryIcon(tx.category)}</span>
      <div class="tx-info">
        <div data-act="tx-detail" data-id="${tx.id}" role="button" tabindex="0"><span class="tx-title-row"><span class="tx-title">${tx.title}</span>${badges}</span>
        <span class="tx-sub" style="display:block">${tx.category} • ${formatShortDate(tx.date, today())} • ${account?.short}${to && html` → ${to.short}`}</span></div>
        ${showMood && tx.type === 'expense' && html`<button class="mood-chip ${tx.mood}" data-act="mood" data-id="${tx.id}" aria-label="Mood: ${tx.mood ? MOOD_LABELS[tx.mood] : 'not set'}. Tap to change">${tx.mood ? MOOD_LABELS[tx.mood] : 'Mood'}</button>`}
      </div>
      <span class="tx-amount ${tone} tabular">
        ${sign}${formatINR(Math.abs(tx.amount), { paise: true })}
        ${tx.split && !settled && html`<span class="inf" style="display:block;font-size:11px">Share ${formatINR(personalShare(tx))}</span>`}
      </span>
    </div>`;
}

export function renderHome(): Html {
  const { state } = app;
  const m = computeMetrics(state, today());
  const list = sortedTransactions(state)
    .filter((t) => app.homeCategory === 'All' || t.category === app.homeCategory)
    .slice(0, 8);
  const people = [...m.pending.map((t) => t.split!.person), ...openLoans(state, 'lena').map((l) => l.person)];
  const info = levelInfo(state.game.xp);
  const used = Math.round((m.spent / Math.max(1, state.profile.monthlyBudget)) * 100);

  return html`
    ${pageHeader(state.profile.name || 'KharchaPaani', say('greet'))}

    ${
      state.demoMode &&
      html`
      <div class="demo-banner">
        <span>✦ You're exploring sample data</span>
        <button class="btn btn-primary btn-sm" data-act="start-fresh">Start fresh</button>
      </div>`
    }

    ${
      app.update &&
      html`
      <div class="udhaar-strip">
        <div class="grow"><div class="label inf">Update available</div><div class="strong">Version ${app.update}</div></div>
        <button class="btn btn-ghost btn-sm" data-act="skip-update">Skip</button>
        ${downloadLink()}
      </div>`
    }

    ${
      salaryNudge(state, today()) &&
      html`
      <div class="demo-banner salary-banner">
        <span>💸 Salary week! Save ${formatINR(SALARY_SAVE)} first?</span>
        <span class="row-start">
          <button class="btn btn-primary btn-sm" data-act="salary-save">Save ₹2k</button>
          <button class="btn btn-ghost btn-sm" data-act="salary-dismiss" aria-label="Not this month">✕</button>
        </span>
      </div>`
    }

    <div class="xp-strip">
      <button class="xp-main" data-act="levels" aria-label="Level ${info.level}, ${info.rank}. ${info.into} of ${info.needed} XP">
        <span class="xp-badge">⚡ Lvl ${info.level}</span>
        <span class="grow"><span class="row muted"><span class="truncate">${info.rank}</span><span>${info.into}/${info.needed} XP</span></span>
          <span class="progress-track" style="display:block"><span class="progress-fill" style="display:block;width:${info.percent}%"></span></span></span>
      </button>
      <button class="mini-pill accent" data-act="wrapped">🎁 Wrapped</button>
    </div>

    <div class="hero-tilt-stage">
      <section class="hero-balance-card" id="hero" data-tour="hero">
        <div class="hero-glint"></div>
        <div class="hero-label-row"><span>${say('balance')}</span></div>
        <div class="hero-amount-display hero-num">${rolling(formatINR(m.net))}</div>
        <div class="hero-sub-grid">
          <div class="hero-sub-tile">
            <div class="hero-sub-icon inc">${icons.in}</div>
            <div class="grow"><div class="tile-label truncate">${say('income')}</div><div class="tile-value">${rolling(formatINR(m.income))}</div></div>
          </div>
          <div class="hero-sub-tile">
            <div class="hero-sub-icon exp">${icons.out}</div>
            <div class="grow"><div class="tile-label truncate">${say('spends')}</div><div class="tile-value">${rolling(formatINR(m.spent))}</div></div>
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

    <section class="card pulse-card" data-tour="safe">
      <div class="row gap-b">
        <div>
          <div class="muted">${say('safe')}</div>
          <div class="hero-num fig acc">${rolling(formatINR(m.safeToSpend))}</div>
        </div>
        <div class="right">
          <div class="tabular strong">${formatINR(m.dailySafe)}/day</div>
          <div class="safe-meta">⚡ ${used}% budget • ${m.cycle.daysLeft}d left</div>
        </div>
      </div>
      <div class="progress-track" role="img" aria-label="${used}% of your monthly budget used">
        <div class="progress-fill ${used > 100 ? 'danger' : used > 85 ? 'warn' : ''}" style="width:${Math.min(100, used)}%"></div>
      </div>
      <div class="muted gap-t">${formatINR(m.spent)} / ${formatINR(state.profile.monthlyBudget)} ${say('budgetUsed')}</div>
    </section>

    ${
      m.lena > 0 &&
      html`
      <div class="udhaar-strip" data-tour="udhaar">
        <div class="grow" data-act="page" data-page="expenses" data-tab="udhaar" role="button" tabindex="0">
          <div class="label inf">🤝 ${say('udhaar')}</div>
          <div class="strong">${people[0]}${people.length > 1 && html` + ${people.length - 1} more`} owe <span class="tabular acc">${formatINR(m.lena)}</span></div>
        </div>
        <button class="btn btn-primary btn-sm" data-act="settle-all">${say('settle')}</button>
      </div>`
    }

    <div class="section-header">
      <h2 class="section-title">${say('recent')}</h2>
      <button class="link-accent" data-act="page" data-page="expenses">${say('seeAll')}</button>
    </div>
    <div class="pills-scroll">
      ${['All', ...CATEGORIES.map((c) => c.id)].map(
        (c) => html`
        <button class="cat-pill ${app.homeCategory === c ? 'active' : ''}" data-act="home-category" data-value="${c}" aria-pressed="${String(app.homeCategory === c)}">${c}</button>`,
      )}
    </div>
    <section class="card tx-list-container">
      ${list.length ? list.map((t) => transactionRow(t)) : html`<div class="empty-state">${app.homeCategory === 'All' ? say('empty') : `Nothing in ${app.homeCategory} yet.`}</div>`}
    </section>`;
}
