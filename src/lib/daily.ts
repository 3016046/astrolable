/**
 * Which puzzle is today's?
 *
 * Puzzle number = whole days since the launch date, counted in the player's
 * local calendar (so the puzzle changes at the player's own midnight).
 * The actual puzzles were chosen and shuffled at build time and stored in
 * game-data.json; here we only look them up. Everyone with the same local
 * date therefore gets the same puzzle, with no server involved.
 */

import type { GameData, GloblePuzzle, TravlePuzzle } from './types.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse "YYYY-MM-DD" into its numbers, rejecting anything malformed. */
function parseIsoDate(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Bad date "${iso}", expected YYYY-MM-DD`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Days between two calendar dates, ignoring time of day and time zones.
 *
 * We convert both dates to "midnight UTC on that calendar day" before
 * subtracting. Doing the maths in local time instead would break on the days
 * clocks change for daylight saving (a 23- or 25-hour day).
 */
export function daysBetween(fromIso: string, to: Date): number {
  const [y, m, d] = parseIsoDate(fromIso);
  const from = Date.UTC(y, m - 1, d);
  const toDay = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()); // local calendar date
  return Math.round((toDay - from) / MS_PER_DAY);
}

/** Today's local calendar date as "YYYY-MM-DD" (used as a key for saved games). */
export function localIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface Daily<T> {
  /** Shown to players and in share text. #1 is launch day. */
  number: number;
  puzzle: T;
}

/**
 * Look up the puzzle for a date. Before launch day we serve puzzle #1, so the
 * site still works if someone's clock is wrong. After the baked schedule runs
 * out we loop around (the build makes it several years long).
 */
function pick<T>(schedule: T[], launchDate: string, date: Date): Daily<T> {
  const index = Math.max(0, daysBetween(launchDate, date));
  return { number: index + 1, puzzle: schedule[index % schedule.length] };
}

export function globleForDate(data: GameData, date: Date): Daily<GloblePuzzle> {
  return pick(data.globle, data.launchDate, date);
}

export function travleForDate(data: GameData, date: Date): Daily<TravlePuzzle> {
  return pick(data.travle, data.launchDate, date);
}

/** Milliseconds until the next local midnight, when the next puzzle unlocks. */
export function msUntilNextPuzzle(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); // local time
  return midnight.getTime() - now.getTime();
}

/** "03:07:45" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
