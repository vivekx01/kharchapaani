import { monthLabel } from '../../core/dates';
import { computeMetrics, emiForecast, type EmiStatus } from '../../core/metrics';
import { formatINR } from '../../core/money';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';

function chart(bars: { label: string; amount: number }[]): Html {
  const max = Math.max(1, ...bars.map((b) => b.amount));
  const short = (n: number) => (n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${Math.round(n)}`);
  return html`
    <svg viewBox="0 0 360 112" class="chart" role="img" aria-label="${bars.map((b) => `${b.label} ${formatINR(b.amount)}`).join(', ')}">
      ${bars.map((b, i) => {
        const x = 18 + i * 58;
        const h = b.amount > 0 ? Math.max(10, Math.round((b.amount / max) * 66)) : 4;
        return html`
          <text x="${x + 16}" y="${82 - h}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-family="var(--font-mono)">${short(b.amount)}</text>
          <rect x="${x}" y="${88 - h}" width="32" height="${h}" rx="6" fill="${b.amount > 0 ? 'var(--accent)' : 'rgba(255,255,255,0.12)'}" />
          <text x="${x + 16}" y="106" text-anchor="middle" fill="var(--text-secondary)" font-size="11">${b.label}</text>`;
      })}
    </svg>`;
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
          <div class="muted">${[emi.lender, emi.emiType, `Day ${emi.debitDay}`].filter(Boolean).join(' • ')}</div>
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
    label: monthLabel(now, i + 1, false),
    amount,
  }));
  return html`
    <div class="section-header gap-b">
      <div>
        <h1 class="section-title page-title">Ongoing EMIs</h1>
        <div class="muted">What you owe, and when it ends</div>
      </div>
      <button class="btn btn-primary btn-sm" data-act="add-emi">+ Add EMI</button>
    </div>

    ${
      m.activeEmis.length > 0 &&
      html`
      <section class="card pad gap-b">
        <div class="row" style="align-items:flex-start">
          <div><div class="muted">Monthly EMI Burden</div><div class="hero-num fig-lg">${rolling(formatINR(m.emiBurden))}<span class="muted">/mo</span></div></div>
          <div class="right"><div class="muted">Remaining</div><div class="tabular strong acc">${formatINR(m.emiRemaining)}</div></div>
        </div>
        ${soonest && html`<div class="quote gap-t">🎯 Next freedom: <strong>${soonest.emi.name}</strong> ends <strong>${monthLabel(now, soonest.monthsToFinish)}</strong>, freeing ${formatINR(soonest.emi.monthlyAmount)}/mo</div>`}
      </section>
      <section class="card pad gap-b">
        <div class="row"><span class="strong">Next 6 months</span><span class="muted">${monthLabel(now, 1)} – ${monthLabel(now, 6)}</span></div>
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
