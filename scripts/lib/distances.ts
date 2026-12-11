/**
 * The 88×88 table of distances between constellation boundaries.
 *
 * Distance between two constellations = the smallest angle (in degrees)
 * between any point on one's border and any point on the other's. Because the
 * constellations tile the sky without overlapping, that's also the gap you'd
 * have to cross to get from one to the other.
 *
 * Method: put points along every border at most SPACING degrees apart, turn
 * them into 3-D unit vectors, and for each pair of constellations find the
 * closest pair of points. For unit vectors, the angle is acos(dot product),
 * and a bigger dot product means closer, so we just look for the biggest dot.
 * The result can overestimate by at most SPACING / 2.
 *
 * It's brute force (hundreds of millions of dot products), but it runs once at
 * build time and takes a few seconds.
 */

import { geoInterpolate, geoDistance } from 'd3-geo';
import type { MultiPolygon } from 'geojson';
import { toVector, type LonLat } from './precession.ts';

const SPACING = 0.2; // degrees

/** Points along all of a constellation's borders, packed as x,y,z,x,y,z,… */
function samplePoints(shape: MultiPolygon): Float64Array {
  const out: number[] = [];
  for (const polygon of shape.coordinates) {
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1] as LonLat, b = ring[i] as LonLat;
        const steps = Math.max(1, Math.ceil((geoDistance(a, b) * 180) / Math.PI / SPACING));
        const along = geoInterpolate(a, b); // follows the great circle, like d3 draws it
        for (let k = 0; k < steps; k++) out.push(...toVector(along(k / steps) as LonLat));
      }
    }
  }
  return Float64Array.from(out);
}

function minAngle(a: Float64Array, b: Float64Array): number {
  let bestDot = -1;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    for (let j = 0; j < b.length; j += 3) {
      const dot = x * b[j] + y * b[j + 1] + z * b[j + 2];
      if (dot > bestDot) bestDot = dot;
    }
  }
  return (Math.acos(Math.min(1, bestDot)) * 180) / Math.PI;
}

/**
 * @param shapes boundaries in the same order as the table rows
 * @param isTouching pairs (by index) known to touch; they get exactly 0
 */
export function distanceTable(shapes: MultiPolygon[], isTouching: (i: number, j: number) => boolean): number[][] {
  const points = shapes.map(samplePoints);
  const n = shapes.length;
  const table = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = isTouching(i, j) ? 0 : Math.round(minAngle(points[i], points[j]) * 10) / 10;
      table[i][j] = table[j][i] = d;
    }
  }
  return table;
}
