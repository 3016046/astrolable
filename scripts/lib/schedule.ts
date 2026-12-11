/**
 * Baking the daily puzzle schedule at build time.
 *
 * We use a *seeded* random number generator: it produces the same "random"
 * sequence every time for the same seed, so rebuilding gives the same
 * schedule. (Math.random() would give a different one on every build.)
 */

import { hopsFrom, type Adjacency } from '../../src/lib/graph.ts';
import type { ConstellationId, GloblePuzzle, Tier, TravlePuzzle } from '../../src/lib/types.ts';

/** Turn a string into a 32-bit number (FNV-1a hash), to use as a seed. */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** "mulberry32": a tiny, decent-quality seeded generator. Returns numbers in [0, 1). */
export function seededRandom(seed: string): () => number {
  let state = hashString(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Weekday (0 = Sunday) of the day `offset` days after an ISO date. */
export function weekdayAfter(isoDate: string, offset: number): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).getUTCDay();
}

const pickOne = <T>(items: T[], random: () => number): T => items[Math.floor(random() * items.length)];

export interface GlobleOptions {
  launchDate: string;
  days: number;
  seed: string;
  tiers: Record<ConstellationId, Tier>;
  weekdayTiers: Tier[][];
  gentleStartDays: number;
}

/**
 * Sky Globle schedule. For each day:
 *  1. look up which tier(s) that weekday uses, and pick one;
 *  2. among that tier's constellations, keep the half that were used least
 *     recently (never-used ones first), and pick one of those at random.
 * Step 2 spreads repeats out evenly instead of leaving it to luck.
 */
export function buildGlobleSchedule(o: GlobleOptions): GloblePuzzle[] {
  const random = seededRandom(o.seed + ':globle');
  const lastUsed = new Map<ConstellationId, number>();
  const byTier = (tier: Tier) => Object.keys(o.tiers).filter((id) => o.tiers[id] === tier).sort();
  const schedule: GloblePuzzle[] = [];

  for (let day = 0; day < o.days; day++) {
    let tier = pickOne(o.weekdayTiers[weekdayAfter(o.launchDate, day)], random);
    if (tier === 'obscure' && day < o.gentleStartDays) tier = 'medium';

    const pool = byTier(tier).sort((a, b) => (lastUsed.get(a) ?? -Infinity) - (lastUsed.get(b) ?? -Infinity));
    const target = pickOne(pool.slice(0, Math.ceil(pool.length / 2)), random);
    lastUsed.set(target, day);
    schedule.push({ target });
  }
  return schedule;
}

export interface TravleOptions {
  launchDate: string;
  days: number;
  seed: string;
  adjacency: Adjacency;
  /** Only these may be start or end (we use famous + medium). */
  endpoints: ConstellationId[];
  minBetween: number;
  maxBetween: number;
  weekdayLengths: number[][];
  /** For the first gentleStartDays days, routes have at most gentleMaxBetween in between. */
  gentleStartDays: number;
  gentleMaxBetween: number;
}

/**
 * Sky Travle schedule. We list every pair of allowed endpoints whose shortest
 * route has between minBetween and maxBetween constellations in the middle,
 * grouped by that number. Each day picks a preferred length for its weekday
 * and deals the next pair from a shuffled deck of that length (reshuffling
 * when the deck runs out), skipping pairs that reuse an endpoint from the
 * last few days.
 */
export function buildTravleSchedule(o: TravleOptions): { schedule: TravlePuzzle[]; pairsByLength: Map<number, number> } {
  const random = seededRandom(o.seed + ':travle');
  const byLength = new Map<number, TravlePuzzle[]>();
  const sorted = [...o.endpoints].sort();
  for (let i = 0; i < sorted.length; i++) {
    const hops = hopsFrom(o.adjacency, sorted[i]);
    for (let j = i + 1; j < sorted.length; j++) {
      const between = hops.get(sorted[j])! - 1;
      if (between < o.minBetween || between > o.maxBetween) continue;
      if (!byLength.has(between)) byLength.set(between, []);
      byLength.get(between)!.push({ start: sorted[i], end: sorted[j], shortest: between });
    }
  }

  const decks = new Map<number, TravlePuzzle[]>();
  const draw = (length: number, avoid: Set<ConstellationId>): TravlePuzzle | undefined => {
    const all = byLength.get(length);
    if (!all?.length) return undefined;
    for (let attempt = 0; attempt < all.length; attempt++) {
      let deck = decks.get(length);
      if (!deck?.length) {
        deck = shuffle([...all], random);
        decks.set(length, deck);
      }
      const pair = deck.pop()!;
      if (!avoid.has(pair.start) && !avoid.has(pair.end)) return pair;
    }
    return undefined;
  };

  const schedule: TravlePuzzle[] = [];
  for (let day = 0; day < o.days; day++) {
    const recent = new Set(schedule.slice(-3).flatMap((p) => [p.start, p.end]));
    const maxLength = day < o.gentleStartDays ? o.gentleMaxBetween : Infinity;
    const wanted = Math.min(maxLength, pickOne(o.weekdayLengths[weekdayAfter(o.launchDate, day)], random));
    // Fall back to the nearest other lengths if the wanted one has no free pairs.
    const others = [...byLength.keys()].filter((l) => l !== wanted && l <= maxLength);
    const order = [wanted, ...others.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))];
    let pair: TravlePuzzle | undefined;
    for (const length of order) if ((pair = draw(length, recent))) break;
    if (!pair) throw new Error(`No Travle pair available for day ${day}`);
    // Randomly swap direction so the same constellation isn't always the start.
    schedule.push(random() < 0.5 ? pair : { start: pair.end, end: pair.start, shortest: pair.shortest });
  }
  const pairsByLength = new Map([...byLength].map(([k, v]) => [k, v.length]));
  return { schedule, pairsByLength };
}

/** Fisher–Yates shuffle (in place). */
function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
