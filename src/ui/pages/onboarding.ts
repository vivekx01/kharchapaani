import { demoState, emptyState } from '../../core/demo';
import { app, replaceState, today } from '../app';
import { toast } from '../effects';
import { html, type Html } from '../html';
import { block, count, field, input, money, numberField } from '../sheet';
import { makeAccount } from '../sheets/account';

export function renderOnboarding(): Html {
  const digits = { inputmode: 'numeric', pattern: '\\d{3,6}', maxlength: 6, placeholder: 'e.g. 4821' };
  return html`
    <div class="onboard">
      <img class="onboard-mark" src="icon.svg" alt="" />
      <h1>Know where your kharcha goes.</h1>
      <p class="muted" style="font-size:14px">Private by design: no account, no ads, and your data never leaves this phone.</p>
      <form data-submit="onboard">
        <h2>About you</h2>
        ${block('Your name', input('name', '', { placeholder: 'What should we call you?', maxlength: 40 }))}
        <div class="grid-2">
          ${block('Payday (1-31)', count('cycle', 1, 1, 31))}
          ${block('Monthly budget (₹)', money('budget', 40000))}
        </div>
        <h2>Main bank account</h2>
        ${block('Bank', input('bank', '', { placeholder: 'e.g. HDFC Bank', maxlength: 40, required: '' }))}
        <div class="grid-2">
          ${block('Balance today (₹)', money('balance', ''))}
          ${block('Last 3-6 digits', input('mask', '', digits))}
        </div>
        <h2>Cash and card</h2>
        ${block('Cash in hand (₹)', money('cash', ''))}
        ${block('Credit card (optional)', input('card', '', { placeholder: 'e.g. SBI Cashback', maxlength: 40 }))}
        <div class="grid-2">
          ${block('Amount due (₹)', money('due', ''))}
          ${block('Card last digits', input('cardMask', '', digits))}
        </div>
        <button class="btn btn-primary btn-lg">Get started</button>
      </form>
      <div class="grid-2 gap-t">
        <button class="btn btn-ghost" data-act="demo">Try sample data</button>
        <button class="btn btn-ghost" data-act="restore">Restore backup</button>
      </div>
    </div>`;
}

export function finishOnboarding(form: HTMLFormElement): void {
  const fresh = emptyState();
  const card = field(form, 'card');
  if (!card && (numberField(form, 'due') || field(form, 'cardMask')))
    return toast('Name your credit card, or clear its fields');
  void replaceState({
    ...fresh,
    onboarded: true,
    game: { ...fresh.game, day: today() },
    profile: {
      ...fresh.profile,
      theme: app.state.profile.theme,
      led: app.state.profile.led,
      vibe: app.state.profile.vibe,
      tourSeen: app.state.profile.tourSeen,
      name: field(form, 'name'),
      salaryCycleDay: Math.min(31, Math.max(1, Math.trunc(numberField(form, 'cycle')) || 1)),
      monthlyBudget: Math.max(0, numberField(form, 'budget')),
    },
    accounts: [
      makeAccount(field(form, 'bank'), 'savings', numberField(form, 'balance'), {
        mask: field(form, 'mask'),
      }),
      makeAccount('Cash Wallet', 'cash', numberField(form, 'cash')),
      ...(card
        ? [makeAccount(card, 'credit', numberField(form, 'due'), { mask: field(form, 'cardMask') })]
        : []),
    ],
  });
}

export const startDemo = () => void replaceState(demoState(today()));
