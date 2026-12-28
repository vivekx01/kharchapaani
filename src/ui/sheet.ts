import { html, setHtml, type Html } from './html';
import { sound } from './sound';

let onClose: (() => void) | null = null;
let returnFocus: Element | null = null;

const overlay = () => document.getElementById('overlay')!;
const shell = () => document.getElementById('shell')!;

export const isSheetOpen = () => overlay().classList.contains('open');

export function openSheet(
  title: string,
  body: Html,
  opts: { full?: boolean; onClose?: () => void } = {},
): HTMLElement {
  if (isSheetOpen()) finish();
  else returnFocus = document.activeElement;
  sound.whoosh();
  const el = overlay();
  setHtml(
    el,
    html`
    <div class="${opts.full ? 'sheet-full' : 'sheet-bottom'}" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
      <div class="sheet-head"><h2 class="sheet-title">${title}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">✕</button></div>
      ${body}
    </div>`,
  );
  el.classList.add('open');
  shell().classList.add('modal-open');
  document.getElementById('stage')!.inert = true;
  document.getElementById('nav')!.inert = true;
  onClose = opts.onClose ?? null;
  const sheet = el.firstElementChild as HTMLElement;
  sheet.focus();
  return sheet;
}

function finish(): void {
  const callback = onClose;
  onClose = null;
  callback?.();
}

export function closeSheet(): void {
  if (!isSheetOpen()) return;
  overlay().classList.remove('open');
  overlay().replaceChildren();
  shell().classList.remove('modal-open');
  document.getElementById('stage')!.inert = false;
  document.getElementById('nav')!.inert = false;
  if (returnFocus instanceof HTMLElement && returnFocus.isConnected)
    returnFocus.focus({ preventScroll: true });
  finish();
}

/** Asks before something that cannot be undone. */
export function confirmSheet(title: string, message: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const sheet = openSheet(
      title,
      html`<p class="muted gap-b" style="font-size:14px">${message}</p>
        <div class="grid-2">
          <button class="btn btn-ghost" data-act="close-sheet">Cancel</button>
          <button class="btn btn-danger-soft" id="confirm">${action}</button>
        </div>`,
      { onClose: () => resolve(answer) },
    );
    sheet.querySelector<HTMLElement>('#confirm')!.onclick = () => {
      answer = true;
      closeSheet();
    };
  });
}

/** Text of a form field, trimmed. */
export const field = (form: HTMLFormElement, name: string): string => {
  const v = new FormData(form).get(name);
  return typeof v === 'string' ? v.trim() : '';
};
export const numberField = (form: HTMLFormElement, name: string): number => Number(field(form, name)) || 0;

export const block = (label: string, control: Html): Html =>
  html`<label class="form-block" style="display:block"><span class="form-lbl">${label}</span>${control}</label>`;

export const input = (
  name: string,
  value: string | number,
  attrs: Record<string, string | number> = {},
): Html => {
  const extra = Object.entries(attrs).map(([k, v]) => html` ${k}="${v}"`);
  return html`<input class="form-bare" name="${name}" value="${value}" autocomplete="off"${extra} />`;
};
export const money = (name: string, value: number | '', attrs: Record<string, string | number> = {}): Html =>
  input(name, value, { type: 'number', inputmode: 'decimal', step: '0.01', placeholder: '0', ...attrs });
export const count = (name: string, value: number | '', min: number, max: number): Html =>
  input(name, value, { type: 'number', inputmode: 'numeric', step: 1, min, max });
export const select = (name: string, options: [string, string][], chosen?: string): Html =>
  html`<select class="form-bare" name="${name}">${options.map(([v, l]) => html`<option value="${v}"${v === chosen && html` selected`}>${l}</option>`)}</select>`;
