/**
 * Sky Globle game rules, with no screen code: the UI calls `guess(text)` and
 * shows whatever comes back. Keeping the rules separate makes them easy to
 * unit-test and to save/restore (stage d).
 */

import { createNameMatcher, type NameMatcher } from '../lib/names.ts';
import type { Asterism, Constellation, ConstellationId, GameData } from '../lib/types.ts';

export interface Guess {
  id: ConstellationId;
  /** Degrees between this constellation's border and the target's. */
  distance: number;
  /** 1 for the first guess, 2 for the second, … */
  order: number;
}

export type GuessOutcome =
  | { kind: 'added'; guess: Guess; won: boolean }
  | { kind: 'duplicate'; constellation: Constellation }
  | { kind: 'asterism'; asterism: Asterism }
  | { kind: 'unknown'; text: string }
  | { kind: 'already-won' };

export class GlobleGame {
  readonly target: ConstellationId;
  private readonly data: GameData;
  private readonly matcher: NameMatcher;
  private readonly index: Map<ConstellationId, number>;
  private readonly list: Guess[] = [];

  constructor(data: GameData, target: ConstellationId, matcher = createNameMatcher(data.constellations, data.asterisms)) {
    this.data = data;
    this.target = target;
    this.matcher = matcher;
    this.index = new Map(data.constellations.map((c, i) => [c.id, i]));
    if (!this.index.has(target)) throw new Error(`Unknown target ${target}`);
  }

  /** Guesses in the order they were made. */
  get guesses(): readonly Guess[] {
    return this.list;
  }

  /** The target first (once found), then nearest first; ties keep guessing order. */
  get guessesByDistance(): Guess[] {
    const isTarget = (g: Guess) => (g.id === this.target ? 0 : 1);
    return [...this.list].sort((a, b) => isTarget(a) - isTarget(b) || a.distance - b.distance || a.order - b.order);
  }

  get won(): boolean {
    return this.list.some((g) => g.id === this.target);
  }

  hasGuessed(id: ConstellationId): boolean {
    return this.list.some((g) => g.id === id);
  }

  distanceToTarget(id: ConstellationId): number {
    return this.data.distances[this.index.get(id)!][this.index.get(this.target)!];
  }

  constellation(id: ConstellationId): Constellation {
    return this.data.constellations[this.index.get(id)!];
  }

  /** Try a guess typed by the player. Only real, new constellations count. */
  guess(text: string): GuessOutcome {
    if (this.won) return { kind: 'already-won' };
    const match = this.matcher.match(text);
    if (match.kind === 'asterism') return { kind: 'asterism', asterism: match.asterism };
    if (match.kind === 'unknown') return { kind: 'unknown', text };
    return this.guessId(match.id);
  }

  /** Same as guess(), for a constellation picked from the suggestions list. */
  guessId(id: ConstellationId): GuessOutcome {
    if (this.won) return { kind: 'already-won' };
    if (this.hasGuessed(id)) return { kind: 'duplicate', constellation: this.constellation(id) };
    const guess: Guess = { id, distance: this.distanceToTarget(id), order: this.list.length + 1 };
    this.list.push(guess);
    return { kind: 'added', guess, won: id === this.target };
  }

  /** Autocomplete, leaving out constellations already guessed. */
  suggest(text: string, limit = 8): Constellation[] {
    return this.matcher.suggest(text, limit + this.list.length).filter((c) => !this.hasGuessed(c.id)).slice(0, limit);
  }
}
