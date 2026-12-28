import { computeMetrics } from '../../core/metrics';
import { formatINR } from '../../core/money';
import type { Account } from '../../core/types';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';
import { say } from '../vibes';
import { pageHeader } from './header';

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
};

const KINDS: Record<Account['type'], { label: string; icon: string }> = {
  savings: { label: 'Bank Account', icon: '🏦' },
  credit: { label: 'Credit Card', icon: '💳' },
  wallet: { label: 'UPI Wallet', icon: '👛' },
  cash: { label: 'Cash', icon: '💵' },
};

function card(a: Account, balance: number, canWithdraw: boolean): Html {
  const credit = a.type === 'credit';
  const hasNumber = credit || a.type === 'savings';
  const used = credit && a.limit ? Math.max(0, Math.round((balance / a.limit) * 100)) : null;
  return html`
    <div class="card acc-card">
      <div class="acc-top" data-act="edit-account" data-id="${a.id}" role="button" tabindex="0">
        <div class="acc-icon ${a.type}" aria-hidden="true">${KINDS[a.type].icon}</div>
        <div class="grow">
          <div class="acc-name truncate">${a.name}</div>
          <div class="acc-meta"><span class="acc-type ${a.type}">${KINDS[a.type].label}</span>${a.mask && html`<span class="muted">••${a.mask}</span>`}</div>
        </div>
        <div class="right">
          <div class="acc-balance tabular ${credit ? 'neg' : 'acc-pos'}">${formatINR(balance, { paise: true })}</div>
          <div class="muted">${credit ? 'Total due' : 'Available'}</div>
        </div>
      </div>
      ${
        used !== null &&
        html`
        <div class="row muted gap-t"><span>Limit ${formatINR(a.limit!)}</span><strong class="${used > 30 ? 'neg' : 'pos'}">${used}% used</strong></div>
        <div class="progress-track"><div class="progress-fill ${used > 70 ? 'danger' : used > 30 ? 'warn' : ''}" style="width:${Math.min(100, used)}%"></div></div>`
      }
      <div class="acc-foot">
        <span class="muted">${credit ? `Bill ${ordinal(a.billDay ?? 15)} • Due ${ordinal(a.dueDay ?? 5)}` : hasNumber && !a.mask ? 'Add last digits to match SMS' : ''}</span>
        <span class="row-start">
          ${credit && balance > 0 && html`<button class="btn btn-primary btn-xs" data-act="pay-card" data-id="${a.id}">Pay Bill</button>`}
          ${a.type === 'cash' && canWithdraw && html`<button class="btn btn-ghost btn-xs" data-act="atm" data-id="${a.id}">ATM Withdrawal</button>`}
          <button class="btn btn-ghost btn-xs" data-act="edit-account" data-id="${a.id}">Edit</button>
        </span>
      </div>
    </div>`;
}

const ORDER: Account['type'][] = ['savings', 'credit', 'wallet', 'cash'];

export function renderBanks(): Html {
  const { accounts } = app.state;
  const m = computeMetrics(app.state, today());
  const sorted = [...accounts].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  const canWithdraw = accounts.some((a) => a.type === 'savings');
  return html`
    ${pageHeader(say('banksTitle'), say('banksSub'))}
    <section class="card banks-hero gap-b">
      <div class="row gap-b" style="align-items:flex-start">
        <div><div class="muted">Total Liquidity</div><div class="hero-num fig-xl">${rolling(formatINR(m.liquid))}</div></div>
        ${m.cardDues > 0 && html`<div class="due-pill">Card Due<br />${formatINR(m.cardDues)}</div>`}
      </div>
      <div class="grid-2" data-tour="bank-actions">
        <button class="btn btn-primary" data-act="pay-card">💳 ${say('payCard')}</button>
        <button class="btn btn-ghost" data-act="transfer">🔁 Transfer</button>
      </div>
    </section>
    <div class="section-header">
      <h2 class="section-title">Your Accounts (${accounts.length})</h2>
      <button class="btn btn-ghost btn-sm" data-act="add-account">+ Add Account</button>
    </div>
    ${sorted.map((a) => card(a, m.balances.get(a.id) ?? 0, canWithdraw))}`;
}
