/**
 * Turning what the player typed into a constellation.
 *
 * Matching happens in four steps, from strictest to loosest:
 *   1. Normalize the text: lowercase, strip accents, drop spaces/punctuation.
 *      "Boötes", "bootes" and "BOO TES" all become "bootes".
 *   2. Is it an asterism ("Big Dipper", "Summer Triangle")? Those are star
 *      patterns, not constellations, so we reject them, but with a helpful hint.
 *   3. Exact match against every constellation's aliases (abbreviation,
 *      IAU name, English meaning, a few extras like "Serpens Caput").
 *   4. Typo tolerance: if the text is within 1–2 edits of exactly one
 *      constellation name, accept it ("Orien" → Orion). Abbreviations are
 *      never fuzzy-matched, because "Cma" vs "Cmi" are 1 edit apart.
 *
 * This file is used both at build time (to precompute aliases) and in the app.
 */

import type { Asterism, Constellation, ConstellationId } from './types.ts';

/** Lowercase, remove accents and everything that isn't a letter or digit. */
export function normalizeName(text: string): string {
  return text
    .normalize('NFD') // split "ö" into "o" + a combining diaeresis…
    .replace(/[̀-ͯ]/g, '') // …then drop the combining marks
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Edit distance between two strings, counting insertions, deletions,
 * substitutions and swaps of two neighbouring letters ("oiron" → "orion" is 1).
 * This is the "optimal string alignment" variant of Damerau–Levenshtein.
 */
export function editDistance(a: string, b: string): number {
  // d[i][j] = distance between the first i letters of a and first j of b.
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1, // delete
        d[i][j - 1] + 1, // insert
        d[i - 1][j - 1] + cost, // substitute
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // swap
      }
    }
  }
  return d[a.length][b.length];
}

/** How many typos we forgive, depending on how long the word is. */
function allowedTypos(length: number): number {
  if (length >= 8) return 2;
  if (length >= 5) return 1;
  return 0; // short words: too easy to hit the wrong constellation
}

export type MatchResult =
  | { kind: 'constellation'; id: ConstellationId }
  | { kind: 'asterism'; asterism: Asterism }
  | { kind: 'unknown' };

/**
 * Precomputed lookup tables. Build once with `createNameMatcher(...)` and
 * reuse; matching is then cheap enough to run on every keystroke.
 */
export interface NameMatcher {
  match(text: string): MatchResult;
  /** Autocomplete: constellations whose name or alias starts with the text. */
  suggest(text: string, limit?: number): Constellation[];
}

export function createNameMatcher(
  constellations: Constellation[],
  asterisms: Asterism[],
): NameMatcher {
  const byAlias = new Map<string, Constellation>();
  for (const c of constellations) {
    for (const alias of c.aliases) {
      const existing = byAlias.get(alias);
      if (existing && existing.id !== c.id) {
        throw new Error(`Alias "${alias}" is used by both ${existing.id} and ${c.id}`);
      }
      byAlias.set(alias, c);
    }
  }
  const byAsterism = new Map(asterisms.flatMap((a) => a.keys.map((k) => [k, a] as const)));

  // Candidates for typo matching: aliases that are real words, not abbreviations.
  const fuzzyCandidates = constellations.flatMap((c) =>
    c.aliases.filter((a) => a !== normalizeName(c.id)).map((alias) => ({ alias, c })),
  );

  function match(text: string): MatchResult {
    const key = normalizeName(text);
    if (key === '') return { kind: 'unknown' };

    const asterism = byAsterism.get(key);
    if (asterism) return { kind: 'asterism', asterism };

    const exact = byAlias.get(key);
    if (exact) return { kind: 'constellation', id: exact.id };

    const maxTypos = allowedTypos(key.length);
    if (maxTypos === 0) return { kind: 'unknown' };

    // Find the closest constellation(s). Accept only if there's a single winner.
    let best = Infinity;
    let winners = new Set<ConstellationId>();
    for (const { alias, c } of fuzzyCandidates) {
      if (Math.abs(alias.length - key.length) > maxTypos) continue; // quick skip
      const dist = editDistance(key, alias);
      if (dist < best) {
        best = dist;
        winners = new Set([c.id]);
      } else if (dist === best) {
        winners.add(c.id);
      }
    }
    if (best <= maxTypos && winners.size === 1) {
      return { kind: 'constellation', id: [...winners][0] };
    }
    return { kind: 'unknown' };
  }

  function suggest(text: string, limit = 8): Constellation[] {
    const key = normalizeName(text);
    if (key === '') return [];
    // Names that start with the text come first, then names containing it.
    const starts: Constellation[] = [];
    const contains: Constellation[] = [];
    for (const c of constellations) {
      if (c.aliases.some((a) => a.startsWith(key))) starts.push(c);
      else if (c.aliases.some((a) => a.includes(key))) contains.push(c);
    }
    return [...starts, ...contains].slice(0, limit);
  }

  return { match, suggest };
}
