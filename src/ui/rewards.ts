import { addXp, rankOf } from '../core/game';
import { app } from './app';
import { celebrate } from './effects';

/** Adds XP to the state, which the caller then commits. Without a label only a new level is shown. */
export function reward(points: number, label?: string): void {
  if (!points) return;
  const level = addXp(app.state, points);
  if (level) celebrate(`⚡ Level ${level} • ${rankOf(level)}`);
  else if (label) celebrate(`✓ +${points} XP • ${label}`);
}
