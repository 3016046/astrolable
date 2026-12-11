/**
 * Retle game rules ("travle" in the code), with no screen code.
 *
 * The player must link `start` to `end` through constellations that share
 * borders. They get (shortest number of in-between constellations + 3)
 * guesses. Each guess is rated by the game as it is NOW, so a rating can
 * change as more guesses are made:
 *
 *   green  — on a shortest route AND linked to the start through guesses;
 *   grey   — on a shortest route, but not linked to the start (yet);
 *   yellow — not on a shortest route, but it borders the chain: the start,
 *            the end, or a guess that is linked to one of them;
 *   red    — none of these: it doesn't help (yet).
 *
 * The game is won as soon as the guesses (plus start and end) contain a
 * connected chain from start to end. Extra, unused guesses don't matter.
 */

import { chainConnects, hopsFrom, onShortestPaths, shortestPath } from '../lib/graph.ts';
import { createNameMatcher, type NameMatcher } from '../lib/names.ts';
import type { Asterism, Constellation, ConstellationId, GameData, TravlePuzzle } from '../lib/types.ts';

/** Extra guesses on top of the shortest route. */
export const SPARE_GUESSES = 3;

/**
 * Hints, unlocked one after another:
 *   1. outline the next constellation you need,
 *   2. draw the borders of ALL constellations, to show which ones touch,
 *   3. label EVERY constellation with its first letter.
 * They don't cost guesses, but they're saved and shown in the share text.
 */
export const MAX_HINTS = 3;

/** What the hints currently reveal. */
export interface HintReveal {
  /** Hint 1: the next constellation you need, to outline (unnamed). */
  next: ConstellationId | null;
  /** Hint 2: draw every constellation's border. */
  allBorders: boolean;
  /** Hint 3: label every constellation with its first letter. */
  allInitials: boolean;
}

export type Rating = 'green' | 'grey' | 'yellow' | 'red';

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
  /** Guessed constellations, in order. */
  private readonly list: ConstellationId[] = [];
  private hints = 0;

  constructor(data: GameData, puzzle: TravlePuzzle, matcher = createNameMatcher(data.constellations, data.asterisms)) {
    this.data = data;
    this.matcher = matcher;
    this.start = puzzle.start;
    this.end = puzzle.end;
    this.shortest = puzzle.shortest;
    this.maxGuesses = puzzle.shortest + SPARE_GUESSES;
    this.greens = onShortestPaths(data.adjacency, this.start, this.end);
  }

  /** The guesses in order, each with its rating as things stand now. */
  get guesses(): TravleGuess[] {
    return this.list.map((id) => ({ id, rating: this.rate(id) }));
  }

  get guessesLeft(): number {
    return this.maxGuesses - this.list.length;
  }

  get status(): TravleStatus {
    if (chainConnects(this.data.adjacency, this.start, this.end, this.list)) return 'won';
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
    const allowed = new Set([this.start, this.end, ...this.list]);
    const ownMap: Record<ConstellationId, ConstellationId[]> = {};
    for (const id of allowed) ownMap[id] = this.data.adjacency[id].filter((n) => allowed.has(n));
    return shortestPath(ownMap, this.start, this.end);
  }

  /** How many hints have been used (0 to MAX_HINTS). */
  get hintsUsed(): number {
    return this.hints;
  }

  /** Use the next hint. False if there's none left or the game is over. */
  useHint(): boolean {
    if (this.status !== 'playing' || this.hints >= MAX_HINTS) return false;
    this.hints++;
    return true;
  }

  /** Start over with no guesses and no hints (a practice replay). */
  reset(): void {
    this.list.length = 0;
    this.hints = 0;
  }

  /** Put back hints from a saved game. */
  restoreHints(count: number): void {
    this.hints = Math.max(0, Math.min(MAX_HINTS, Math.floor(count)));
  }

  /**
   * The shortest route the hints point along, as the in-between
   * constellations from the start side. Of all the shortest routes, it picks
   * the one that already uses the most of the player's guesses (ties go
   * alphabetically), so the hints build on what they've found so far.
   */
  hintRoute(): ConstellationId[] {
    const adjacency = this.data.adjacency;
    const fromStart = hopsFrom(adjacency, this.start);
    const fromEnd = hopsFrom(adjacency, this.end);
    const length = fromStart.get(this.end)!;
    const guessed = new Set(this.list);
    // A constellation is on some shortest route if its hops from the start
    // and from the end add up to the route length.
    const onRoute = (id: ConstellationId) => fromStart.get(id)! + fromEnd.get(id)! === length;

    // Work backwards from the end: for each constellation on a shortest
    // route, the most guessed constellations you can collect from there on,
    // and which neighbour to step to next to get them.
    const best = new Map<ConstellationId, number>([[this.end, 0]]);
    const step = new Map<ConstellationId, ConstellationId>();
    const layers: ConstellationId[][] = Array.from({ length: length + 1 }, () => []);
    for (const [id, hops] of fromStart) if (hops <= length && onRoute(id)) layers[hops].push(id);
    for (let d = length - 1; d >= 0; d--) {
      for (const id of layers[d]) {
        const options = adjacency[id].filter((n) => best.has(n) && fromStart.get(n) === d + 1).sort();
        let choice = options[0];
        for (const n of options) if (best.get(n)! > best.get(choice)!) choice = n;
        best.set(id, best.get(choice)! + (guessed.has(id) ? 1 : 0));
        step.set(id, choice);
      }
    }
    const route: ConstellationId[] = [];
    for (let id = step.get(this.start)!; id !== this.end; id = step.get(id)!) route.push(id);
    return route;
  }

  /**
   * What the hints show right now. Recomputed after every guess, so "next"
   * always means the next one you still need.
   */
  hintReveal(): HintReveal {
    if (this.hints === 0 || this.status !== 'playing') return { next: null, allBorders: false, allInitials: false };
    const guessed = new Set(this.list);
    const missing = this.hintRoute().filter((id) => !guessed.has(id));
    return {
      next: missing[0] ?? null,
      allBorders: this.hints >= 2,
      allInitials: this.hints >= 3,
    };
  }

  /**
   * Everything linked to `from` through guessed constellations (`from`
   * included). `extra` counts as guessed too, to rate a constellation
   * before it's guessed.
   */
  private linkedTo(from: ConstellationId[], extra?: ConstellationId): Set<ConstellationId> {
    const guessed = new Set(this.list);
    if (extra) guessed.add(extra);
    const linked = new Set(from);
    const queue = [...from];
    for (let i = 0; i < queue.length; i++) {
      for (const next of this.data.adjacency[queue[i]]) {
        if (guessed.has(next) && !linked.has(next)) {
          linked.add(next);
          queue.push(next);
        }
      }
    }
    return linked;
  }

  /**
   * The chain so far: start, end, and every guess linked to one of them
   * through other guesses. A stray guess off on its own isn't part of it.
   */
  chain(): Set<ConstellationId> {
    return this.linkedTo([this.start, this.end]);
  }

  /** Rate a constellation (guessed, or as if it were guessed) as things stand now. */
  rate(id: ConstellationId): Rating {
    if (this.greens.has(id)) return this.linkedTo([this.start], id).has(id) ? 'green' : 'grey';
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
    if (this.list.includes(id)) return { kind: 'duplicate', constellation: this.constellation(id) };
    this.list.push(id);
    const guess: TravleGuess = { id, rating: this.rate(id) };
    return { kind: 'added', guess, status: this.status };
  }

  /** Autocomplete, leaving out start, end and earlier guesses. */
  suggest(text: string, limit = 8): Constellation[] {
    const used = new Set([this.start, this.end, ...this.list]);
    return this.matcher.suggest(text, limit + used.size).filter((c) => !used.has(c.id)).slice(0, limit);
  }
}
