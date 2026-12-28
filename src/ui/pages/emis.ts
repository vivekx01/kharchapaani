import { monthLabel } from '../../core/dates';
import { computeMetrics, emiForecast, type EmiStatus } from '../../core/metrics';
import { formatINR } from '../../core/money';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';
import { emiMethod } from '../sheets/emi';
import { say } from '../vibes';
import { pageHeader } from './header';

function chart(bars: { label: string; amount: number }[]): Html {
  const max = Math.max(1, ...bars.map((b) => b.amount));
  const short = (n: number) => (n >= 1000 ? `₹${Number((n / 1000).toFixed(1))}k` : `₹${Math.round(n)}`);
  return html`
    <div class="emi-bars" role="img" aria-label="${bars.map((b) => `${b.label} ${formatINR(b.amount)}`).join(', ')}">
      ${bars.map(
        (b) => html`
        <div class="emi-bar"><span>${short(b.amount)}</span>
          <div class="emi-bar-track"><div class="emi-bar-fill" style="height:${b.amount > 0 ? Math.max(6, Math.round((b.amount / max) * 100)) : 0}%"></div></div>
          <span>${b.label}</span></div>`,
      )}
    </div>`;
}

function card(s: EmiStatus): Html {
  const { emi } = s;
  const status =
    s.remaining === 0 || s.paidThisCycle
      ? html`<span class="status-pill st-paid">Paid ✓</span>`
      : s.overdue
        ? html`<span class="status-pill st-pend">Not confirmed ⚠</span>`
        : html`<span class="status-pill st-up">Upcoming</span>`;
  return html`
    <div class="card emi-card">
      <div class="row gap-b" style="align-items:flex-start">
        <div class="grow">
          <div class="strong">${emi.name}</div>
          <div class="muted">${[emi.lender, emiMethod(emi.emiType), `Day ${emi.debitDay}`].filter(Boolean).join(' • ')}</div>
        </div>
        <span class="finish-pill">${s.remaining === 0 ? 'Paid off ✓' : `Ends ${monthLabel(today(), s.monthsToFinish)}`}</span>
      </div>
      <div class="row gap-b">
        <div class="tabular strong acc" style="font-size:18px">${formatINR(emi.monthlyAmount)}<span class="muted">/mo</span></div>
        ${status}
      </div>
      <div class="progress-track gap-b"><div class="progress-fill" style="width:${Math.round((s.paid / emi.totalMonths) * 100)}%"></div></div>
      <div class="row">
        <span class="muted">${s.paid} / ${emi.totalMonths} paid (${s.remaining} left)</span>
        <div class="row-start">
          ${s.remaining > 0 && !s.paidThisCycle && html`<button class="btn btn-primary btn-sm" data-act="pay-emi" data-id="${emi.id}">Mark Paid</button>`}
          ${s.paidThisCycle && html`<button class="btn btn-ghost btn-sm" data-act="undo-emi" data-id="${emi.id}">↩ Undo</button>`}
          <button class="btn btn-ghost btn-sm" data-act="edit-emi" data-id="${emi.id}">Edit</button>
        </div>
      </div>
    </div>`;
}

export function renderEmis(): Html {
  const now = today();
  const m = computeMetrics(app.state, now);
  const soonest = [...m.activeEmis].sort((a, b) => a.monthsToFinish - b.monthsToFinish)[0];
  const bars = emiForecast(m.activeEmis).map((amount, i) => ({
    label: monthLabel(now, i, false),
    amount,
  }));
  return html`
    ${pageHeader(say('emisTitle'), say('emisSub'))}
    <section class="card pad gap-b" data-tour="emis">
      <div class="row">
        <div><div class="muted">Monthly EMI Total</div><div class="hero-num fig-lg">${rolling(formatINR(m.emiBurden))}</div></div>
        <button class="btn btn-primary btn-sm" data-act="add-emi">+ Add EMI</button>
      </div>
      ${m.activeEmis.length > 0 && html`<div class="muted">${formatINR(m.emiRemaining)} left to pay in all</div>`}
      ${soonest && html`<div class="quote gap-t">🎯 Next freedom: <strong>${soonest.emi.name}</strong> ends <strong>${monthLabel(now, soonest.monthsToFinish)}</strong>, freeing ${formatINR(soonest.emi.monthlyAmount)}/mo</div>`}
    </section>

    ${
      m.activeEmis.length > 0 &&
      html`
      <section class="card pad gap-b">
        <div class="row"><span class="strong">Next 6 months</span><span class="muted">${monthLabel(now, 0)} – ${monthLabel(now, 5)}</span></div>
        ${chart(bars)}
      </section>`
    }

    <section class="card pad gap-b">
      <button class="row wide" style="background:none;border:0;cursor:pointer" data-act="toggle-calculator" aria-expanded="${String(app.calculatorOpen)}">
        <span class="strong">🧮 EMI Calculator</span><span class="acc label">${app.calculatorOpen ? 'Hide ▲' : 'Open ▼'}</span>
      </button>
      ${
        app.calculatorOpen &&
        html`
        <form id="calculator" class="grid-3 gap-t">
          <div><label class="form-lbl" for="calc-p">Amount ₹</label><input class="glass-input" id="calc-p" name="p" type="number" inputmode="decimal" value="50000" /></div>
          <div><label class="form-lbl" for="calc-r">Rate % a year</label><input class="glass-input" id="calc-r" name="r" type="number" step="0.1" inputmode="decimal" value="12" /></div>
          <div><label class="form-lbl" for="calc-n">Months</label><input class="glass-input" id="calc-n" name="n" type="number" inputmode="numeric" value="12" /></div>
        </form>
        <div class="strong acc gap-t" id="calc-result" aria-live="polite"></div>`
      }
    </section>

    ${m.emis.length ? m.emis.map(card) : html`<div class="empty-state">No EMIs yet. Tap <strong>+ Add EMI</strong> to track one.</div>`}`;
}
