import { computeMetrics, noSpendStreak, sipValue } from '../../core/metrics';
import { formatINR } from '../../core/money';
import { app, today } from '../app';
import { rolling } from '../effects';
import { html, type Html } from '../html';
import { say } from '../vibes';
import { pageHeader } from './header';

const TIPS = [
  [
    '24-Hour Cart Freeze',
    'Leave your Swiggy or Amazon cart overnight. Many impulse buys feel unnecessary by morning.',
  ],
  [
    'Long Recharge Hack',
    'Compare the cost per day. An 84-day mobile plan is often cheaper than three 28-day ones.',
  ],
  [
    'Pay Yourself First',
    'Set your SIP or savings transfer for just after payday, and spend from what remains.',
  ],
  ['Tiffin & Chai Rule', 'Skipping two ₹250 café coffees a week saves about ₹2,000 a month.'],
  [
    '30% Card Limit Cap',
    'Using less than about 30% of your card limit, and paying in full, helps your credit score.',
  ],
  ['Audit Dead OTT Subs', 'Cancel any streaming app you have not opened in the last 21 days.'],
] as const;

const SLIDERS = [
  ['monthly', 'Monthly', 500, 100000, 500],
  ['rate', 'Yearly return', 1, 30, 0.5],
  ['years', 'Years', 1, 40, 1],
] as const;

export function sipLabel(key: 'monthly' | 'rate' | 'years'): string {
  const { sip } = app.state;
  return key === 'monthly' ? formatINR(sip.monthly) : key === 'rate' ? `${sip.rate}%` : String(sip.years);
}

export function renderGullak(): Html {
  const { state } = app;
  const m = computeMetrics(state, today());
  const streak = noSpendStreak(state, today());
  const rank = m.savingsRate >= 25 ? 'rankHigh' : m.savingsRate >= 12 ? 'rankMid' : 'rankLow';
  return html`
    ${pageHeader(say('gullakTitle'), say('gullakSub'))}
    <section class="hero-balance-card gap-b" data-tour="gullak">
      <div class="hero-label-row"><span>Gullak Total</span>${m.income > 0 && html`<span class="hero-badge">${say(rank)}</span>`}</div>
      <div class="hero-amount-display hero-num">${rolling(formatINR(m.gullak))}</div>
      <div class="hero-sub-grid">
        <div class="hero-sub-tile"><div class="hero-sub-icon inc">%</div><div><div class="tile-label">Savings rate</div><div class="tile-value">${m.income > 0 ? `${m.savingsRate}%` : '–'}</div></div></div>
        <div class="hero-sub-tile"><div class="hero-sub-icon inc">🔥</div><div><div class="tile-label">No-spend streak</div><div class="tile-value">${streak} ${streak === 1 ? 'day' : 'days'}</div></div></div>
      </div>
    </section>

    <div class="section-header"><h2 class="section-title">Goals Vault</h2><button class="btn btn-primary btn-sm" data-act="add-goal">+ Goal</button></div>
    <div class="stack gap-b">
      ${
        state.goals.length
          ? state.goals.map((g) => {
              const done = Math.min(100, Math.round((g.saved / g.target) * 100));
              return html`
            <div class="card pad">
              <div class="row">
                <div class="grow" data-act="edit-goal" data-id="${g.id}" role="button" tabindex="0">
                  <div class="strong truncate">🐷 ${g.name}</div>
                  <div class="muted">${formatINR(g.saved)} / ${formatINR(g.target)} (${done}%)</div>
                </div>
                <button class="btn btn-ghost btn-sm" data-act="edit-goal" data-id="${g.id}">Edit</button>
                <button class="btn btn-primary btn-sm" data-act="save-to-goal" data-id="${g.id}">+₹500</button>
              </div>
              <div class="progress-track gap-t"><div class="progress-fill" style="width:${done}%"></div></div>
            </div>`;
            })
          : html`<div class="empty-state">No goals yet. Create your first Gullak!</div>`
      }
    </div>
    ${state.goals.length > 0 && html`<p class="muted gap-b">Gullak money stays in your accounts. It is only kept out of ${say('safe')}.</p>`}

    <section class="card pad gap-b">
      <h2 class="strong gap-b">SIP Estimator</h2>
      ${SLIDERS.map(
        ([key, label, min, max, step]) => html`
        <label class="slider"><span class="row muted"><span>${label}</span><strong data-sip-value="${key}">${sipLabel(key)}</strong></span>
          <input type="range" min="${min}" max="${max}" step="${step}" value="${state.sip[key]}" data-sip="${key}" /></label>`,
      )}
      <div class="strong pos gap-t" id="sip-result" aria-live="polite">Est. value: ${formatINR(sipValue(state.sip))}</div>
      <p class="muted">An estimate only. Real returns go up and down, and are not guaranteed.</p>
    </section>

    <div class="section-header"><h2 class="section-title">Desi Nuske</h2></div>
    <div class="stack">
      ${TIPS.map(([title, text]) => html`<div class="card pad"><div class="strong">💡 ${title}</div><div class="muted">${text}</div></div>`)}
    </div>`;
}
