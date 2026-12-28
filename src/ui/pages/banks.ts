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

const subtitle = (a: Account) =>
  a.type === 'cash'
    ? 'Physical cash in hand'
    : a.type === 'wallet'
      ? 'Wallet'
      : a.mask
        ? `••${a.mask}`
        : 'Add last digits to match SMS';

function head(a: Account, balance: number, right?: Html): Html {
  const tone = a.type === 'credit' ? 'neg' : a.type === 'savings' ? '' : 'pos';
  return html`
    <div class="row">
      <div class="row-start">
        <div class="bank-badge" style="background:${a.color}">${a.short}</div>
        <div class="grow">
          <div class="strong truncate">${a.name}</div>
          <div class="muted">${subtitle(a)}</div>
        </div>
      </div>
      <div class="right"><div class="tabular strong ${tone}">${formatINR(balance, { paise: true })}</div>${right}</div>
    </div>`;
}

export function renderBanks(): Html {
  const m = computeMetrics(app.state, today());
  const of = (...types: Account['type'][]) => app.state.accounts.filter((a) => types.includes(a.type));
  const balance = (a: Account) => m.balances.get(a.id) ?? 0;
  const plain = (a: Account) =>
    html`<button class="card bank-card tactile-press" data-act="edit-account" data-id="${a.id}">${head(a, balance(a))}</button>`;
  const section = (title: string, list: Account[], view: (a: Account) => Html) =>
    list.length > 0 &&
    html`<div class="section-header section-gap"><h2 class="section-title sub-title">${title}</h2></div>${list.map(view)}`;

  return html`
    ${pageHeader(say('banksTitle'), say('banksSub'))}
    <div class="grid-2 gap-b" data-tour="bank-actions">
      <button class="btn btn-primary" data-act="pay-card">💳 ${say('payCard')}</button>
      <button class="btn btn-ghost" data-act="transfer">🔁 Transfer</button>
    </div>

    <section class="card pad">
      <div class="grid-2 gap-b">
        <div><div class="muted">Total Liquid</div><div class="hero-num fig pos">${rolling(formatINR(m.liquid))}</div></div>
        <div class="right"><div class="muted">Credit Card Dues</div><div class="hero-num fig neg">${rolling(formatINR(m.cardDues))}</div></div>
      </div>
      <button class="btn btn-ghost wide" data-act="add-account">+ Add Account</button>
    </section>

    ${section('Savings Accounts', of('savings'), plain)}
    ${section('Credit Cards', of('credit'), (a) => {
      const used = a.limit ? Math.max(0, Math.round((balance(a) / a.limit) * 100)) : 0;
      return html`
        <div class="card bank-card">
          <div data-act="edit-account" data-id="${a.id}" role="button" tabindex="0">${head(a, balance(a), html`<div class="muted">${a.limit ? `Limit ${formatINR(a.limit)}` : ''}</div>`)}</div>
          <div class="progress-track gap-t"><div class="progress-fill ${used > 70 ? 'danger' : used > 30 ? 'warn' : ''}" style="width:${Math.min(100, used)}%"></div></div>
          <div class="row gap-t">
            <span class="muted">${a.limit ? `${used}% used • ` : ''}Bill ${ordinal(a.billDay ?? 15)} • Due ${ordinal(a.dueDay ?? 5)}</span>
            ${balance(a) > 0 && html`<button class="btn btn-primary btn-sm" data-act="pay-card" data-id="${a.id}">Pay Bill</button>`}
          </div>
        </div>`;
    })}
    ${section('Wallets & Cash', of('wallet', 'cash'), (a) =>
      a.type === 'cash' && of('savings').length
        ? html`<div class="card bank-card"><div data-act="edit-account" data-id="${a.id}" role="button" tabindex="0">${head(a, balance(a))}</div>
          <button class="btn btn-ghost wide gap-t" data-act="atm" data-id="${a.id}">Withdraw ATM Cash</button></div>`
        : plain(a),
    )}`;
}
