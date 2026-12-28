import { acceptReview, dismissReview } from '../../core/ingest';
import { formatINR } from '../../core/money';
import { formatShortDate } from '../../core/dates';
import { app, commit, today } from '../app';
import { toast } from '../effects';
import { html } from '../html';
import { closeSheet, openSheet } from '../sheet';
import { sound } from '../sound';
import { openEmiSheet } from './emi';

export function openReview(): void {
  const { state } = app;
  if (!state.review.length) return closeSheet();
  const sheet = openSheet(
    'Review Bank Messages',
    html`
      <p class="muted gap-b">Nothing here affects your balances until you add it.</p>
      ${state.review.map(
        (r) => html`
        <div class="card pad gap-b" data-item="${r.id}">
          <div class="row"><span class="label" style="color:var(--warning)">${r.reason}</span>
            <span class="strong tabular">${formatINR(r.draft?.amount ?? r.emi?.monthlyAmount ?? 0, { paise: true })}</span></div>
          ${r.draft && html`<div class="strong gap-t">${r.draft.title} <span class="muted">• ${r.draft.type} • ${formatShortDate(r.draft.date, today())}</span></div>`}
          <div class="quote gap-t">${r.text}</div>
          ${
            r.draft &&
            html`
            <label class="gap-t" style="display:block"><span class="form-lbl">${r.draft.type === 'transfer' ? 'Paid from' : 'Account'}</span>
              <select class="glass-input">${state.accounts.map((a) => html`<option value="${a.id}"${a.id === r.draft!.accountId && html` selected`}>${a.name}</option>`)}</select></label>
            ${r.unknownMask && html`<p class="muted gap-t">Future messages for ••${r.unknownMask} will use this account.</p>`}`
          }
          <div class="grid-2 gap-t">
            <button class="btn btn-ghost btn-sm" data-do="dismiss">Ignore</button>
            <button class="btn btn-primary btn-sm" data-do="accept">${r.emi ? 'Add EMI' : 'Add'}</button>
          </div>
        </div>`,
      )}`,
  );
  sheet.onclick = async (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-do]');
    const row = button?.closest<HTMLElement>('[data-item]');
    const item = state.review.find((r) => r.id === row?.dataset.item);
    if (!button || !row || !item) return;
    if (button.dataset.do === 'dismiss') dismissReview(state, item.id);
    else if (item.emi) return openEmiSheet(undefined, item.emi, () => dismissReview(state, item.id));
    else if (item.draft) {
      const accountId = row.querySelector('select')!.value;
      if (item.draft.toAccountId === accountId) return toast('Pick two different accounts');
      acceptReview(state, item.id, { ...item.draft, accountId }, accountId);
      sound.thock();
    }
    await commit();
    openReview();
  };
}
