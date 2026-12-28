import { app } from '../app';
import { html, type Html } from '../html';
import { icons } from '../icons';
import { say } from '../vibes';

export function pageHeader(title: string, sub: string): Html {
  const { theme, soundEnabled } = app.state.profile;
  return html`
    <header class="top-header">
      <div class="grow">
        <div class="greeting-sub truncate">${sub}</div>
        <h1 class="brand-title truncate">${title}</h1>
      </div>
      <div class="header-actions">
        ${theme === 'tactile' && html`<button class="mini-pill" data-act="toggle-sound" aria-label="Sound" aria-pressed="${String(soundEnabled)}">${soundEnabled ? '🔊' : '🔇'}</button>`}
        <button class="mini-pill accent" data-act="next-vibe" data-tour="vibe" aria-label="Slang pack: ${say('pill')}. Tap to change">${say('pill')}</button>
        <button class="icon-btn" data-act="settings" data-tour="settings" aria-label="Settings">${icons.settings}</button>
      </div>
    </header>`;
}
