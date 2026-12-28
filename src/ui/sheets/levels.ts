import { levelInfo, MAX_LEVEL, rankOf, weekWrapped, xpForLevel, freezeReady } from '../../core/game';
import { formatShortDate } from '../../core/dates';
import { computeMetrics, noSpendStreak } from '../../core/metrics';
import { formatINR } from '../../core/money';
import { isNative, Native } from '../../store/native';
import { app, today } from '../app';
import { toast } from '../effects';
import { html } from '../html';
import { download, shareFile } from '../share';
import { openSheet } from '../sheet';

const QUOTES = [
  'Small disciplined moves today build the freedom you’ll flex tomorrow.',
  'Every rupee you save is a quiet vote for your future self.',
  'Consistency beats intensity. Keep showing up for your money.',
  'Wealth isn’t about earning more overnight; it’s about keeping more every week.',
];

const stat = (label: string, value: string) =>
  html`<div><div class="muted">${label}</div><div class="strong">${value}</div></div>`;

export function openLevels(): void {
  const { state } = app;
  const now = today();
  const m = computeMetrics(state, now);
  const info = levelInfo(state.game.xp);
  let total = 0;
  const rows = Array.from({ length: MAX_LEVEL }, (_, i) => {
    const level = i + 1;
    const from = total;
    total += xpForLevel(level);
    const now = level === info.level;
    return html`<li class="lvl-row ${now ? 'current' : level < info.level ? '' : 'locked'}">
      <span><strong>Lvl ${level}</strong> <span class="muted">• ${rankOf(level)}</span></span>
      <span class="muted">${now ? 'Current' : level < info.level ? 'Unlocked ✓' : `${from.toLocaleString('en-IN')} XP`}</span>
    </li>`;
  });
  const sheet = openSheet(
    `⚡ Level ${info.level} • ${info.rank}`,
    html`
      <div class="card pad gap-b">
        <div class="row label"><span>${info.level === MAX_LEVEL ? 'Highest level' : `Progress to Lvl ${info.level + 1}`}</span><span class="acc">${info.into} / ${info.needed} XP</span></div>
        <div class="progress-track gap-t"><div class="progress-fill" style="width:${info.percent}%"></div></div>
        <div class="grid-3 stats">
          ${stat('Total XP', state.game.xp.toLocaleString('en-IN'))}
          ${stat('Streak', `${noSpendStreak(state, now)}d 🔥`)}
          ${stat('Freezes', `${freezeReady(state, now) ? 1 : 0} ❄️`)}
          ${stat('Savings rate', m.income > 0 ? `${m.savingsRate}%` : '–')}
          ${stat('Gullak', formatINR(m.gullak))}
          ${stat('EMIs finished', `${m.emis.length - m.activeEmis.length} 🏆`)}
        </div>
      </div>
      <p class="muted gap-b">You earn XP by logging entries, paying bills and EMIs, settling udhaar, saving and finishing quests.</p>
      <ul class="lvl-list" tabindex="0" aria-label="All ${MAX_LEVEL} levels">${rows}</ul>`,
  );
  const list = sheet.querySelector<HTMLElement>('.lvl-list')!;
  const current = sheet.querySelector<HTMLElement>('.lvl-row.current')!;
  list.scrollTop = current.offsetTop - list.offsetTop - list.clientHeight / 2 + current.offsetHeight / 2;
}

function wrapped() {
  const { state } = app;
  const info = levelInfo(state.game.xp);
  const week = weekWrapped(state, today());
  return {
    ...info,
    line: `Level ${info.level}  •  ${state.game.xp.toLocaleString('en-IN')} XP  •  ${noSpendStreak(state, today())}d streak`,
    dates: `${formatShortDate(week.from, today())} – Today`,
    top: week.top ? `${week.top.category} (${week.top.percent}%)` : 'None',
    spent: formatINR(week.total),
    quote: QUOTES[info.level % QUOTES.length]!,
  };
}

/** Draws the card as a 1080 × 1350 picture. Returns base64 PNG data. */
function picture(w: ReturnType<typeof wrapped>): string {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 });
  const ctx = canvas.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--accent').trim();
  const middle = canvas.width / 2;
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 800,
    max = 860,
  ) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px 'Plus Jakarta Sans Variable', sans-serif`;
    ctx.fillText(value, x, y, max);
  };
  const background = ctx.createLinearGradient(0, 0, 0, canvas.height);
  background.addColorStop(0, app.state.profile.theme === 'tactile' ? '#1c1c24' : '#0d1e14');
  background.addColorStop(1, '#070a08');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);
  ctx.textAlign = 'center';
  text('MY WEEK ON KHARCHAPAANI', middle, 160, 32, accent, 700);
  text('🏆', middle, 300, 84, '#ffffff');
  text(w.rank, middle, 410, 66, '#ffffff');
  text(w.line, middle, 476, 34, '#b4c4ba', 600);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(110, 580, 400, 220);
  ctx.fillRect(570, 580, 400, 220);
  text('TOP CATEGORY', 310, 650, 28, '#9aa8a0', 700);
  text('TOTAL SPENT', 770, 650, 28, '#9aa8a0', 700);
  text(w.top, 310, 730, 46, '#ffffff', 800, 360);
  text(w.spent, 770, 730, 46, '#ff8e8e', 800, 360);
  let line = '';
  let y = 940;
  for (const word of `“${w.quote}”`.split(' ')) {
    ctx.font = "500 34px 'Plus Jakarta Sans Variable', sans-serif";
    if (line && ctx.measureText(`${line} ${word}`).width > 820) {
      text(line, middle, y, 34, '#d7e7dc', 500);
      line = word;
      y += 50;
    } else line = line ? `${line} ${word}` : word;
  }
  text(line, middle, y, 34, '#d7e7dc', 500);
  text(
    ['Tracked with KharchaPaani', app.state.profile.name].filter(Boolean).join(' • '),
    middle,
    1210,
    26,
    accent,
    700,
  );
  return canvas.toDataURL('image/png').split(',')[1]!;
}

export function openWrapped(): void {
  const w = wrapped();
  const sheet = openSheet(
    '🎁 This Week’s Money Wrapped',
    html`
      <div class="wrapped-card">
        <div class="wrapped-trophy" aria-hidden="true">🏆</div>
        <div class="label acc">${w.dates}</div>
        <div class="hero-num fig-lg">${w.rank}</div>
        <div class="muted">${w.line}</div>
        <div class="grid-2 gap-t">
          <div class="card pad"><div class="muted">Top category</div><div class="strong">${w.top}</div></div>
          <div class="card pad"><div class="muted">Total spent</div><div class="strong neg">${w.spent}</div></div>
        </div>
        <p class="wrapped-quote">“${w.quote}”</p>
      </div>
      <p class="muted gap-b" style="text-align:center">The picture shows your name, spending and top category to anyone you send it to.</p>
      <div class="grid-2">
        <button class="btn btn-ghost" id="save">⬇ Save image</button>
        <button class="btn btn-primary" id="share">📤 Share</button>
      </div>`,
  );
  const name = `kharchapaani-wrapped-${today()}.png`;
  const share = (data: string) => shareFile('My week on KharchaPaani', name, data, false);
  const on = (id: string, run: (data: string) => Promise<void>) =>
    (sheet.querySelector<HTMLElement>(id)!.onclick = () =>
      void run(picture(w)).catch((e: unknown) => {
        console.error(e);
        toast('Could not make the picture. Please try again');
      }));
  const saveInBrowser = (data: string) => {
    download(name, new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    toast('Picture saved');
  };
  on('#save', async (data) => {
    if (!isNative) return saveInBrowser(data);
    // Android 9 and older would need a storage permission, so they get the share sheet.
    if ((await Native.savePicture({ name, data })).saved) toast('Saved to Pictures/KharchaPaani');
    else await share(data);
  });
  on('#share', async (data) => (isNative ? share(data) : saveInBrowser(data)));
}
