/**
 * Checks that the boundaries are drawn correctly: the right way round, with
 * no gaps or overlaps, and densified so d3's great-circle arcs don't bulge.
 */

import { geoArea, geoContains, geoInterpolate } from 'd3-geo';
import type { Feature, MultiPolygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { j2000ToB1875, type LonLat } from '../scripts/lib/precession.ts';
import { data, ids } from './helpers.ts';

const SPHERE = 4 * Math.PI * (180 / Math.PI) ** 2;
const feature = (id: string): Feature<MultiPolygon> => ({ type: 'Feature', properties: {}, geometry: data.boundaries[id] });

describe('boundaries', () => {
  it('each covers less than half the sky (i.e. rings wound the way d3 expects)', () => {
    for (const id of ids) expect(geoArea(feature(id)), id).toBeLessThan(2 * Math.PI);
  });

  it('add up to exactly the whole sky', () => {
    const total = ids.reduce((sum, id) => sum + geoArea(feature(id)), 0) * (180 / Math.PI) ** 2;
    expect(total).toBeCloseTo(SPHERE, 0);
  });

  it('tile the sky: every point on a grid is inside exactly one constellation', () => {
    // A 5° grid, offset a little so points don't sit exactly on border lines.
    const features = ids.map((id) => [id, feature(id)] as const);
    for (let lat = -87.3; lat < 90; lat += 5) {
      for (let lon = -178.7; lon < 180; lon += 5) {
        const inside = features.filter(([, f]) => geoContains(f, [lon, lat])).map(([id]) => id);
        expect(inside, `[${lon}, ${lat}]`).toHaveLength(1);
      }
    }
  });

  it('put famous stars in the right constellation', () => {
    const at = (p: LonLat) => ids.find((id) => geoContains(feature(id), p));
    expect(at([88.79, 7.41])).toBe('Ori'); // Betelgeuse
    expect(at([101.29, -16.72])).toBe('CMa'); // Sirius
    expect(at([37.95, 89.26])).toBe('UMi'); // Polaris
    expect(at([279.23, 38.78])).toBe('Lyr'); // Vega (RA > 180° works too)
  });

  it('are densified: every east–west edge follows its 1875 declination line within 0.01°', () => {
    let checked = 0;
    let worst = 0;
    for (const id of ids) {
      for (const polygon of data.boundaries[id].coordinates) {
        const ring = polygon[0] as LonLat[];
        for (let i = 1; i < ring.length; i++) {
          const a = j2000ToB1875(ring[i - 1]), b = j2000ToB1875(ring[i]);
          if (Math.abs(a[1] - b[1]) > 0.005) continue; // not an east–west (constant-dec) edge
          // d3 draws this segment as a great-circle arc: does its midpoint stay on the line?
          const mid = j2000ToB1875(geoInterpolate(ring[i - 1], ring[i])(0.5) as LonLat);
          worst = Math.max(worst, Math.abs(mid[1] - (a[1] + b[1]) / 2));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(worst).toBeLessThan(0.01);
  });
});
