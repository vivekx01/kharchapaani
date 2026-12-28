import { addDays, daysBetween, fromISO, getCycle } from './dates';
import { openLoans, pendingSplits } from './ledger';
import { computeMetrics, lastChosenSpend, personalShare } from './metrics';
import { round2 } from './money';
import type { AppState, Goal, Impulse, ISODate } from './types';

export const MAX_LEVEL = 100;
export const XP = {
  entry: 10,
  bill: 25,
  settle: 30,
  goal: 40,
  emi: 50,
  salary: 50,
  noFood: 50,
  skip: 60,
  noUdhaar: 80,
} as const;
export const COOL_OFF_HOURS = 24;
export const SALARY_SAVE = 2000;

const RANKS = [
  'Starter',
  'Tracker',
  'Consistent',
  'Budget Planner',
  'Smart Saver',
  'Pro Saver',
  'Debt Slayer',
  'Compounder',
  'Wealth Strategist',
  'Wealth Master',
];

/** XP needed to go from `level` to the next one. */
export const xpForLevel = (level: number): number => 200 + (level - 1) * 50;
export const rankOf = (level: number): string => RANKS[Math.min(RANKS.length, Math.ceil(level / 10)) - 1]!;

export function levelInfo(xp: number) {
  let level = 1;
  let into = Math.max(0, xp);
  while (level < MAX_LEVEL && into >= xpForLevel(level)) into -= xpForLevel(level++);
  const needed = xpForLevel(level);
  const top = level === MAX_LEVEL;
  return {
    level,
    rank: rankOf(level),
    into: top ? needed : into,
    needed,
    percent: top ? 100 : Math.floor((into / needed) * 100),
  };
}

/** Adds XP. Returns the new level if this reached one. */
export function addXp(state: AppState, points: number): number | null {
  const before = levelInfo(state.game.xp).level;
  state.game.xp = Math.max(0, state.game.xp + points);
  const { level } = levelInfo(state.game.xp);
  return level > before ? level : null;
}

const weekStart = (iso: ISODate) => addDays(iso, -((fromISO(iso).getDay() + 6) % 7));
const boughtFood = (state: AppState, day: ISODate) =>
  state.transactions.some((t) => t.type === 'expense' && t.category === 'Food' && t.date === day);
const udhaarClear = (state: AppState) =>
  !pendingSplits(state).length && !openLoans(state, 'lena').length && !openLoans(state, 'dena').length;

export const quests = (state: AppState, today: ISODate) => ({
  noFood: !boughtFood(state, today),
  noUdhaar: udhaarClear(state),
  goal: state.game.goalDay === today,
});

/**
 * Awards the quests that can only be judged once a day or week is over.
 * Returns the XP earned. `day` is the last day the app was open.
 */
export function closeDay(state: AppState, today: ISODate): number {
  const { game } = state;
  const last = game.day;
  if (last === today) return 0;
  game.day = today;
  // An empty day is a first run, and a later one means the clock moved back.
  if (!last || last > today) return 0;
  let earned = 0;
  if (!boughtFood(state, last)) earned += XP.noFood;
  if (weekStart(last) !== weekStart(today) && udhaarClear(state)) earned += XP.noUdhaar;
  addXp(state, earned);
  return earned;
}

/** Sets money aside. Returns the XP earned, which only the first time each day gives. */
export function saveToGoal(state: AppState, goal: Goal, amount: number, today: ISODate): number {
  goal.saved = round2(goal.saved + amount);
  if (state.game.goalDay === today) return 0;
  state.game.goalDay = today;
  return XP.goal;
}

/** One freeze a month. */
export const freezeReady = (state: AppState, today: ISODate): boolean =>
  !state.game.freezes.some((f) => f.usedOn.slice(0, 7) === today.slice(0, 7));

/** Forgives the last day you chose to spend, so that it no longer breaks the streak. */
export function useFreeze(state: AppState, today: ISODate): ISODate | null {
  const day = lastChosenSpend(state, today);
  if (!day || !freezeReady(state, today)) return null;
  state.game.freezes.push({ day, usedOn: today });
  return day;
}

/** Suggests saving first, in the days after payday, if there is a goal and money for it. */
export function salaryNudge(state: AppState, today: ISODate): boolean {
  const { start } = getCycle(today, state.profile.salaryCycleDay);
  return (
    state.goals.length > 0 &&
    state.game.salaryCycle !== start &&
    daysBetween(start, today) < 5 &&
    computeMetrics(state, today).safeToSpend >= SALARY_SAVE
  );
}

export const hoursLeft = (item: Impulse, now: number): number =>
  Math.max(0, Math.ceil((item.createdAt + COOL_OFF_HOURS * 3_600_000 - now) / 3_600_000));

/**
 * Gives up on an impulse buy and moves its price to the first goal, but never
 * more than is safe to spend: money you do not have cannot be set aside.
 */
export function skipImpulse(
  state: AppState,
  id: string,
  today: ISODate,
): { item: Impulse; saved: number; goal?: Goal } | undefined {
  const item = state.impulses.find((i) => i.id === id);
  if (!item) return undefined;
  state.impulses = state.impulses.filter((i) => i !== item);
  const goal = state.goals[0];
  const saved = goal ? Math.min(item.amount, computeMetrics(state, today).safeToSpend) : 0;
  if (goal) goal.saved = round2(goal.saved + saved);
  return { item, saved, goal };
}

/** Spending over the last seven days, including today. */
export function weekWrapped(state: AppState, today: ISODate) {
  const from = addDays(today, -6);
  const totals = new Map<string, number>();
  for (const t of state.transactions) {
    if (t.type !== 'expense' || t.date < from || t.date > today) continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) + personalShare(t));
  }
  const total = round2([...totals.values()].reduce((a, b) => a + b, 0));
  const top = [...totals].sort((a, b) => b[1] - a[1])[0];
  return {
    from,
    total,
    top: top && total > 0 ? { category: top[0], percent: Math.round((top[1] / total) * 100) } : null,
  };
}
