/**
 * Stats and streaks, worked out from the saved games rather than stored as
 * counters. That way they can never drift out of sync with the history, and
 * fixing a bug here fixes everyone's stats retroactively.
 *
 * Both modes use this. Each passes its own "buckets" for the bar chart:
 * Sky Globle groups wins by number of guesses, Sky Travle by how many guesses
 * over the perfect score.
 */

import { SPARE_GUESSES } from './travle.ts';

/** The part of a saved game that stats need. */
export interface PlayedGame {
  guesses: string[];
  won: boolean;
}

export interface Bucket<G extends PlayedGame> {
  label: string;
  /** Does this (won) game belong in this bucket? */
  contains: (game: G) => boolean;
}

export interface Stats {
  played: number;
  wins: number;
  /** 0–100, rounded. */
  winPercent: number;
  /** Puzzles won in a row, up to today (or yesterday, if today isn't won yet). */
  currentStreak: number;
  maxStreak: number;
  /** How many wins fall in each bucket. */
  distribution: { label: string; count: number }[];
  /** Label of today's bucket, if today is won (to highlight its bar). */
  todayBucket: string | null;
}

/**
 * @param isLost for modes where a game can be lost (Sky Travle): a lost game
 *   today ends the streak straight away, while an unfinished one doesn't.
 */
export function computeStats<G extends PlayedGame>(
  games: Record<number, G>,
  today: number,
  buckets: Bucket<G>[],
  isLost: (game: G) => boolean = () => false,
): Stats {
  const entries = Object.entries(games).map(([n, g]) => [Number(n), g] as const);
  const played = entries.filter(([, g]) => g.guesses.length > 0).length;
  const wonNumbers = entries.filter(([, g]) => g.won).map(([n]) => n).sort((a, b) => a - b);
  const wins = wonNumbers.length;

  // Current streak: walk backwards day by day. An unfinished game today
  // doesn't break the streak yet — the player still has until midnight —
  // but a lost one does.
  const isWon = (n: number) => games[n]?.won === true;
  let currentStreak = 0;
  const lostToday = games[today] !== undefined && isLost(games[today]);
  if (!lostToday) for (let n = isWon(today) ? today : today - 1; isWon(n); n--) currentStreak++;

  // Longest run of consecutive puzzle numbers that were won.
  let maxStreak = 0;
  let run = 0;
  for (let i = 0; i < wonNumbers.length; i++) {
    run = i > 0 && wonNumbers[i] === wonNumbers[i - 1] + 1 ? run + 1 : 1;
    maxStreak = Math.max(maxStreak, run);
  }

  const wonGames = entries.filter(([, g]) => g.won).map(([, g]) => g);
  const distribution = buckets.map((b) => ({ label: b.label, count: wonGames.filter(b.contains).length }));
  const todayBucket = isWon(today) ? (buckets.find((b) => b.contains(games[today]))?.label ?? null) : null;

  return {
    played,
    wins,
    winPercent: played ? Math.round((wins / played) * 100) : 0,
    currentStreak,
    maxStreak,
    distribution,
    todayBucket,
  };
}

/** Sky Globle: wins by number of guesses. There's no limit, so the last bucket is open. */
export const GLOBLE_BUCKETS: Bucket<PlayedGame>[] = (
  [[1, 3], [4, 6], [7, 10], [11, 15], [16, Infinity]] as const
).map(([min, max]) => ({
  label: max === Infinity ? `${min}+` : `${min}–${max}`,
  contains: (g) => g.guesses.length >= min && g.guesses.length <= max,
}));

/** A Sky Travle game is lost when all guesses are used without winning. */
export const travleLost = (g: PlayedGame & { shortest: number }) => !g.won && g.guesses.length >= g.shortest + SPARE_GUESSES;

/** Sky Travle: wins by guesses over the perfect score (0 to SPARE_GUESSES). */
export const TRAVLE_BUCKETS: Bucket<PlayedGame & { shortest: number }>[] = Array.from({ length: SPARE_GUESSES + 1 }, (_, i) => i).map((extra) => ({
  label: extra === 0 ? 'Perfect' : `+${extra}`,
  contains: (g) => g.guesses.length - g.shortest === extra,
}));
