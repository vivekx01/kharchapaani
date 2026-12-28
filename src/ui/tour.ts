import { app, commit, type Page } from './app';
import { toast } from './effects';
import { html, setHtml } from './html';
import { closeSheet } from './sheet';

const STEPS: { page: Page; target: string; title: string; text: string }[] = [
  {
    page: 'home',
    target: 'vibe',
    title: 'Slang Packs',
    text: 'Tap here to switch between Hinglish, Marathi, Bambaiyya, Full Desi and Clean Pro.',
  },
  {
    page: 'home',
    target: 'settings',
    title: 'Profile, Budget & Theme',
    text: 'Set your name, payday and budget, turn on bank SMS, change the theme, or replay this tour.',
  },
  {
    page: 'home',
    target: 'hero',
    title: 'Your Balance',
    text: 'Everything in your accounts, less what you owe on cards, with this cycle’s income and spending.',
  },
  {
    page: 'home',
    target: 'safe',
    title: 'Safe to Spend',
    text: 'Your balance after unpaid bills, EMIs, udhaar you owe and Gullak savings, with a daily limit.',
  },
  {
    page: 'home',
    target: 'udhaar',
    title: 'Pending Udhaar',
    text: 'When friends owe you money it shows on Home. One tap marks it all settled.',
  },
  {
    page: 'home',
    target: 'add',
    title: 'Quick Add',
    text: 'Tap + anytime to log an expense, income, split, refund or transfer. Sums such as 120+45 work too.',
  },
  {
    page: 'expenses',
    target: 'tabs',
    title: 'Transactions, Bills & Udhaar',
    text: 'Switch between your entries, monthly bills, and who owes whom.',
  },
  {
    page: 'banks',
    target: 'bank-actions',
    title: 'Banks & Cards',
    text: 'Pay card bills without counting the money twice, and move money between accounts.',
  },
  {
    page: 'emis',
    target: 'emis',
    title: 'EMI Meter',
    text: 'See your monthly EMI total and when each one ends, and mark months as paid.',
  },
  {
    page: 'gullak',
    target: 'gullak',
    title: 'Gullak Goals & SIP',
    text: 'Track your savings rate, fill up goals, and estimate a SIP.',
  },
];

let show: (page: Page) => void = () => undefined;
let step = 0;
let timer = 0;

const overlay = () => document.getElementById('tour')!;
export const isTourOpen = () => overlay().classList.contains('open');

/** The page switcher is passed in, so that this file does not depend on actions. */
export function initTour(showPage: typeof show): void {
  show = showPage;
  window.addEventListener('resize', () => isTourOpen() && place());
}

export function startTour(): void {
  closeSheet();
  step = 0;
  overlay().classList.add('open');
  document.getElementById('stage')!.inert = true;
  document.getElementById('nav')!.inert = true;
  go(0);
}

/** Offers the tour once, on the first visit to the home screen. */
export function offerTour(): void {
  const { onboarded, profile } = app.state;
  if (onboarded && !profile.tourSeen && !isTourOpen()) startTour();
}

export function endTour(finished = false): void {
  if (!isTourOpen()) return;
  clearTimeout(timer);
  overlay().classList.remove('open');
  overlay().replaceChildren();
  document.getElementById('stage')!.inert = false;
  document.getElementById('nav')!.inert = false;
  app.state.profile.tourSeen = true;
  show('home');
  void commit(false);
  toast(finished ? 'You’re all set! Enjoy KharchaPaani' : 'Tour skipped. Replay it anytime in Settings');
}

export function go(change: number): void {
  if (step + change >= STEPS.length) return endTour(true);
  step = Math.max(0, step + change);
  const { page, title, text } = STEPS[step]!;
  const moved = app.page !== page || change === 0;
  if (moved) show(page);
  setHtml(
    overlay(),
    html`
    <div class="tour-ring" id="tour-ring"></div>
    <div class="tour-card" id="tour-card" role="dialog" aria-modal="true" aria-label="App tour">
      <div class="row"><span class="tour-step">${step + 1} / ${STEPS.length}</span><button class="tour-skip" data-act="tour-skip">Skip tour</button></div>
      <h2 class="strong gap-t">${title}</h2>
      <p class="muted gap-b">${text}</p>
      <div class="row">
        <button class="btn btn-ghost btn-sm" data-act="tour-back" ${step === 0 && 'disabled'}>← Back</button>
        <button class="btn btn-primary btn-sm" data-act="tour-next">${step === STEPS.length - 1 ? 'Done ✓' : 'Next →'}</button>
      </div>
    </div>`,
  );
  place();
  clearTimeout(timer);
  // Measure again once the page has finished sliding in.
  if (moved) timer = window.setTimeout(place, 300);
  overlay().querySelector<HTMLElement>('[data-act=tour-next]')!.focus({ preventScroll: true });
}

function place(): void {
  const ring = document.getElementById('tour-ring');
  const card = document.getElementById('tour-card');
  if (!ring || !card) return;
  const target = document.querySelector<HTMLElement>(`[data-tour="${STEPS[step]!.target}"]`);
  target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const r = target?.getBoundingClientRect();
  // Some steps have nothing to point at yet, such as udhaar on a new install.
  ring.classList.toggle('no-target', !r);
  if (!r || !target) {
    ring.style.cssText = `top:${innerHeight / 2}px;left:${innerWidth / 2}px;width:0;height:0`;
    card.style.left = `${(innerWidth - width) / 2}px`;
    card.style.top = `${(innerHeight - height) / 2}px`;
    return;
  }
  ring.style.cssText = `top:${r.top}px;left:${r.left}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(target).borderRadius}`;
  const below = innerHeight - r.bottom > height + 40;
  const left = Math.max(12, Math.min(innerWidth - width - 12, r.left + r.width / 2 - width / 2));
  card.style.left = `${left}px`;
  card.style.top = `${below ? r.bottom + 14 : Math.max(12, r.top - height - 14)}px`;
}
