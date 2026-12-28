/**
 * Drives the installed debug app on an emulator through Chrome DevTools, and
 * sends it real SMS broadcasts. Usage: node scripts/e2e-android.mjs <apk>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const APP = 'io.github.vivekx01.kharchapaani.debug';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(label, check, seconds = 40) {
  let last;
  for (let i = 0; i < seconds * 2; i++) {
    try {
      last = await check();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(500);
  }
  throw new Error(`Timed out: ${label} (last: ${last})`);
}

const launch = () =>
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/io.github.vivekx01.kharchapaani.MainActivity`);

/** Connects to the app's WebView and returns a function that runs code in it. */
async function connect() {
  const pid = await until('app process', () => adb('shell', 'pidof', APP));
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const page = await until('web view', async () => {
    const list = await (await fetch('http://127.0.0.1:9222/json')).json();
    return list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));
  let id = 0;
  const run = (expression) =>
    new Promise((resolve, reject) => {
      const own = ++id;
      const onMessage = ({ data }) => {
        const m = JSON.parse(data);
        if (m.id !== own) return;
        socket.removeEventListener('message', onMessage);
        const { result, exceptionDetails } = m.result;
        if (exceptionDetails)
          reject(new Error(exceptionDetails.exception?.description ?? exceptionDetails.text));
        else resolve(result.value);
      };
      socket.addEventListener('message', onMessage);
      socket.send(
        JSON.stringify({
          id: own,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    });
  await until('first render', () => run(`!!document.querySelector('#main > *')`));
  return { run, close: () => socket.close() };
}

mkdirSync('e2e-output', { recursive: true });
const capture = () => execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 });

/** Saves the screen once it stops changing. Emulators without a GPU draw slowly. */
async function shot(name) {
  await sleep(2500);
  let last = capture();
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const next = capture();
    const steady = next.equals(last);
    last = next;
    if (steady) break;
    if (i === 19) console.warn(`${name}: still changing when captured`);
  }
  writeFileSync(`e2e-output/${name}.png`, last);
}
const balance = `document.querySelector('.hero-amount-display .odo-wrap')?.getAttribute('aria-label')`;
const expectBalance = (web, value) =>
  until(`balance ${value}`, async () => (await web.run(balance)) === value);
const skipTour = async (web) => {
  await until('tour', () => web.run(`!!document.querySelector('[data-act=tour-skip]')`));
  await web.run(`document.querySelector('[data-act=tour-skip]').click()`);
  await until('tour to close', () => web.run(`!document.querySelector('.tour.open')`));
};
const sms = (text) => adb('emu', 'sms', 'send', '5550100', text);
const step = (name) => console.log(`✓ ${name}`);

adb('install', '-r', process.argv[2]);
launch();
let web = await connect();
await sleep(1500);
await shot('1-onboarding');

await web.run(`(() => {
  const f = document.querySelector('[data-submit=onboard]');
  const set = (n, v) => (f.elements.namedItem(n).value = v);
  set('name', 'Asha'); set('bank', 'HDFC Bank'); set('balance', '10000'); set('mask', '4821'); set('cash', '500');
  f.requestSubmit();
})()`);
await expectBalance(web, '₹10,500');
await skipTour(web);
step('onboarding saves accounts');

adb('shell', 'pm', 'grant', APP, 'android.permission.RECEIVE_SMS');
const status = await web.run(
  `Capacitor.Plugins.KharchaNative.setSmsEnabled({ enabled: true }).then((r) => r.enabled)`,
);
if (!status) throw new Error('SMS capture did not turn on');
adb('shell', 'input', 'keyevent', 'HOME');
await sleep(1000);
launch();
await sleep(1500);

sms('Rs 250.00 debited from A/c XX4821 to RAVI STORES. Ref 100000000001.');
await expectBalance(web, '₹10,250');
step('SMS is captured while open');
sms('123456 is your OTP for Rs 999.00 debited from A/c XX4821.');
sms('Rs 250.00 debited from A/c XX4821 to RAVI STORES. Ref 100000000001.');
await sleep(4000);
await expectBalance(web, '₹10,250');
step('OTPs and repeats are ignored');
await shot('2-home');

web.close();
adb('shell', 'input', 'keyevent', 'HOME');
await sleep(2000);
await until('app to stop', () => {
  // Android ignores this until the app has fully moved to the background.
  adb('shell', 'am', 'kill', APP);
  try {
    return adb('shell', 'pidof', APP) === '';
  } catch {
    return true;
  }
});
sms('Rs 100.00 debited from A/c XX4821 to CHAI POINT. Ref 100000000002.');
await sleep(5000);
launch();
web = await connect();
await expectBalance(web, '₹10,150');
step('SMS is captured while closed, and data survives a restart');

adb('shell', 'am', 'force-stop', APP);
launch();
web = await connect();
await expectBalance(web, '₹10,150');
await web.run(`document.querySelector('[data-act=add]').click()`);
await sleep(2500);
await shot('3-add-with-keyboard');
adb('shell', 'input', 'keyevent', 'BACK');
await sleep(800);
adb('shell', 'input', 'keyevent', 'BACK');
await until('sheet to close', () => web.run(`!document.querySelector('#overlay.open')`));
step('the back button closes a sheet');
web.close();

// Fresh install with sample data, for the README screenshots.
adb('shell', 'pm', 'clear', APP);
launch();
web = await connect();
await web.run(`document.querySelector('[data-act=demo]').click()`);
await expectBalance(web, '₹2,01,270');
await skipTour(web);
step('sample data loads');
await sleep(1500);
await shot('home');
for (const page of ['expenses', 'banks', 'emis', 'gullak']) {
  await web.run(`document.querySelector('[data-page=${page}]').click()`);
  await sleep(1200);
  await shot(page);
}
await web.run(`document.querySelector('[data-page=home]').click()`);
await web.run(`document.querySelector('[data-act=wrapped]').click()`);
await sleep(1000);
await shot('wrapped');
await web.run(`document.querySelector('#save').click()`);
await until('picture to save', () =>
  web.run(`document.querySelector('#toasts')?.textContent.includes('Saved to Pictures')`),
);
if (!adb('shell', 'ls', '/sdcard/Pictures/KharchaPaani').includes('kharchapaani-wrapped-'))
  throw new Error('The Wrapped picture is not in the gallery folder');
step('the Wrapped picture saves to the gallery');
await web.run(`document.querySelector('[data-act=close-sheet]').click()`);
await web.run(`document.querySelector('[data-act=settings]').click()`);
await web.run(`document.querySelector('[data-theme-id=tactile]').click()`);
await sleep(1000);
await shot('settings');
await web.run(`document.querySelector('[data-act=close-sheet]').click()`);
await sleep(1000);
await shot('tactile');

await web.run(`document.querySelector('[data-act=settings]').click()`);
await web.run(`document.querySelector('#check-updates').click()`);
const answer = await until('update check', () =>
  web.run(
    `document.querySelector('#toasts')?.textContent.match(/latest version|is available|Could not check/)?.[0]`,
  ),
);
// GitHub limits anonymous requests, and CI machines share addresses.
if (answer === 'Could not check') console.warn('::warning::GitHub did not answer the update check');
else step(`the update check reaches GitHub (${answer})`);
const leaked = await web.run(
  `fetch('https://api.github.com/zen', { mode: 'no-cors' }).then(() => true, () => false)`,
);
if (leaked) throw new Error('The web view reached the internet');
step('the web view itself has no internet access');
// The same kind of link as the Download button, which only shows when there is an update.
await web.run(`(() => {
  const a = Object.assign(document.createElement('a'), {
    href: 'https://github.com/vivekx01/kharchapaani/releases/latest', target: '_blank', rel: 'noopener',
  });
  document.body.append(a);
  a.click();
})()`);
await until(
  'browser to open',
  () => !/ResumedActivity:.*kharchapaani/.test(adb('shell', 'dumpsys', 'activity', 'activities')),
);
step('download links open outside the app');
web.close();

// Not a failure, because emulators without a GPU can be this slow by themselves.
const freezes = adb('logcat', '-d')
  .split('\n')
  .filter((l) => /ANR in|Reason: Input dispatching/.test(l));
if (freezes.length) console.warn(`::warning::Android reported a freeze: ${freezes.join(' | ')}`);
console.log('All emulator checks passed');
