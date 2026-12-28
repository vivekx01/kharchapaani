import { freezeReady, hoursLeft, levelInfo, quests, XP } from '../../core/game';
import { computeMetrics, noSpendStreak, sipValue } from '../../core/metrics';
import { formatINR } from '../../core/money';
import type { Sip } from '../../core/types';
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

const SIP_AMOUNTS = [100, 500, 1000, 2000, 5000];
const SIP_YEARS = [3, 5, 10, 15, 20];
export const SIP_LIMITS: Record<keyof Sip, [min: number, max: number]> = {
  monthly: [50, 1_000_000],
  rate: [1, 30],
  years: [1, 40],
};

export const sipTitle = ({ monthly, years }: Sip): string => `• ${formatINR(monthly)}/mo • ${years}y`;

export function sipSummary(sip: Sip): Html {
  const invested = sip.monthly * sip.years * 12;
  const value = sipValue(sip);
  return html`<div class="muted">Invested ${formatINR(invested)} • Est. gains +${formatINR(value - invested)}</div>
    <div class="strong pos" style="font-size:18px">Total: ${formatINR(value)}</div>`;
}

function panel(id: 'sip' | 'tips', title: Html, body: () => Html): Html {
  const open = app.panels.has(id);
  return html`
    <section class="card panel gap-b">
      <button class="panel-head" data-act="toggle-panel" data-value="${id}" aria-expanded="${String(open)}"><span>${title}</span><span class="panel-arrow" aria-hidden="true">▾</span></button>
      ${open && html`<div class="panel-body">${body()}</div>`}
    </section>`;
}

function sipPlanner(): Html {
  const { sip } = app.state;
  const custom = app.sipCustom || !SIP_AMOUNTS.includes(sip.monthly);
  const number = (key: keyof Sip, label: string, step: number) => html`
    <label><span class="form-lbl">${label}</span><input class="glass-input" type="number" inputmode="decimal" min="${SIP_LIMITS[key][0]}" max="${SIP_LIMITS[key][1]}" step="${step}" value="${sip[key]}" data-sip="${key}" /></label>`;
  const chip = (key: keyof Sip, value: number, label: string, on: boolean, style = '') =>
    html`<button class="choice ${style} ${on ? 'active' : ''}" data-act="sip" data-key="${key}" data-value="${value}" aria-pressed="${String(on)}">${label}</button>`;
  return html`
    <div class="form-lbl">Monthly amount</div>
    <div class="grid-3 gap-b">
      ${SIP_AMOUNTS.map((n) => chip('monthly', n, formatINR(n), !custom && sip.monthly === n))}
      <button class="choice ${custom ? 'active' : ''}" data-act="sip-custom" aria-pressed="${String(custom)}">${say('sipCustom')}</button>
    </div>
    ${custom && html`<div class="gap-b">${number('monthly', 'Your amount (₹)', 50)}</div>`}
    <div class="grid-2 gap-b">${number('years', 'Years', 1)}${number('rate', 'Yearly return (%)', 0.5)}</div>
    <div class="wrap gap-b">${SIP_YEARS.map((n) => chip('years', n, `${n}Y`, sip.years === n, 'round'))}</div>
    <div id="sip-result" aria-live="polite">${sipSummary(sip)}</div>
    <p class="muted gap-t">An estimate only. Real returns go up and down, and are not guaranteed.</p>`;
}

function questList(): Html {
  const q = quests(app.state, today());
  const row = (title: string, note: string, xp: number, icon: string, done: boolean) => html`
    <div class="quest-row ${done ? 'done' : ''}">
      <div class="grow"><div class="strong">${icon} ${title}</div><div class="muted">${note}</div></div>
      <span class="finish-pill">+${xp} XP</span>
    </div>`;
  return html`
    <div class="stack gap-b">
      ${row('No-Swiggy Day', q.noFood ? 'Nothing spent on Food so far. Counts when the day ends' : 'Food spent today. Try again tomorrow', XP.noFood, q.noFood ? '⏳' : '🍴', false)}
      ${row('Zero Udhaar Week', q.noUdhaar ? 'All clear. Counts when the week ends' : 'Settle all udhaar before Monday', XP.noUdhaar, '⏳', false)}
      ${row('Gullak Drop', q.goal ? 'Done for today' : 'Put money in any goal today', XP.goal, q.goal ? '✅' : '⏳', q.goal)}
    </div>`;
}

export function renderGullak(): Html {
  const { state } = app;
  const m = computeMetrics(state, today());
  const streak = noSpendStreak(state, today());
  const info = levelInfo(state.game.xp);
  const freeze = freezeReady(state, today());
  const finished = m.emis.filter((e) => e.remaining === 0);
  return html`
    ${pageHeader(say('gullakTitle'), say('gullakSub'))}
    <section class="hero-balance-card gap-b" data-tour="gullak">
      <div class="hero-label-row"><span>Gullak Total</span><button class="hero-badge" data-act="levels">Lvl ${info.level} • ${info.rank} ▸</button></div>
      <div class="hero-amount-display hero-num">${rolling(formatINR(m.gullak))}</div>
      <div class="hero-sub-grid">
        <div class="hero-sub-tile"><div class="hero-sub-icon inc">%</div><div><div class="tile-label">Savings rate</div><div class="tile-value">${m.income > 0 ? `${m.savingsRate}%` : '–'}</div></div></div>
        <div class="hero-sub-tile"><div class="hero-sub-icon inc">🔥</div><div><div class="tile-label">No-spend • ${freeze ? 1 : 0}❄️</div><div class="tile-value">${streak} ${streak === 1 ? 'day' : 'days'}</div></div></div>
      </div>
    </section>

    <div class="section-header"><h2 class="section-title">Daily Micro-Quests</h2>${freeze && html`<button class="link-accent" data-act="freeze">Use ❄️ Freeze</button>`}</div>
    ${questList()}

    <div class="section-header"><h2 class="section-title">🛡️ 24h Impulse Shield</h2><button class="btn btn-primary btn-sm" data-act="add-impulse">+ Hold Item</button></div>
    <div class="stack gap-b">
      ${
        state.impulses.length
          ? state.impulses.map((i) => {
              const hours = hoursLeft(i, Date.now());
              return html`
            <div class="card pad row">
              <div class="grow"><div class="strong truncate">${i.name}</div><div class="muted">${formatINR(i.amount)} • ${hours ? `${hours}h to cool off` : 'Cooled off. Still want it?'}</div></div>
              <button class="btn btn-primary btn-xs" data-act="skip-impulse" data-id="${i.id}">Skipped! 🎉</button>
              <button class="btn btn-ghost btn-xs" data-act="drop-impulse" data-id="${i.id}" aria-label="Remove ${i.name}">✕</button>
            </div>`;
            })
          : html`<div class="empty-state">Late-night shopping? Hold it here and sleep on it for 24 hours.</div>`
      }
    </div>

    ${
      finished.length > 0 &&
      html`
      <section class="card pad gap-b">
        <h2 class="strong gap-b">🏆 Trophy Shelf</h2>
        <div class="wrap">${finished.map((e) => html`<span class="finish-pill">⚔️ ${e.emi.name}</span>`)}</div>
      </section>`
    }

    <div class="section-header"><h2 class="section-title">Goals Vault</h2><button class="btn btn-primary btn-sm" data-act="add-goal">+ Goal</button></div>
    <div class="stack gap-b">
      ${
        state.goals.length
          ? state.goals.map((g) => {
              const done = Math.min(100, Math.round((g.saved / g.target) * 100));
              return html`
            <div class="card pad" data-goal="${g.id}">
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

    ${panel('sip', html`📈 SIP Estimator <span class="muted" id="sip-title">${sipTitle(state.sip)}</span>`, sipPlanner)}
    ${panel(
      'tips',
      html`💡 Desi Nuske <span class="muted">• ${TIPS.length} quick hacks</span>`,
      () =>
        html`<div class="stack">${TIPS.map(([title, text]) => html`<div class="quote"><div class="strong">${title}</div>${text}</div>`)}</div>`,
    )}`;
}
