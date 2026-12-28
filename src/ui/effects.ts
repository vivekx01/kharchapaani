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

export function sparks(origin: Element): void {
  if (reducedMotion()) return;
  const r = origin.getBoundingClientRect();
  const css = getComputedStyle(document.documentElement);
  const colors = ['--accent', '--positive', '--text-primary', '--info'].map((v) => css.getPropertyValue(v));
  for (let i = 0; i < 18; i++) {
    const el = document.createElement('div');
    const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.4;
    const distance = 42 + Math.random() * 68;
    el.className = 'spark';
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.top + r.height / 2}px`;
    el.style.background = colors[i % colors.length]!;
    el.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * distance - 18}px`);
    el.style.setProperty('--rot', `${Math.round(Math.random() * 360)}deg`);
    document.body.append(el);
    setTimeout(() => el.remove(), 750);
  }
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
