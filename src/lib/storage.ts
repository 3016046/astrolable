/**
 * Saving progress in the browser's localStorage, carefully.
 *
 * localStorage can let you down in several ways:
 *  - it may be missing or blocked (private browsing in some browsers,
 *    cookies disabled, sandboxed iframes): even *reading* it can throw;
 *  - it may be full (writing throws a QuotaExceededError);
 *  - what's stored may be empty, from an older version, or hand-edited junk.
 * So every access is wrapped in try/catch, everything read is checked, and if
 * storage doesn't work at all we keep the data in memory for this visit.
 */

import type { ConstellationId } from './types.ts';

/** Bump this if the saved format changes in a way old data can't be read. */
const SAVE_VERSION = 1;
const KEY = 'astrolable:save';

/** One day's Sky Globle game. */
export interface SavedGlobleGame {
  /** Local date it was played, YYYY-MM-DD (for reference). */
  date: string;
  /** The answer, so we can spot a schedule change and ignore stale saves. */
  target: ConstellationId;
  /** Guessed constellations in order. */
  guesses: ConstellationId[];
  won: boolean;
}

/** One day's Sky Travle game. */
export interface SavedTravleGame {
  date: string;
  start: ConstellationId;
  end: ConstellationId;
  /** In-between constellations on a shortest route (for the "+2" style stats). */
  shortest: number;
  guesses: ConstellationId[];
  won: boolean;
  /** Hints used (0–3). Missing in saves from before hints existed. */
  hints?: number;
}

export interface SaveData {
  version: number;
  /** Has the player seen "How to play"? (stage f) */
  seenHelp: boolean;
  /** Sky Globle games by puzzle number. */
  globle: Record<number, SavedGlobleGame>;
  /** Sky Travle games by puzzle number. (Added in stage e; older saves simply have none.) */
  travle: Record<number, SavedTravleGame>;
}

export function emptySave(): SaveData {
  return { version: SAVE_VERSION, seenHelp: false, globle: {}, travle: {} };
}

/** The bits of the Storage API we use (so tests can pass a fake). */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export class SaveStore {
  private backend: StorageLike | null;
  private memory: SaveData;

  /** @param backend usually `window.localStorage`; null = memory only. */
  constructor(backend: StorageLike | null | (() => StorageLike | null)) {
    // Even touching `window.localStorage` can throw, so the caller may pass a function.
    try {
      this.backend = typeof backend === 'function' ? backend() : backend;
    } catch {
      this.backend = null;
    }
    this.memory = this.read();
  }

  /** False if we couldn't use localStorage and progress won't survive a reload. */
  get persistent(): boolean {
    return this.backend !== null;
  }

  get data(): SaveData {
    return this.memory;
  }

  /** Change the data and save it. */
  update(change: (data: SaveData) => void): void {
    change(this.memory);
    this.write();
  }

  private read(): SaveData {
    if (!this.backend) return emptySave();
    try {
      const raw = this.backend.getItem(KEY);
      if (!raw) return emptySave();
      return sanitize(JSON.parse(raw));
    } catch {
      return emptySave(); // unreadable: start fresh rather than crash
    }
  }

  private write(): void {
    if (!this.backend) return;
    try {
      this.backend.setItem(KEY, JSON.stringify(this.memory));
    } catch {
      // Full or blocked. Keep going in memory; the game still works today.
      this.backend = null;
    }
  }
}

/** Keep only well-formed parts of whatever was stored. */
function sanitize(value: unknown): SaveData {
  const save = emptySave();
  if (!isObject(value) || value.version !== SAVE_VERSION) return save;
  save.seenHelp = value.seenHelp === true;
  for (const [n, game] of validGames(value.globle)) {
    if (typeof game.target !== 'string') continue;
    save.globle[n] = { date: game.date, target: game.target, guesses: game.guesses, won: game.won === true };
  }
  for (const [n, game] of validGames(value.travle)) {
    if (typeof game.start !== 'string' || typeof game.end !== 'string' || !Number.isInteger(game.shortest)) continue;
    save.travle[n] = {
      date: game.date,
      start: game.start,
      end: game.end,
      shortest: game.shortest as number,
      guesses: game.guesses,
      won: game.won === true,
      hints: Number.isInteger(game.hints) && (game.hints as number) >= 0 ? (game.hints as number) : 0,
    };
  }
  return save;
}

/** Entries of a {puzzleNumber: game} object that have a valid number, date and guess list. */
function validGames(value: unknown): [number, Record<string, unknown> & { date: string; guesses: string[] }][] {
  if (!isObject(value)) return [];
  const out: [number, Record<string, unknown> & { date: string; guesses: string[] }][] = [];
  for (const [key, game] of Object.entries(value)) {
    const n = Number(key);
    if (!Number.isInteger(n) || n < 1 || !isObject(game) || typeof game.date !== 'string') continue;
    if (!Array.isArray(game.guesses) || !game.guesses.every((g) => typeof g === 'string')) continue;
    out.push([n, game as Record<string, unknown> & { date: string; guesses: string[] }]);
  }
  return out;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
