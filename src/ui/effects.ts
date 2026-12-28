import { html, setHtml, type Html } from './html';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastTimer = 0;
export function dismissToast(): void {
  clearTimeout(toastTimer);
  document.getElementById('toasts')?.replaceChildren();
}
export const dropUndo = () => document.querySelector('.toast-undo')?.remove();

/** Shows one message at a time, with an Undo button if `undo` is given. */
export function toast(message: string, undo?: () => void): void {
  dismissToast();
  const time = undo ? 6000 : 3200;
  const el = document.createElement('div');
  el.className = 'toast';
  setHtml(
    el,
    html`<span class="grow">${message}</span>
      ${undo && html`<button class="toast-undo">Undo</button>`}
      <button class="toast-close" aria-label="Dismiss">✕</button>
      <span class="toast-bar" style="animation-duration:${time}ms"></span>`,
  );
  el.querySelector<HTMLElement>('.toast-close')!.onclick = dismissToast;
  const button = el.querySelector<HTMLElement>('.toast-undo');
  if (button && undo) button.onclick = undo;
  document.getElementById('toasts')!.append(el);
  toastTimer = window.setTimeout(dismissToast, time);
}

/** A figure whose digits roll into place. Screen readers get the plain text. */
export function rolling(text: string): Html {
  return html`<span class="odo-wrap" role="text" aria-label="${text}">${[...text].map((ch) =>
    /\d/.test(ch)
      ? html`<span class="odo-col" aria-hidden="true"><span class="odo-strip" data-digit="${ch}" style="transform:translateY(-${Number(ch) * 10}%)">${[...'0123456789'].map((n) => html`<span class="odo-digit">${n}</span>`)}</span></span>`
      : html`<span class="odo-static" aria-hidden="true">${ch}</span>`,
  )}</span>`;
}

export function rollDigits(): void {
  if (reducedMotion()) return;
  const strips = [...document.querySelectorAll<HTMLElement>('.odo-strip')];
  for (const s of strips) {
    s.style.transition = 'none';
    s.style.transform = `translateY(-${((Number(s.dataset.digit) + 7) % 10) * 10}%)`;
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const s of strips) {
        s.style.transition = '';
        s.style.transform = `translateY(-${Number(s.dataset.digit) * 10}%)`;
      }
    }),
  );
}

/** A short burst of confetti and a message, just above the tab bar. */
export function celebrate(message: string): void {
  document.querySelector('.celebrate')?.remove();
  const layer = document.createElement('div');
  layer.className = 'celebrate';
  setHtml(layer, html`<span class="aura-pill" role="status">${message}</span>`);
  document.body.append(layer);
  if (!reducedMotion()) {
    const css = getComputedStyle(document.documentElement);
    const colors = ['--accent', '--text-primary', '--text-secondary'].map((v) => css.getPropertyValue(v));
    for (let i = 0; i < 16; i++) {
      const dot = document.createElement('span');
      const angle = ((-155 + (130 / 15) * i + Math.random() * 14 - 7) * Math.PI) / 180;
      const distance = 56 + Math.random() * 72;
      dot.className = 'confetti';
      dot.style.background = colors[i % colors.length]!;
      dot.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
      dot.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
      dot.style.setProperty('--rot', `${Math.round(Math.random() * 360)}deg`);
      layer.append(dot);
    }
  }
  setTimeout(() => layer.remove(), 1900);
}

/** Tilts the balance card under the pointer, in the Tactile theme only. */
export function bindTilt(card: HTMLElement): void {
  const reset = () => {
    card.classList.remove('tilting');
    card.style.transform = '';
  };
  card.onpointermove = (e) => {
    if (document.documentElement.dataset.theme !== 'tactile' || reducedMotion()) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.classList.add('tilting');
    card.style.transform = `rotateX(${((0.5 - y) * 6).toFixed(2)}deg) rotateY(${((x - 0.5) * 6).toFixed(2)}deg)`;
    card.style.setProperty('--gx', `${Math.round(x * 100)}%`);
    card.style.setProperty('--gy', `${Math.round(y * 100)}%`);
  };
  card.onpointerleave = card.onpointerup = card.onpointercancel = reset;
}
