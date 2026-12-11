/**
 * Hand-chosen settings and data that don't come from d3-celestial.
 * Edit this file to change tiers, accepted names or the launch date, then
 * run `npm run build:data`.
 *
 * ⚠️  Once the game is live, do NOT change LAUNCH_DATE, SCHEDULE_SEED, the
 * tiers or the weekday plan: the daily schedule is generated from them, so
 * changing any of them would change past and current puzzles for everyone.
 */

import type { ConstellationId, Tier } from '../src/lib/types.ts';

/** Puzzle #1 is played on this date (in each player's local time). */
export const LAUNCH_DATE = '2026-12-11';

/** Any fixed string. It seeds the random shuffle of the daily schedule. */
export const SCHEDULE_SEED = 'astrolable-schedule-v1';

/** How many days of puzzles to bake into game-data.json (then it loops). */
export const SCHEDULE_DAYS = 4 * 366;

/** For the first few weeks, never serve obscure constellations. */
export const GENTLE_START_DAYS = 28;

/** Sky Travle: how many constellations between start and end (inclusive range). */
export const TRAVLE_MIN_BETWEEN = 3;
export const TRAVLE_MAX_BETWEEN = 6;

/** Stars brighter than this magnitude are drawn as decoration. */
export const STAR_MAGNITUDE_LIMIT = 4.5;

// ---------------------------------------------------------------------------
// Difficulty tiers
// ---------------------------------------------------------------------------

const FAMOUS = [
  // the 12 zodiac constellations
  'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc',
  // well-known non-zodiac ones
  'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Lyr', 'Aql', 'Peg', 'And', 'Per', 'Cen', 'Cru', 'CMa',
];
const MEDIUM = [
  'Aur', 'Boo', 'Car', 'Cep', 'Cet', 'CMi', 'Col', 'Com', 'CrB', 'Crv',
  'Del', 'Dor', 'Dra', 'Eri', 'Gru', 'Her', 'Hya', 'Lep', 'Lup', 'Mon',
  'Oph', 'Pav', 'Phe', 'PsA', 'Pup', 'Ser', 'Sge', 'Tri', 'Tuc', 'Vel',
];
// Everything else is 'obscure'.

export function tierOf(id: ConstellationId): Tier {
  if (FAMOUS.includes(id)) return 'famous';
  if (MEDIUM.includes(id)) return 'medium';
  return 'obscure';
}

/**
 * Which tiers each weekday draws from (0 = Sunday … 6 = Saturday).
 * Two tiers means a 50/50 pick: easy at the start of the week, harder towards
 * the weekend.
 */
export const WEEKDAY_TIERS: Tier[][] = [
  ['medium'], // Sunday
  ['famous'], // Monday
  ['famous', 'medium'], // Tuesday
  ['medium'], // Wednesday
  ['medium'], // Thursday
  ['medium', 'obscure'], // Friday
  ['obscure'], // Saturday
];

/** Sky Travle: during the gentle start, routes have at most this many in between. */
export const TRAVLE_GENTLE_MAX_BETWEEN = 4;

/** Sky Travle: preferred number of in-between constellations per weekday. */
export const WEEKDAY_TRAVLE_LENGTH: number[][] = [
  [4], // Sunday
  [3], // Monday
  [3, 4], // Tuesday
  [4], // Wednesday
  [4, 5], // Thursday
  [5], // Friday
  [5, 6], // Saturday
];

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/**
 * Corrections to d3-celestial's English names (the `en` field).
 * Some of its entries are wrong for our purposes:
 *  - UMa/UMi are listed as "Big Dipper"/"Little Dipper", which are asterisms,
 *    not the constellations. We must NOT accept "Big Dipper" as Ursa Major.
 *  - Circinus and Pyxis are both just "Compass", which is ambiguous.
 */
export const ENGLISH_OVERRIDES: Record<ConstellationId, string> = {
  UMa: 'Great Bear',
  UMi: 'Little Bear',
  Cir: 'Drawing Compass',
  Pyx: "Mariner's Compass",
  Cru: 'Southern Cross',
  Aqr: 'Water Bearer',
  Cap: 'Sea Goat',
  Lib: 'Scales',
  Oph: 'Serpent Bearer',
  Hyi: 'Lesser Water Snake',
  Men: 'Table Mountain',
  Eri: 'River',
  Ser: 'Serpent',
};

/** The official name to show. Serpens is stored as two halves in the raw data. */
export const NAME_OVERRIDES: Record<ConstellationId, string> = {
  Ser: 'Serpens',
  CrA: 'Corona Australis', // the IAU name; d3-celestial has the older "Corona Austrina"
};

/** Latin genitives that are wrong in d3-celestial ("Crux" should be "Crucis"). */
export const GENITIVE_OVERRIDES: Record<ConstellationId, string> = {
  Cru: 'Crucis',
  CrA: 'Coronae Australis', // the IAU's spelling; d3-celestial has "Austrini"
};

/** Extra spellings players commonly use. */
export const EXTRA_ALIASES: Record<ConstellationId, string[]> = {
  Ser: ['Serpens Caput', 'Serpens Cauda'],
  Sco: ['Scorpio'],
  Cap: ['Capricorn'],
  Lib: ['Balance'],
  Cru: ['Cross'],
  CMa: ['Big Dog'],
  Hya: ['Water Snake'],
};

/**
 * Asterisms from d3-celestial that we leave out:
 *  - "Southern Cross" is how most people name Crux itself, so we accept it
 *    as Crux instead of rejecting it.
 */
export const ASTERISMS_TO_SKIP = ['Southern Cross'];

/** Popular star patterns missing from d3-celestial's asterism list. */
export const EXTRA_ASTERISMS: { name: string; partOf: ConstellationId[] }[] = [
  { name: 'Plough', partOf: ['UMa'] },
  { name: "Orion's Belt", partOf: ['Ori'] },
  { name: 'Pleiades', partOf: ['Tau'] },
  { name: 'Seven Sisters', partOf: ['Tau'] },
  { name: 'Saucepan', partOf: ['Ori'] },
];

export const CREDITS = [
  'Constellation boundaries, lines, names and stars from d3-celestial by Olaf Frohn (BSD-3-Clause), github.com/ofrohn/d3-celestial',
  'Boundary data: Davenhall & Leggett (1989), Catalogue of Constellation Boundary Data, CDS VI/49',
  'Star data: XHIP, Anderson & Francis (2012), CDS V/137D',
];
