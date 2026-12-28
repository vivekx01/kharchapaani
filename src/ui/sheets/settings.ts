import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { exportBackup, importBackup } from '../../core/backup';
import { emptyState } from '../../core/demo';
import { LEDS, VIBES, type AppState, type Led, type Theme, type Vibe } from '../../core/types';
import { isNative, Native } from '../../store/native';
import { app, commit, drainSms, importInbox, redraw, replaceState, today } from '../app';
import { toast } from '../effects';
import { html } from '../html';
import {
  block,
  closeSheet,
  confirmSheet,
  count,
  field,
  input,
  money,
  numberField,
  openSheet,
} from '../sheet';
import { sound } from '../sound';
import { checkNow } from '../updates';
import { say } from '../vibes';

export const pickFile = (accept: string): Promise<string | null> =>
  new Promise((resolve) => {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = accept;
    el.onchange = () => {
      const file = el.files?.[0];
      if (file) file.text().then(resolve, () => resolve(null));
      else resolve(null);
    };
    el.oncancel = () => resolve(null);
    el.click();
  });

/** Deletes exports from earlier sessions, which the share sheet no longer needs. */
export async function clearOldExports(): Promise<void> {
  const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
  for (const f of files)
    if (/^kharchapaani-.*\.json$/.test(f.name))
      await Filesystem.deleteFile({ path: f.name, directory: Directory.Cache });
}

async function saveBackup(): Promise<void> {
  const name = `kharchapaani-${today()}.json`;
  const data = exportBackup(app.state);
  if (isNative) {
    // Goes through the private cache, which is cleared of exports on the next launch.
    const { uri } = await Filesystem.writeFile({
      path: name,
      data,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ title: 'KharchaPaani backup', files: [uri] });
    } catch {
      // Closing the share sheet is not an error.
    }
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function restoreBackup(): Promise<void> {
  const text = await pickFile('application/json,.json');
  if (text === null) return;
  let next: AppState;
  try {
    next = importBackup(text);
  } catch (e) {
    return toast(e instanceof Error ? e.message : 'Could not read that file');
  }
  if (!next.accounts.length) return toast('That backup has no accounts in it');
  const has = app.state.onboarded && !app.state.demoMode;
  if (
    has &&
    !(await confirmSheet(
      'Replace everything?',
      `The backup has ${next.transactions.length} transactions and ${next.accounts.length} accounts. It will replace all data now in the app.`,
      'Replace',
    ))
  )
    return;
  closeSheet();
  if (await replaceState(next)) toast('Backup restored');
}

export async function eraseAll(): Promise<void> {
  const { demoMode, profile } = app.state;
  if (
    !demoMode &&
    !(await confirmSheet(
      'Erase all data?',
      'Every account, transaction and EMI will be deleted from this phone. Export a backup first if you may want them back.',
      'Erase',
    ))
  )
    return;
  closeSheet();
  const fresh = emptyState();
  await replaceState({
    ...fresh,
    profile: {
      ...fresh.profile,
      theme: profile.theme,
      led: profile.led,
      vibe: profile.vibe,
      tourSeen: profile.tourSeen,
      soundEnabled: profile.soundEnabled,
      checkUpdates: profile.checkUpdates,
    },
  });
}

function explainSms(): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    const sheet = openSheet(
      'Automatic SMS Capture',
      html`
        <div class="muted gap-b" style="font-size:13.5px">
          <p>KharchaPaani can add transactions from your bank's SMS as they arrive, even while it is closed.</p>
          <p class="gap-t"><strong>What it reads:</strong> new messages from bank senders that report a transaction. OTPs and personal messages are discarded straight away.</p>
          <p class="gap-t"><strong>Where it goes:</strong> nowhere. Messages are read and kept on this phone. The app uses the internet only to ask GitHub for its latest version number.</p>
          <p class="gap-t">Android will now ask for SMS access. You can turn this off at any time.</p>
        </div>
        <div class="grid-2"><button class="btn btn-ghost" data-act="close-sheet">Not now</button><button class="btn btn-primary" id="ok">Continue</button></div>`,
      { onClose: () => resolve(ok) },
    );
    sheet.querySelector<HTMLElement>('#ok')!.onclick = () => {
      ok = true;
      closeSheet();
    };
  });
}

async function toggleSms(): Promise<void> {
  if (app.state.demoMode) return toast('Start fresh with your own accounts first');
  const turnOn = !app.smsEnabled;
  if (turnOn && !(await explainSms())) return openSettings();
  const { enabled } = await Native.setSmsEnabled({ enabled: turnOn });
  app.smsEnabled = enabled;
  redraw();
  openSettings();
  if (turnOn && !enabled) toast('Android did not allow SMS access. See the README for "restricted settings"');
  else if (enabled) {
    toast('Capture is on');
    void drainSms();
  }
}

export function openSettings(): void {
  const { profile, demoMode, accounts } = app.state;
  const missing = accounts.filter((a) => (a.type === 'savings' || a.type === 'credit') && !a.mask).length;
  const theme = (id: Theme, name: string, note: string, style: string) => html`
    <button class="skin-card ${profile.theme === id ? 'selected' : ''}" data-theme-id="${id}" aria-pressed="${String(profile.theme === id)}" style="${style}">
      <span class="strong" style="display:block">${name}</span><span style="font-size:11px;opacity:.8">${note}</span>
    </button>`;
  const sheet = openSheet(
    'Settings',
    html`
      <form>
        ${block('Your name', input('name', profile.name, { maxlength: 40 }))}
        <div class="grid-2">
          ${block('Payday (1-31)', count('cycle', profile.salaryCycleDay, 1, 31))}
          ${block('Monthly budget (₹)', money('budget', profile.monthlyBudget))}
        </div>
        <button class="btn btn-primary wide gap-b">Save</button>
      </form>

      <h3 class="label muted gap-b">Theme</h3>
      <div class="skin-grid">
        ${theme('amoled', 'AMOLED Glass', 'Black & emerald', 'background:#0a120d;color:#7ef294')}
        ${theme('tactile', 'Tactile', 'Keys, LEDs & sound', 'background:#1b1b22;color:rgb(var(--led))')}
      </div>
      ${
        profile.theme === 'tactile' &&
        html`
        <div class="led-row gap-b" role="group" aria-label="LED colour">
          ${LEDS.map((l) => html`<button class="led-swatch ${profile.led === l ? 'selected' : ''}" data-led-id="${l}" data-led="${l}" aria-pressed="${String(profile.led === l)}">${l}</button>`)}
        </div>
        <div class="toggle-row"><span id="sound-label">Sound & haptics</span>
          <button class="switch ${profile.soundEnabled ? 'on' : ''}" id="sound" role="switch" aria-checked="${String(profile.soundEnabled)}" aria-labelledby="sound-label"></button></div>`
      }

      <h3 class="label muted gap-b">Slang pack</h3>
      <div class="wrap gap-b">
        ${VIBES.map((v) => html`<button class="cat-pill ${profile.vibe === v ? 'active' : ''}" data-vibe-id="${v}" aria-pressed="${String(profile.vibe === v)}">${say('pill', v)}</button>`)}
      </div>
      <button class="btn btn-ghost wide gap-b" data-act="tour">🎯 Replay the app tour</button>

      ${
        isNative &&
        html`
        <h3 class="label muted gap-b">Bank SMS</h3>
        <div class="toggle-row"><span id="sms-label">Add transactions automatically</span>
          <button class="switch ${app.smsEnabled ? 'on' : ''}" id="sms" role="switch" aria-checked="${String(app.smsEnabled)}" aria-labelledby="sms-label"></button></div>
        ${app.smsEnabled && missing > 0 && html`<p class="quote gap-b">${missing} of your accounts ${missing === 1 ? 'has' : 'have'} no last digits, so messages for ${missing === 1 ? 'it' : 'them'} will need review. Add them in Bank Accounts.</p>`}
        ${!demoMode && html`<button class="btn btn-ghost wide gap-b" id="inbox">Import the last 30 days of SMS</button>`}`
      }

      <h3 class="label muted gap-b">Your data</h3>
      <div class="grid-2 gap-b">
        <button class="btn btn-ghost" id="export">Export backup</button>
        <button class="btn btn-ghost" data-act="restore">Restore backup</button>
      </div>
      <button class="btn btn-danger-soft wide gap-b" data-act="erase">${demoMode ? 'Leave demo and start fresh' : 'Erase all data'}</button>
      ${
        isNative &&
        html`
        <h3 class="label muted gap-b">Updates</h3>
        <div class="toggle-row"><span id="updates-label">Check for updates daily</span>
          <button class="switch ${profile.checkUpdates ? 'on' : ''}" id="updates" role="switch" aria-checked="${String(profile.checkUpdates)}" aria-labelledby="updates-label"></button></div>
        <button class="btn btn-ghost wide gap-b" id="check-updates">Check now</button>
        <p class="muted gap-b">This asks GitHub for the latest version number. It is the only thing the app uses the internet for.</p>`
      }
      <p class="muted" style="text-align:center">KharchaPaani ${__APP_VERSION__} • MIT licensed<br />Your data stays on this phone. Back it up now and then.</p>`,
  );
  const form = sheet.querySelector('form')!;
  form.onsubmit = (e) => {
    e.preventDefault();
    profile.name = field(form, 'name');
    profile.salaryCycleDay = Math.min(31, Math.max(1, Math.trunc(numberField(form, 'cycle')) || 1));
    profile.monthlyBudget = Math.max(0, numberField(form, 'budget'));
    sound.thock();
    closeSheet();
    toast('Saved');
    void commit();
  };
  sheet.querySelectorAll<HTMLElement>('[data-theme-id]').forEach((b) => {
    b.onclick = () => {
      profile.theme = b.dataset.themeId as Theme;
      void commit();
      sound.thock();
      openSettings();
    };
  });
  sheet.querySelectorAll<HTMLElement>('[data-led-id],[data-vibe-id]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.ledId) profile.led = b.dataset.ledId as Led;
      else profile.vibe = b.dataset.vibeId as Vibe;
      void commit(false);
      sound.thock();
      openSettings();
    };
  });
  const on = (id: string, fn: () => void | Promise<void>) => {
    const el = sheet.querySelector<HTMLElement>(id);
    if (el)
      el.onclick = () =>
        void Promise.resolve(fn()).catch((e: unknown) => {
          console.error(e);
          toast('Something went wrong. Please try again');
        });
  };
  on('#sound', () => {
    profile.soundEnabled = !profile.soundEnabled;
    void commit(false);
    sound.thock();
    openSettings();
  });
  on('#updates', () => {
    profile.checkUpdates = !profile.checkUpdates;
    void commit(false);
    openSettings();
  });
  on('#check-updates', checkNow);
  on('#sms', toggleSms);
  on('#inbox', async () => {
    closeSheet();
    await importInbox(30);
  });
  on('#export', saveBackup);
}
