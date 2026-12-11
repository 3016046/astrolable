/**
 * Build script: raw d3-celestial data → public/game-data.json
 *
 * Run with `npm run build:data` (it also runs automatically before
 * `npm run dev`, `npm run build` and `npm test`).
 *
 * Steps:
 *   1. Load the raw files from data/raw/.
 *   2. Boundaries: convert to 1875 grid edges, repair, find neighbours,
 *      densify, fix winding, merge the two halves of Serpens.
 *   3. Distance table between all boundaries.
 *   4. Per-constellation facts: names, tier, brightest star, best month, …
 *   5. Decoration: stick figures and bright stars.
 *   6. Asterisms (to reject "Big Dipper" with a hint).
 *   7. Daily schedules.
 *   8. Sanity checks, write the file, print a report.
 */

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoArea, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Point, Polygon } from 'geojson';

import { createNameMatcher, normalizeName } from '../src/lib/names.ts';
import { isConnected } from '../src/lib/graph.ts';
import type { Asterism, Constellation, GameData, Hemisphere } from '../src/lib/types.ts';
import * as curated from './curated.ts';
import { edgesToRing, findAdjacency, fixWinding, pairKey, ringToEdges, roundRing, type Edge } from './lib/boundaries.ts';
import { distanceTable } from './lib/distances.ts';
import { originOf, STORIES } from './content/stories.ts';
import type { LonLat } from './lib/precession.ts';
import { buildGlobleSchedule, buildTravleSchedule } from './lib/schedule.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'public', 'game-data.json');

const readJson = <T>(file: string): T => JSON.parse(readFileSync(join(RAW, file), 'utf8')) as T;
const round = (x: number, decimals: number) => Math.round(x * 10 ** decimals) / 10 ** decimals;
const SQ_DEG_PER_STERADIAN = (180 / Math.PI) ** 2;

// ---------------------------------------------------------------------------
// 1. Load raw data
// ---------------------------------------------------------------------------

type NameProps = { name: string; en: string; gen: string };
const rawBounds = readJson<FeatureCollection<Polygon>>('constellations.bounds.json');
const rawInfo = readJson<FeatureCollection<Point, NameProps>>('constellations.json');
const rawLines = readJson<FeatureCollection<MultiLineString>>('constellations.lines.json');
const rawStars = readJson<FeatureCollection<Point, { mag: number; bv: string }>>('stars.6.json');
const rawStarNames = readJson<Record<string, { name: string; bayer: string; flam: string; desig: string; c?: string }>>('starnames.json');
const rawAsterisms = readJson<FeatureCollection<MultiLineString, { n: string; p: number }>>('asterisms.json');

// Serpens appears twice (Caput and Cauda) in every file, so group by id.
const ids = [...new Set(rawBounds.features.map((f) => String(f.id)))].sort();
if (ids.length !== 88) throw new Error(`Expected 88 constellations, found ${ids.length}`);
const featuresOf = <G extends FeatureCollection>(fc: G, id: string) =>
  fc.features.filter((f) => String(f.id) === id) as G['features'];

// ---------------------------------------------------------------------------
// 2. Boundaries
// ---------------------------------------------------------------------------

const allEdges: Edge[] = [];
const boundaries: Record<string, MultiPolygon> = {};
let repairedVertices = 0;
let rawPoints = 0;

for (const id of ids) {
  const polygons: LonLat[][][] = [];
  for (const feature of featuresOf(rawBounds, id)) {
    const rings = feature.geometry.coordinates as LonLat[][];
    if (rings.length !== 1) throw new Error(`${id}: expected one ring per polygon (no holes)`);
    rawPoints += rings[0].length;
    const { edges, repairedVertices: fixed } = ringToEdges(id, rings[0]);
    repairedVertices += fixed;
    allEdges.push(...edges);
    polygons.push([roundRing(fixWinding(edgesToRing(edges)))]);
  }
  boundaries[id] = { type: 'MultiPolygon', coordinates: polygons };
}

const { shared, cornerOnly } = findAdjacency(allEdges);
const adjacency: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, [] as string[]]));
for (const key of shared.keys()) {
  const [a, b] = key.split('-');
  adjacency[a].push(b);
  adjacency[b].push(a);
}
for (const id of ids) adjacency[id].sort();

// ---------------------------------------------------------------------------
// 3. Distances
// ---------------------------------------------------------------------------

const started = Date.now();
const touching = new Set([...shared.keys(), ...cornerOnly]);
const distances = distanceTable(
  ids.map((id) => boundaries[id]),
  (i, j) => touching.has(pairKey(ids[i], ids[j])),
);
const distanceSeconds = (Date.now() - started) / 1000;

// ---------------------------------------------------------------------------
// 4. Per-constellation facts
// ---------------------------------------------------------------------------

// Brightest star: join star magnitudes with the star-name list, which says
// which constellation each star belongs to (field "c").
const magnitudeById = new Map(rawStars.features.map((f) => [String(f.id), f.properties.mag]));
const brightest = new Map<string, { hip: string; mag: number }>();
for (const [hip, star] of Object.entries(rawStarNames)) {
  const mag = magnitudeById.get(hip);
  if (!star.c || mag === undefined) continue;
  const best = brightest.get(star.c);
  if (!best || mag < best.mag) brightest.set(star.c, { hip, mag });
}

/**
 * Best month to see a constellation = when it is highest in the sky at about
 * 9 pm. Something at RA 0h is highest at 9 pm around 6 November, and the sky
 * shifts by a full 24h of RA per year, so RA α (in degrees) is best about
 * α/360 of a year after that.
 */
function bestMonth(raDegrees: number): number {
  const ra = (raDegrees + 360) % 360;
  const date = new Date(Date.UTC(2001, 10, 6) + (ra / 360) * 365.25 * 86_400_000);
  return date.getUTCMonth() + 1;
}

/** Mostly north of the celestial equator, mostly south, or straddling it. */
function hemisphereOf(centroidDec: number): Hemisphere {
  if (centroidDec > 15) return 'northern';
  if (centroidDec < -15) return 'southern';
  return 'equatorial';
}

function fail(message: string): never {
  throw new Error(message);
}

const constellations: Constellation[] = ids.map((id) => {
  const info = featuresOf(rawInfo, id);
  const props = info[0].properties;
  const name = curated.NAME_OVERRIDES[id] ?? props.name;
  const english = curated.ENGLISH_OVERRIDES[id] ?? props.en;
  const shape = boundaries[id];
  const centroid = geoCentroid(shape) as LonLat;

  const star = brightest.get(id);
  if (!star) throw new Error(`${id}: no named star found`);
  const s = rawStarNames[star.hip];
  const letter = s.bayer || s.flam || s.desig;
  const genitive = curated.GENITIVE_OVERRIDES[id] ?? props.gen;
  const designation = letter ? `${letter} ${genitive}` : `HIP ${star.hip}`;

  // Accepted spellings. English names that are also another constellation's
  // or ambiguous were fixed in curated.ts; the matcher double-checks below.
  const spellings = [id, name, english, ...info.map((f) => f.properties.name), ...(curated.EXTRA_ALIASES[id] ?? [])];
  const aliases = [...new Set(spellings.map(normalizeName))].sort();

  return {
    id,
    name,
    english,
    genitive,
    tier: curated.tierOf(id),
    aliases,
    labels: info.map((f) => f.geometry.coordinates as [number, number]),
    centroid: [round(centroid[0], 2), round(centroid[1], 2)],
    area: round(geoArea(shape) * SQ_DEG_PER_STERADIAN, 1),
    brightestStar: { name: s.name, designation, magnitude: star.mag },
    hemisphere: hemisphereOf(centroid[1]),
    bestMonth: bestMonth(centroid[0]),
    story: STORIES[id] ?? fail(`${id}: no story in scripts/content/stories.ts`),
    origin: originOf(id),
    sizeRank: 0, // filled in below, once all areas are known
  };
});
[...constellations]
  .sort((a, b) => b.area - a.area)
  .forEach((c, i) => (c.sizeRank = i + 1));

// ---------------------------------------------------------------------------
// 5. Decoration: stick figures and bright stars
// ---------------------------------------------------------------------------

const lines: Record<string, MultiLineString> = {};
for (const id of ids) {
  const segments = featuresOf(rawLines, id).flatMap((f) => f.geometry.coordinates as LonLat[][]);
  lines[id] = { type: 'MultiLineString', coordinates: segments.map((seg) => roundRing(seg, 2)) };
}

const stars = rawStars.features
  .filter((f) => f.properties.mag <= curated.STAR_MAGNITUDE_LIMIT)
  .map((f) => {
    const [lon, lat] = f.geometry.coordinates;
    const bv = Number.parseFloat(f.properties.bv);
    return [round(lon, 2), round(lat, 2), f.properties.mag, Number.isFinite(bv) ? bv : 0.6] as [number, number, number, number];
  });

// ---------------------------------------------------------------------------
// 6. Asterisms
// ---------------------------------------------------------------------------

const allAliases = new Set(constellations.flatMap((c) => c.aliases));
const shapes = ids.map((id) => ({ id, feature: { type: 'Feature', properties: {}, geometry: boundaries[id] } as Feature<MultiPolygon> }));
const asterismMap = new Map<string, Asterism>();

function addAsterism(name: string, partOf: string[]) {
  const key = normalizeName(name);
  if (allAliases.has(key) || curated.ASTERISMS_TO_SKIP.includes(name)) return;
  const keys = [key, ...(key.startsWith('the') ? [key.slice(3)] : [])].filter((k) => !allAliases.has(k));
  const existing = asterismMap.get(key);
  if (existing) existing.partOf = [...new Set([...existing.partOf, ...partOf])].sort();
  else asterismMap.set(key, { name: name.replace(/^'(.*)'$/, '$1'), keys, partOf: [...new Set(partOf)].sort() });
}
for (const a of rawAsterisms.features) {
  if (a.properties.p >= 6) continue; // p = 6 are "guide lines" like "UMa-Vir", not real asterisms
  const points = a.geometry.coordinates.flat() as LonLat[];
  const partOf = points.map((p) => shapes.find((s) => geoContains(s.feature, p))?.id).filter((x): x is string => !!x);
  addAsterism(a.properties.n, partOf);
}
for (const extra of curated.EXTRA_ASTERISMS) addAsterism(extra.name, extra.partOf);
const asterisms = [...asterismMap.values()].sort((a, b) => a.name.localeCompare(b.name));

// ---------------------------------------------------------------------------
// 7. Daily schedules
// ---------------------------------------------------------------------------

const tiers = Object.fromEntries(constellations.map((c) => [c.id, c.tier]));
const globle = buildGlobleSchedule({
  launchDate: curated.LAUNCH_DATE,
  days: curated.SCHEDULE_DAYS,
  seed: curated.SCHEDULE_SEED,
  tiers,
  weekdayTiers: curated.WEEKDAY_TIERS,
  gentleStartDays: curated.GENTLE_START_DAYS,
});
const { schedule: travle, pairsByLength } = buildTravleSchedule({
  launchDate: curated.LAUNCH_DATE,
  days: curated.SCHEDULE_DAYS,
  seed: curated.SCHEDULE_SEED,
  adjacency,
  endpoints: constellations.filter((c) => c.tier !== 'obscure').map((c) => c.id),
  minBetween: curated.TRAVLE_MIN_BETWEEN,
  maxBetween: curated.TRAVLE_MAX_BETWEEN,
  weekdayLengths: curated.WEEKDAY_TRAVLE_LENGTH,
  gentleStartDays: curated.GENTLE_START_DAYS,
  gentleMaxBetween: curated.TRAVLE_GENTLE_MAX_BETWEEN,
});

// ---------------------------------------------------------------------------
// 8. Sanity checks, write, report
// ---------------------------------------------------------------------------

const totalArea = constellations.reduce((sum, c) => sum + c.area, 0);
const SPHERE = 4 * Math.PI * SQ_DEG_PER_STERADIAN; // 41 252.96 square degrees
if (Math.abs(totalArea - SPHERE) > 1) throw new Error(`Areas add up to ${totalArea}, not ${SPHERE}: winding is wrong`);
if (!isConnected(adjacency)) throw new Error('Adjacency graph is not connected');
createNameMatcher(constellations, asterisms); // throws if two constellations share an alias

const data: GameData = {
  formatVersion: 1,
  launchDate: curated.LAUNCH_DATE,
  credits: curated.CREDITS,
  constellations,
  boundaries,
  lines,
  stars,
  adjacency,
  cornerOnlyPairs: cornerOnly.map((k) => k.split('-') as [string, string]),
  distances,
  asterisms,
  globle,
  travle,
};

mkdirSync(dirname(OUT), { recursive: true });
const json = JSON.stringify(data);
writeFileSync(OUT, json);

// The d3-celestial licence (BSD-3-Clause) asks that its notice ships with
// anything made from the data, so it goes into the site too.
const LICENSE_OUT = join(ROOT, 'public', 'licenses', 'd3-celestial.txt');
mkdirSync(dirname(LICENSE_OUT), { recursive: true });
copyFileSync(join(RAW, 'LICENSE-d3-celestial'), LICENSE_OUT);

const boundaryPoints = Object.values(boundaries).reduce((n, mp) => n + mp.coordinates.flat(2).length, 0);
const maxDistance = Math.max(...distances.flat());
const count = (tier: string) => constellations.filter((c) => c.tier === tier).length;
console.log(`✔ wrote ${OUT} (${(json.length / 1024).toFixed(0)} KB)
  constellations:    ${ids.length} (famous ${count('famous')}, medium ${count('medium')}, obscure ${count('obscure')})
  boundary points:   ${rawPoints} raw → ${boundaryPoints} densified; ${repairedVertices} off-grid vertices repaired
  total area:        ${totalArea.toFixed(1)} sq deg (sphere = ${SPHERE.toFixed(1)})
  neighbour pairs:   ${shared.size}
  corner-only pairs: ${cornerOnly.length} → ${cornerOnly.join(', ')}
  distances:         max ${maxDistance}° (computed in ${distanceSeconds.toFixed(1)} s)
  stars:             ${stars.length} brighter than mag ${curated.STAR_MAGNITUDE_LIMIT}
  asterisms:         ${asterisms.length}
  schedule:          ${globle.length} days from ${curated.LAUNCH_DATE}
  travle pairs:      ${[...pairsByLength].sort().map(([k, v]) => `${k} between: ${v}`).join(', ')}`);
