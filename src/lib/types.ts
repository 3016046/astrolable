/**
 * The shape of `public/game-data.json`, the one file the app loads.
 *
 * It is produced by `scripts/build-data.ts` from the raw d3-celestial files in
 * `data/raw/`. Nothing in the app reads the raw files directly.
 *
 * Coordinates everywhere are [longitude, latitude] in degrees, where
 * longitude = right ascension (−180…180, J2000) and latitude = declination.
 * That matches what d3-geo expects.
 */

import type { MultiLineString, MultiPolygon } from 'geojson';

/** IAU three-letter abbreviation, e.g. "Ori", "UMa", "CrB". */
export type ConstellationId = string;

export type Tier = 'famous' | 'medium' | 'obscure';

export type Hemisphere = 'northern' | 'southern' | 'equatorial';

export interface Constellation {
  id: ConstellationId;
  /** Official IAU name, e.g. "Boötes". */
  name: string;
  /** English meaning, e.g. "Herdsman". */
  english: string;
  /** Latin genitive, used in star names: "Betelgeuse = α Orionis". */
  genitive: string;
  tier: Tier;
  /**
   * Every accepted spelling, already normalized with `normalizeName()`
   * (lowercase, no accents, no spaces or punctuation). Includes the id.
   */
  aliases: string[];
  /** Where to draw the name label. Serpens has two (Caput and Cauda). */
  labels: [number, number][];
  /** Area-weighted centre of the constellation. Handy for pointing the globe at it. */
  centroid: [number, number];
  /** Area in square degrees (the whole sky is ≈ 41 253). */
  area: number;
  brightestStar: { name: string; designation: string; magnitude: number };
  hemisphere: Hemisphere;
  /** 1–12: the month when it is highest in the sky at about 9 pm. */
  bestMonth: number;
  /** One or two sentences: what it represents (scripts/content/stories.ts). */
  story: string;
  /** Who introduced it, e.g. "Introduced by Johannes Hevelius (1680s)". */
  origin: string;
  /** Rank by area, 1 = largest (Hydra) … 88 = smallest (Crux). */
  sizeRank: number;
}

export interface Asterism {
  /** Display name, e.g. "Big Dipper". */
  name: string;
  /** Normalized spellings for matching (e.g. "thesickle" and "sickle"). */
  keys: string[];
  /** Constellations the asterism's stars fall in. */
  partOf: ConstellationId[];
}

export interface GloblePuzzle {
  target: ConstellationId;
}

export interface TravlePuzzle {
  start: ConstellationId;
  end: ConstellationId;
  /** Number of constellations strictly between start and end on a shortest path. */
  shortest: number;
}

export interface GameData {
  /** Bumped when the format changes, so saved games can be invalidated. */
  formatVersion: number;
  /** YYYY-MM-DD. Puzzle #1 is played on this (local) date. */
  launchDate: string;
  /** Text for the footer. */
  credits: string[];

  /** All 88, sorted by id. Their index is the row/column in `distances`. */
  constellations: Constellation[];
  /** Densified boundary for each constellation (Serpens has 2 polygons). */
  boundaries: Record<ConstellationId, MultiPolygon>;
  /** Stick figures. */
  lines: Record<ConstellationId, MultiLineString>;
  /** Bright stars for decoration: [lon, lat, magnitude, B−V colour index]. */
  stars: [number, number, number, number][];

  /** Neighbours = share a border of positive length. Symmetric. */
  adjacency: Record<ConstellationId, ConstellationId[]>;
  /** Pairs that touch only at a single point. Not neighbours. */
  cornerOnlyPairs: [ConstellationId, ConstellationId][];
  /**
   * distances[i][j] = minimum angular distance in degrees between the
   * boundaries of constellations i and j (index = position in `constellations`).
   */
  distances: number[][];

  asterisms: Asterism[];

  /** Day n after launch (0-based) plays globle[n % length]. */
  globle: GloblePuzzle[];
  /** Day n after launch plays travle[n % length]. */
  travle: TravlePuzzle[];
}
