// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { demoState } from '../src/core/demo';
import { isNewer } from '../src/core/version';
import { Store } from '../src/store/store';
import { app, connect, today } from '../src/ui/app';
import { renderHome } from '../src/ui/pages/home';
import { checkDaily, checkNow, skipUpdate } from '../src/ui/updates';

const latest = vi.fn<() => Promise<{ version: string }>>();
vi.mock('../src/store/native', () => ({ isNative: true, Native: { latestVersion: () => latest() } }));

beforeEach(() => {
  document.body.innerHTML =
    '<div id="shell"><div id="toasts"></div><div id="stage"></div><nav id="nav"></nav><div id="overlay"></div></div>';
  localStorage.clear();
  latest.mockReset().mockResolvedValue({ version: '99.0.0' });
  app.state = demoState(today());
  app.update = null;
  connect(new Store({ load: async () => [], apply: async () => undefined }), () => undefined);
});

it('compares versions by number', () => {
  expect(isNewer('0.10.0', '0.9.9')).toBe(true);
  expect(isNewer('1.0.0', '0.9.9')).toBe(true);
  for (const v of ['0.2.0', '0.1.9', '0.3.0-beta', 'latest', '']) expect(isNewer(v, '0.2.0')).toBe(false);
});

it('checks once a day, and shows a banner until the version is skipped', async () => {
  await checkDaily();
  await checkDaily();
  expect(latest).toHaveBeenCalledTimes(1);
  expect(renderHome().value).toContain('Version 99.0.0');
  skipUpdate();
  localStorage.removeItem('update-checked');
  await checkDaily();
  expect(renderHome().value).not.toContain('Version 99.0.0');
});

it('never goes online when turned off, before setup, or in a browser', async () => {
  app.state.profile.checkUpdates = false;
  await checkDaily();
  app.state.profile.checkUpdates = true;
  await checkDaily(false);
  app.state.onboarded = false;
  await checkDaily();
  expect(latest).not.toHaveBeenCalled();
});

it('tries again after a failure, and only complains if asked to check', async () => {
  latest.mockRejectedValue(new Error('offline'));
  await checkDaily();
  await checkDaily();
  expect(latest).toHaveBeenCalledTimes(2);
  expect(document.getElementById('toasts')!.textContent).toBe('');
  await checkNow();
  expect(document.getElementById('toasts')!.textContent).toContain('Could not check');
});

it('offers the download when asked to check', async () => {
  await checkNow();
  const link = document.querySelector<HTMLAnchorElement>('#overlay a.btn-primary')!;
  expect(link.href).toBe(
    'https://github.com/vivekx01/kharchapaani/releases/latest/download/KharchaPaani.apk',
  );
  latest.mockResolvedValue({ version: '0.0.1' });
  await checkNow();
  expect(document.getElementById('toasts')!.textContent).toContain('You have the latest version');
});
