/**
 * Sky Travle game rules, with no screen code (like globle.ts).
 *
 * The player must link `start` to `end` through constellations that share
 * borders. They get (shortest number of in-between constellations + 3)
 * guesses. Each guess is rated:
 *
 *   green  — it lies on at least one shortest route from start to end;
 *   yellow — not on a shortest route, but it borders the chain: the start,
 *            the end, or an earlier guess that is connected to one of them;
 *   red    — neither: it doesn't help.
 *
 * The game is won as soon as the guesses (plus start and end) contain a
 * connected chain from start to end. Extra, unused guesses don't matter.
 */

import { chainConnects, onShortestPaths, shortestPath } from '../lib/graph.ts';
import { createNameMatcher, type NameMatcher } from '../lib/names.ts';
import type { Asterism, Constellation, ConstellationId, GameData, TravlePuzzle } from '../lib/types.ts';

/** Extra guesses on top of the shortest route. */
export const SPARE_GUESSES = 3;

export type Rating = 'green' | 'yellow' | 'red';

export interface TravleGuess {
  id: ConstellationId;
  rating: Rating;
}

export type TravleOutcome =
  | { kind: 'added'; guess: TravleGuess; status: TravleStatus }
  | { kind: 'duplicate'; constellation: Constellation }
  | { kind: 'endpoint'; constellation: Constellation }
  | { kind: 'asterism'; asterism: Asterism }
  | { kind: 'unknown'; text: string }
  | { kind: 'finished' };

export type TravleStatus = 'playing' | 'won' | 'lost';

export class TravleGame {
  readonly start: ConstellationId;
  readonly end: ConstellationId;
  /** Constellations strictly between start and end on a shortest route. */
  readonly shortest: number;
  readonly maxGuesses: number;
  private readonly data: GameData;
  private readonly matcher: NameMatcher;
  private readonly greens: Set<ConstellationId>;
  private readonly list: TravleGuess[] = [];

  constructor(data: GameData, puzzle: TravlePuzzle, matcher = createNameMatcher(data.constellations, data.asterisms)) {
    this.data = data;
    this.matcher = matcher;
    this.start = puzzle.start;
    this.end = puzzle.end;
    this.shortest = puzzle.shortest;
    this.maxGuesses = puzzle.shortest + SPARE_GUESSES;
    this.greens = onShortestPaths(data.adjacency, this.start, this.end);
  }

  get guesses(): readonly TravleGuess[] {
    return this.list;
  }

  get guessesLeft(): number {
    return this.maxGuesses - this.list.length;
  }

  get status(): TravleStatus {
    if (chainConnects(this.data.adjacency, this.start, this.end, this.list.map((g) => g.id))) return 'won';
    return this.list.length >= this.maxGuesses ? 'lost' : 'playing';
  }

  constellation(id: ConstellationId): Constellation {
    return this.data.constellations.find((c) => c.id === id)!;
  }

  /** One shortest route (start … end), to reveal after a loss. */
  solution(): ConstellationId[] {
    return shortestPath(this.data.adjacency, this.start, this.end);
  }

  /**
   * After a win: the route the player built, i.e. the shortest way from start
   * to end stepping only on their own guesses. Detours are left out.
   */
  playerRoute(): ConstellationId[] {
    const allowed = new Set([this.start, this.end, ...this.list.map((g) => g.id)]);
    const ownMap: Record<ConstellationId, ConstellationId[]> = {};
    for (const id of allowed) ownMap[id] = this.data.adjacency[id].filter((n) => allowed.has(n));
    return shortestPath(ownMap, this.start, this.end);
  }

  /**
   * The chain so far: start, end, and every guess linked to one of them
   * through other guesses. A stray guess off on its own isn't part of it.
   */
  chain(): Set<ConstellationId> {
    const guessed = new Set(this.list.map((g) => g.id));
    const chain = new Set([this.start, this.end]);
    const queue = [this.start, this.end];
    for (let i = 0; i < queue.length; i++) {
      for (const next of this.data.adjacency[queue[i]]) {
        if (guessed.has(next) && !chain.has(next)) {
          chain.add(next);
          queue.push(next);
        }
      }
    }
    return chain;
  }

  /** Rate a constellation against the chain as it is now. */
  rate(id: ConstellationId): Rating {
    if (this.greens.has(id)) return 'green';
    const chain = this.chain();
    return this.data.adjacency[id].some((n) => chain.has(n)) ? 'yellow' : 'red';
  }

  guess(text: string): TravleOutcome {
    if (this.status !== 'playing') return { kind: 'finished' };
    const match = this.matcher.match(text);
    if (match.kind === 'asterism') return { kind: 'asterism', asterism: match.asterism };
    if (match.kind === 'unknown') return { kind: 'unknown', text };
    return this.guessId(match.id);
  }

  guessId(id: ConstellationId): TravleOutcome {
    if (this.status !== 'playing') return { kind: 'finished' };
    if (id === this.start || id === this.end) return { kind: 'endpoint', constellation: this.constellation(id) };
    if (this.list.some((g) => g.id === id)) return { kind: 'duplicate', constellation: this.constellation(id) };
    const guess: TravleGuess = { id, rating: this.rate(id) };
    this.list.push(guess);
    return { kind: 'added', guess, status: this.status };
  }

  /** Autocomplete, leaving out start, end and earlier guesses. */
  suggest(text: string, limit = 8): Constellation[] {
    const used = new Set([this.start, this.end, ...this.list.map((g) => g.id)]);
    return this.matcher.suggest(text, limit + used.size).filter((c) => !used.has(c.id)).slice(0, limit);
  }
}
