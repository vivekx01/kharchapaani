import { html, type Html } from './html';

const svg = (paths: Html, size = 21) =>
  html`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const icons = {
  home: svg(
    html`<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5"/><path d="M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6"/>`,
  ),
  rupee: svg(html`<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3c6.667 0 6.667-10 0-10"/>`),
  card: svg(html`<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>`),
  calendar: svg(
    html`<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>`,
  ),
  gullak: svg(
    html`<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><circle cx="16" cy="11" r=".8" fill="currentColor"/>`,
  ),
  plus: svg(html`<path d="M12 5v14M5 12h14"/>`, 26),
  settings: svg(
    html`<path d="M4 6h9M19 6h1M4 12h1M11 12h9M4 18h9M19 18h1"/><circle cx="16" cy="6" r="2.6"/><circle cx="8" cy="12" r="2.6"/><circle cx="16" cy="18" r="2.6"/>`,
    18,
  ),
  in: svg(html`<path d="M17 7 7 17M17 17H7V7"/>`, 15),
  out: svg(html`<path d="M7 17 17 7M7 7h10v10"/>`, 15),
};
