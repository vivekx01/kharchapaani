import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import './ui/styles/themes.css';
import './ui/styles/shell.css';
import './ui/styles/components.css';
import './ui/styles/app.css';

import { App } from '@capacitor/app';
import { nativeBackend } from './store/native-backend';
import { isNative, Native } from './store/native';
import { Store, webBackend } from './store/store';
import { afterRender, bindEvents, showPage } from './ui/actions';
import { app, commit, connect, drainSms, redraw, today, type Page } from './ui/app';
import { closeDay } from './core/game';
import { bindTilt, celebrate } from './ui/effects';
import { html, setHtml, type Html } from './ui/html';
import { icons } from './ui/icons';
import { renderBanks } from './ui/pages/banks';
import { renderEmis } from './ui/pages/emis';
import { renderExpenses } from './ui/pages/expenses';
import { renderGullak } from './ui/pages/gullak';
import { renderHome } from './ui/pages/home';
import { renderOnboarding } from './ui/pages/onboarding';
import { closeSheet, isSheetOpen } from './ui/sheet';
import { clearOldExports } from './ui/share';
import { setSoundLevel } from './ui/sound';
import { endTour, initTour, isTourOpen, offerTour } from './ui/tour';
import { checkDaily } from './ui/updates';

const PAGES: { id: Page; label: string; short: string; icon: Html; view: () => Html }[] = [
  { id: 'home', label: 'Home', short: 'HOME', icon: icons.home, view: renderHome },
  { id: 'expenses', label: 'Expenses', short: 'SPND', icon: icons.rupee, view: renderExpenses },
  { id: 'banks', label: 'Bank accounts', short: 'BANK', icon: icons.card, view: renderBanks },
  { id: 'emis', label: 'EMIs', short: 'EMI', icon: icons.calendar, view: renderEmis },
  { id: 'gullak', label: 'Gullak savings', short: 'SAVE', icon: icons.gullak, view: renderGullak },
];

const root = document.getElementById('app')!;

function drawShell(): void {
  setHtml(
    root,
    html`
    <div class="viewport-wrapper">
      <div class="app-shell" id="shell">
        <div class="toast-container" id="toasts" role="status" aria-live="polite"></div>
        <div class="app-stage" id="stage"><main class="app-content" id="main"></main></div>
        <nav class="bottom-nav-wrap" id="nav" aria-label="Main">
          <div class="nav-dock">
            <div class="nav-bar">
              <div class="nav-slider" id="slider"></div>
              ${PAGES.map((p) => html`<div class="nav-cell"><button class="nav-item" data-act="page" data-page="${p.id}" aria-label="${p.label}">${p.icon}<span class="nav-led"></span></button><span class="nav-micro" aria-hidden="true">${p.short}</span></div>`)}
            </div>
            <span class="nav-divider"></span>
            <button class="fab-add" data-act="add" data-tour="add" aria-label="Add transaction">${icons.plus}</button>
          </div>
        </nav>
        <div class="modal-overlay" id="overlay"></div>
      </div>
      <div class="tour" id="tour"></div>
    </div>`,
  );
}

function draw(roll = false): void {
  const main = document.getElementById('main')!;
  const { state } = app;
  document.documentElement.dataset.theme = state.profile.theme;
  document.documentElement.dataset.led = state.profile.led;
  document.getElementById('shell')!.classList.toggle('no-nav', !state.onboarded);
  if (!state.onboarded) return setHtml(main, renderOnboarding());
  const index = PAGES.findIndex((p) => p.id === app.page);
  document.getElementById('slider')!.style.transform = `translateX(${index * 100}%)`;
  document.querySelectorAll<HTMLElement>('.nav-item').forEach((el) => {
    const active = el.dataset.page === app.page;
    el.parentElement!.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  setHtml(main, PAGES[index]!.view());
  const hero = document.getElementById('hero');
  if (hero) bindTilt(hero);
  afterRender(roll);
  // After this redraw and any toast that follows it.
  if (!state.profile.tourSeen) setTimeout(offerTour, 450);
}

async function start(): Promise<void> {
  const store = new Store(isNative ? nativeBackend : webBackend(localStorage));
  // If this fails nothing is connected, so stored data can never be overwritten.
  app.state = await store.load();
  drawShell();
  connect(store, draw);
  setSoundLevel(() => {
    const { soundEnabled, soundLevel, theme } = app.state.profile;
    return soundEnabled && theme === 'tactile' ? soundLevel : null;
  });
  bindEvents(root);
  initTour(showPage);
  redraw(true);

  /** Settles yesterday's quests. Runs after waiting messages are added, as they can include spending. */
  const settleQuests = () => {
    if (!app.state.onboarded || isSheetOpen() || isTourOpen() || app.state.game.day === today()) return;
    const earned = closeDay(app.state, today());
    void commit(false);
    if (earned) celebrate(`✓ +${earned} XP • Quests done`);
  };

  let drawnOn = today();
  const refreshDay = () => {
    if (drawnOn === today() || isSheetOpen() || isTourOpen()) return;
    drawnOn = today();
    redraw();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    refreshDay();
    if (!isNative) settleQuests();
  });
  if (!isNative) return settleQuests();

  await App.addListener('backButton', () => {
    if (isTourOpen()) endTour();
    else if (isSheetOpen()) closeSheet();
    else if (app.state.onboarded && app.page !== 'home') showPage('home');
    else void App.minimizeApp();
  });
  const sync = async () => {
    app.smsEnabled = (await Native.smsStatus()).enabled;
    await drainSms();
    settleQuests();
  };
  await App.addListener('resume', () => {
    void sync();
    void checkDaily();
  });
  await Native.addListener('smsQueued', () => void drainSms());
  await sync();
  void checkDaily();
  await clearOldExports().catch((e: unknown) => console.error(e));
}

start().catch((e: unknown) => {
  console.error(e);
  setHtml(
    root,
    html`<div class="fatal"><h1>KharchaPaani could not open your data</h1><p>Nothing has been changed or deleted. Close the app fully and open it again.</p></div>`,
  );
});
