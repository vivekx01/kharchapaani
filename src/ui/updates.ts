import { isNewer } from '../core/version';
import { isNative, Native } from '../store/native';
import { app, redraw } from './app';
import { toast } from './effects';
import { html } from './html';
import { openSheet, isSheetOpen } from './sheet';
import { isTourOpen } from './tour';

const RELEASES = 'https://github.com/vivekx01/kharchapaani/releases/latest';
const DOWNLOAD = `${RELEASES}/download/KharchaPaani.apk`;
const DAY = 86_400_000;

// About this phone rather than the user's money, so kept out of the state and backups.
const CHECKED = 'update-checked';
const SKIPPED = 'update-skipped';

/** Opens the APK in the browser. Android then asks before installing it. */
export const downloadLink = () =>
  html`<a class="btn btn-primary btn-sm" href="${DOWNLOAD}" target="_blank" rel="noopener">Download</a>`;

function showUpdate(version: string): void {
  openSheet(
    `Version ${version} is available`,
    html`
      <p class="muted gap-b">You have ${__APP_VERSION__}. Your browser will download the new version. Open the file and install it over this one, and your data stays.</p>
      <p class="muted gap-b">Do not uninstall KharchaPaani first, because that deletes your data.</p>
      <div class="grid-2">
        <a class="btn btn-ghost" href="${RELEASES}" target="_blank" rel="noopener">What's new</a>
        ${downloadLink()}
      </div>`,
  );
}

/** Looks for a newer version because the user asked. */
export async function checkNow(): Promise<void> {
  toast('Checking for updates…');
  let version: string;
  try {
    ({ version } = await Native.latestVersion());
  } catch (e) {
    console.error(e);
    return toast('Could not check. Are you online?');
  }
  localStorage.setItem(CHECKED, String(Date.now()));
  if (!isNewer(version, __APP_VERSION__)) return toast('You have the latest version');
  app.update = version;
  redraw();
  toast(`Version ${version} is available`);
  showUpdate(version);
}

/** Looks once a day, unless turned off. Says nothing if it fails or finds nothing. */
export async function checkDaily(native = isNative): Promise<void> {
  const { onboarded, profile } = app.state;
  if (!native || !onboarded || !profile.checkUpdates) return;
  const since = Date.now() - Number(localStorage.getItem(CHECKED));
  if (since >= 0 && since < DAY) return;
  try {
    const { version } = await Native.latestVersion();
    localStorage.setItem(CHECKED, String(Date.now()));
    if (!isNewer(version, __APP_VERSION__) || localStorage.getItem(SKIPPED) === version) return;
    app.update = version;
    if (!isSheetOpen() && !isTourOpen()) redraw();
  } catch (e) {
    console.warn('Update check failed', e);
  }
}

export function skipUpdate(): void {
  if (app.update) localStorage.setItem(SKIPPED, app.update);
  app.update = null;
  redraw();
}
