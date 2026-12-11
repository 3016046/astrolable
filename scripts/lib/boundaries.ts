/**
 * Cleaning up the raw constellation boundaries.
 *
 * Every IAU border is a piece of one of two kinds of line, measured in 1875
 * coordinates (see precession.ts):
 *   - "dec" edge: constant declination, i.e. running east–west. On the sphere
 *     this is a SMALL circle (like a line of latitude), except at the equator.
 *   - "ra" edge: constant right ascension, running north–south. This is half
 *     of a GREAT circle (like a line of longitude).
 *
 * d3-geo connects consecutive points with great-circle arcs. That's right
 * for "ra" edges but wrong for long "dec" edges, which then bulge towards the
 * pole (by up to ~2° in the raw data). The fix is to add points along each
 * dec edge until the great-circle arcs between them hug the small circle.
 */

import { geoArea } from 'd3-geo';
import type { Polygon } from 'geojson';
import { b1875ToJ2000, j2000ToB1875, type LonLat } from './precession.ts';

/** Two values closer than this (degrees) count as equal. The raw data has 4 decimals. */
export const TOLERANCE = 0.003;

/** Max error we accept between the drawn edge and the true small circle (degrees). */
const MAX_BULGE = 0.005;
/** Never leave a gap longer than this between points (degrees of arc). */
const MAX_STEP = 2;

export type EdgeKind = 'dec' | 'ra';

/** One straight-on-the-grid border edge, in B1875 coordinates. */
export interface Edge {
  owner: string;
  kind: EdgeKind;
  from: LonLat;
  to: LonLat;
  /** Signed RA change from `from` to `to`, taking the short way round (or the repaired way). */
  dRa: number;
}

/** Shortest signed difference b − a between two angles, in −180…180. */
export function wrap180(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

function classify(a: LonLat, b: LonLat): EdgeKind | 'off-grid' {
  if (Math.abs(b[1] - a[1]) < TOLERANCE) return 'dec';
  if (Math.abs(wrap180(b[0] - a[0])) < TOLERANCE) return 'ra';
  return 'off-grid';
}

export interface RingResult {
  edges: Edge[];
  /** How many off-grid vertices we removed (see repair below). */
  repairedVertices: number;
}

/**
 * Convert one raw J2000 ring to B1875 grid edges.
 *
 * Repair: in the raw data, the Ursa Minor / Cepheus border near +88° has 3
 * extra points that sit up to 0.45° off the 1875 line. They turn one "dec"
 * edge into a chain of off-grid edges. When we meet such a chain and it
 * starts and ends at the same declination, we replace it by a single dec
 * edge. Any other off-grid edge is a surprise, so we stop the build.
 */
export function ringToEdges(owner: string, ringJ2000: LonLat[]): RingResult {
  // Work on an open ring (drop the repeated closing point) in B1875.
  const pts = ringJ2000.slice(0, -1).map(j2000ToB1875);
  const n = pts.length;
  const kindOf = (i: number) => classify(pts[i], pts[(i + 1) % n]);

  // Rotate the ring so it doesn't start in the middle of an off-grid chain.
  let start = 0;
  while (kindOf((start + n - 1) % n) === 'off-grid') {
    start++;
    if (start === n) throw new Error(`${owner}: every edge is off-grid`);
  }

  const edges: Edge[] = [];
  let repairedVertices = 0;
  let i = 0;
  while (i < n) {
    const a = (start + i) % n;
    const kind = kindOf(a);
    if (kind !== 'off-grid') {
      const b = (a + 1) % n;
      const dRa = wrap180(pts[b][0] - pts[a][0]);
      if (kind === 'ra' && Math.abs(dRa) > 90) {
        throw new Error(`${owner}: meridian edge crossing a pole is not supported`);
      }
      edges.push({ owner, kind, from: pts[a], to: pts[b], dRa });
      i++;
      continue;
    }
    // Walk to the end of the off-grid chain, summing the RA we travel.
    let j = i;
    let dRa = 0;
    while (j < n && kindOf((start + j) % n) === 'off-grid') {
      const p = (start + j) % n;
      dRa += wrap180(pts[(p + 1) % n][0] - pts[p][0]);
      j++;
    }
    const b = (start + j) % n;
    if (Math.abs(pts[b][1] - pts[a][1]) >= TOLERANCE) {
      throw new Error(`${owner}: off-grid edges near ${pts[a]} that can't be repaired`);
    }
    edges.push({ owner, kind: 'dec', from: pts[a], to: pts[b], dRa });
    repairedVertices += j - i - 1;
    i = j;
  }
  return { edges, repairedVertices };
}

/**
 * Turn grid edges back into a J2000 ring, adding points along dec edges.
 *
 * How many points? A short chord of length s on a small circle at
 * declination δ strays from the great circle through its ends by about
 * s² · tan|δ| / 8 (in radians). We choose s so that stays under MAX_BULGE.
 */
export function edgesToRing(edges: Edge[]): LonLat[] {
  const out: LonLat[] = [];
  for (const e of edges) {
    out.push(b1875ToJ2000(e.from));
    if (e.kind !== 'dec') continue;
    const dec = (e.from[1] + e.to[1]) / 2;
    const arcLength = Math.abs(e.dRa) * Math.cos(dec * (Math.PI / 180)); // degrees along the circle
    const tan = Math.abs(Math.tan(dec * (Math.PI / 180)));
    const maxChord = tan < 1e-9 ? MAX_STEP : Math.min(MAX_STEP, Math.sqrt((8 * MAX_BULGE * 180) / (Math.PI * tan)));
    const steps = Math.ceil(arcLength / maxChord);
    for (let k = 1; k < steps; k++) {
      const f = k / steps;
      // Interpolate dec too, so both rounded endpoints are hit exactly.
      out.push(b1875ToJ2000([e.from[0] + e.dRa * f, e.from[1] + (e.to[1] - e.from[1]) * f]));
    }
  }
  out.push(out[0]); // close the ring
  return out;
}

/**
 * d3-geo decides which side of a ring is "inside" from the direction the ring
 * is drawn in (clockwise = the small side). About a third of the raw rings go
 * the other way, so d3 would fill the whole sky except that constellation.
 * If a polygon covers more than half the sphere, it's backwards: flip it.
 */
export function fixWinding(ring: LonLat[]): LonLat[] {
  const polygon: Polygon = { type: 'Polygon', coordinates: [ring] };
  return geoArea(polygon) > 2 * Math.PI ? [...ring].reverse() : ring;
}

/** Round coordinates to save space in the JSON (3 decimals ≈ 4 arcseconds). */
export function roundRing(ring: LonLat[], decimals = 3): LonLat[] {
  const f = 10 ** decimals;
  return ring.map(([x, y]) => [Math.round(x * f) / f, Math.round(y * f) / f]);
}

// ---------------------------------------------------------------------------
// Adjacency
// ---------------------------------------------------------------------------

export interface AdjacencyResult {
  /** "And-Lac" → length of shared border in degrees. Keys are sorted pairs. */
  shared: Map<string, number>;
  /** Pairs that touch at a point but share no border. */
  cornerOnly: string[];
}

export const pairKey = (a: string, b: string) => [a, b].sort().join('-');

/**
 * Two constellations are neighbours if some edge of one and some edge of the
 * other lie on the same grid line and overlap by a positive length. Because
 * we work in B1875, "same line" is simply "same dec" or "same RA".
 */
export function findAdjacency(edges: Edge[]): AdjacencyResult {
  const shared = new Map<string, number>();
  const decEdges = edges.filter((e) => e.kind === 'dec');
  const raEdges = edges.filter((e) => e.kind === 'ra');

  for (let i = 0; i < decEdges.length; i++) {
    for (let j = i + 1; j < decEdges.length; j++) {
      const e = decEdges[i], g = decEdges[j];
      if (e.owner === g.owner || Math.abs(e.from[1] - g.from[1]) >= TOLERANCE) continue;
      const overlap = raOverlap(e, g);
      if (overlap > TOLERANCE) {
        const k = pairKey(e.owner, g.owner);
        const len = overlap * Math.cos(e.from[1] * (Math.PI / 180));
        shared.set(k, (shared.get(k) ?? 0) + len);
      }
    }
  }
  for (let i = 0; i < raEdges.length; i++) {
    for (let j = i + 1; j < raEdges.length; j++) {
      const e = raEdges[i], g = raEdges[j];
      if (e.owner === g.owner || Math.abs(wrap180(e.from[0] - g.from[0])) >= TOLERANCE) continue;
      const overlap = Math.min(hiDec(e), hiDec(g)) - Math.max(loDec(e), loDec(g));
      if (overlap > TOLERANCE) {
        const k = pairKey(e.owner, g.owner);
        shared.set(k, (shared.get(k) ?? 0) + overlap);
      }
    }
  }

  // Corner contacts: a vertex of one constellation lying on another's border.
  const touching = new Set<string>();
  for (const e of edges) {
    for (const g of edges) {
      if (e.owner !== g.owner && pointOnEdge(e.from, g)) touching.add(pairKey(e.owner, g.owner));
    }
  }
  const cornerOnly = [...touching].filter((k) => !shared.has(k)).sort();
  return { shared, cornerOnly };
}

const loDec = (e: Edge) => Math.min(e.from[1], e.to[1]);
const hiDec = (e: Edge) => Math.max(e.from[1], e.to[1]);

/** RA interval of a dec edge as [lo, hi] with hi > lo (hi may exceed 360). */
function raInterval(e: Edge): [number, number] {
  return e.dRa >= 0 ? [e.from[0], e.from[0] + e.dRa] : [e.from[0] + e.dRa, e.from[0]];
}

/** Overlap in RA of two dec edges, trying ±360° so intervals across RA 0 still line up. */
function raOverlap(e: Edge, g: Edge): number {
  const [a0, a1] = raInterval(e);
  const [b0, b1] = raInterval(g);
  let best = 0;
  for (const shift of [-360, 0, 360]) {
    best = Math.max(best, Math.min(a1, b1 + shift) - Math.max(a0, b0 + shift));
  }
  return best;
}

function pointOnEdge(p: LonLat, e: Edge): boolean {
  if (e.kind === 'dec') {
    if (Math.abs(p[1] - e.from[1]) >= TOLERANCE) return false;
    const [lo, hi] = raInterval(e);
    return [-360, 0, 360].some((s) => p[0] + s >= lo - TOLERANCE && p[0] + s <= hi + TOLERANCE);
  }
  if (Math.abs(wrap180(p[0] - e.from[0])) >= TOLERANCE) return false;
  return p[1] >= loDec(e) - TOLERANCE && p[1] <= hiDec(e) + TOLERANCE;
}
