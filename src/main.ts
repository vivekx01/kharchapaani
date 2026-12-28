import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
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
import { app, connect, drainSms, redraw, today, type Page } from './ui/app';
import { bindTilt } from './ui/effects';
import { html, setHtml, type Html } from './ui/html';
import { icons } from './ui/icons';
import { renderBanks } from './ui/pages/banks';
import { renderEmis } from './ui/pages/emis';
import { renderExpenses } from './ui/pages/expenses';
import { renderHome } from './ui/pages/home';
import { renderOnboarding } from './ui/pages/onboarding';
import { closeSheet, isSheetOpen } from './ui/sheet';
import { clearOldExports } from './ui/sheets/settings';
import { setSoundCheck } from './ui/sound';

const PAGES: { id: Page; label: string; icon: Html; view: () => Html }[] = [
  { id: 'home', label: 'Home', icon: icons.home, view: renderHome },
  { id: 'expenses', label: 'Expenses', icon: icons.rupee, view: renderExpenses },
  { id: 'banks', label: 'Bank accounts', icon: icons.card, view: renderBanks },
  { id: 'emis', label: 'EMIs', icon: icons.calendar, view: renderEmis },
];

const root = document.getElementById('app')!;

function drawShell(): void {
  setHtml(
    root,
    html`
    <div class="viewport-wrapper">
      <div class="app-shell" id="shell">
        <div class="grain-overlay"></div>
        <div class="toast-container" id="toasts" role="status" aria-live="polite"></div>
        <div class="app-stage" id="stage"><main class="app-content" id="main"></main></div>
        <nav class="bottom-nav-wrap" id="nav" aria-label="Main">
          <div class="bottom-nav-pill">
            <div class="nav-slider" id="slider"></div>
            ${PAGES.map((p) => html`<button class="nav-item" data-act="page" data-page="${p.id}" aria-label="${p.label}">${p.icon}</button>`)}
          </div>
          <button class="fab-add" data-act="add" aria-label="Add transaction">${icons.plus}</button>
        </nav>
        <div class="modal-overlay" id="overlay"></div>
      </div>
    </div>`,
  );
}

function draw(roll = false): void {
  const main = document.getElementById('main')!;
  const { state } = app;
  document.documentElement.dataset.theme = state.profile.theme;
  document.getElementById('shell')!.classList.toggle('no-nav', !state.onboarded);
  if (!state.onboarded) return setHtml(main, renderOnboarding());
  const index = PAGES.findIndex((p) => p.id === app.page);
  document.getElementById('slider')!.style.transform = `translateX(${index * 100}%)`;
  document.querySelectorAll<HTMLElement>('.nav-item').forEach((el) => {
    const active = el.dataset.page === app.page;
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  setHtml(main, PAGES[index]!.view());
  const hero = document.getElementById('hero');
  if (hero) bindTilt(hero);
  afterRender(roll);
}

async function start(): Promise<void> {
  const store = new Store(isNative ? nativeBackend : webBackend(localStorage));
  // If this fails nothing is connected, so stored data can never be overwritten.
  app.state = await store.load();
  drawShell();
  connect(store, draw);
  setSoundCheck(() => app.state.profile.soundEnabled && app.state.profile.theme === 'tactile');
  bindEvents(root);
  redraw(true);

  let drawnOn = today();
  const refreshDay = () => {
    if (drawnOn === today() || isSheetOpen()) return;
    drawnOn = today();
    redraw();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshDay();
  });
  if (!isNative) return;

  await App.addListener('backButton', () => {
    if (isSheetOpen()) closeSheet();
    else if (app.state.onboarded && app.page !== 'home') showPage('home');
    else void App.minimizeApp();
  });
  const sync = async () => {
    app.smsEnabled = (await Native.smsStatus()).enabled;
    await drainSms();
  };
  await App.addListener('resume', () => void sync());
  await Native.addListener('smsQueued', () => void drainSms());
  await sync();
  await clearOldExports().catch((e: unknown) => console.error(e));
}

start().catch((e: unknown) => {
  console.error(e);
  setHtml(
    root,
    html`<div class="fatal"><h1>KharchaPaani could not open your data</h1><p>Nothing has been changed or deleted. Close the app fully and open it again.</p></div>`,
  );
});
