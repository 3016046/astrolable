import { geoDistance, geoInterpolate } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { data, distance, ids } from './helpers.ts';

describe('distances', () => {
  it('is an 88×88 table with zeros on the diagonal', () => {
    expect(data.distances).toHaveLength(88);
    for (let i = 0; i < 88; i++) {
      expect(data.distances[i]).toHaveLength(88);
      expect(data.distances[i][i]).toBe(0);
    }
  });

  it('is symmetric', () => {
    for (let i = 0; i < 88; i++) for (let j = 0; j < 88; j++) expect(data.distances[i][j]).toBe(data.distances[j][i]);
  });

  it('gives 0 for neighbours and for corner-only contacts', () => {
    for (const a of ids) for (const b of data.adjacency[a]) expect(distance(a, b)).toBe(0);
    for (const [a, b] of data.cornerOnlyPairs) expect(distance(a, b)).toBe(0);
  });

  it('gives more than 0 for every pair that does not touch', () => {
    const corner = new Set(data.cornerOnlyPairs.map((p) => p.join('-')));
    for (const a of ids) {
      for (const b of ids) {
        if (a === b || data.adjacency[a].includes(b) || corner.has(`${a}-${b}`) || corner.has(`${b}-${a}`)) continue;
        expect(distance(a, b), `${a}–${b}`).toBeGreaterThan(0);
      }
    }
  });

  it('puts Ursa Minor and Octans (near opposite poles) far apart', () => {
    // The spec guessed "150°+", but UMi reaches down to +65° and Octans up to
    // about −75°, so the real gap is ~143°.
    expect(distance('UMi', 'Oct')).toBeGreaterThan(135);
    expect(distance('UMi', 'Oct')).toBeLessThan(150);
  });

  it('has Leo Minor – Piscis Austrinus as the most distant pair (~154°)', () => {
    const max = Math.max(...data.distances.flat());
    expect(distance('LMi', 'PsA')).toBe(max);
    expect(max).toBeGreaterThan(150);
    expect(max).toBeLessThan(180);
  });

  it('agrees with an independent, finer calculation for a few pairs', () => {
    // Recompute with d3's own geoDistance and 4× finer sampling (0.05°).
    const sample = (id: string): [number, number][] =>
      data.boundaries[id].coordinates.flatMap((polygon) => {
        const ring = polygon[0] as [number, number][];
        return ring.slice(1).flatMap((b, i) => {
          const a = ring[i];
          const steps = Math.max(1, Math.ceil((geoDistance(a, b) * 180) / Math.PI / 0.05));
          const along = geoInterpolate(a, b);
          return Array.from({ length: steps }, (_, k) => along(k / steps) as [number, number]);
        });
      });
    for (const [a, b] of [['Ori', 'CMi'], ['UMi', 'Oct'], ['Cru', 'Sco'], ['Ser', 'Leo']]) {
      const pa = sample(a), pb = sample(b);
      let best = Infinity;
      for (const p of pa) for (const q of pb) best = Math.min(best, geoDistance(p, q));
      expect(distance(a, b), `${a}–${b}`).toBeCloseTo((best * 180) / Math.PI, 0); // within 0.5°
      expect(Math.abs(distance(a, b) - (best * 180) / Math.PI), `${a}–${b}`).toBeLessThan(0.15);
    }
    // Millions of point pairs: a few seconds on a laptop, but much slower on
    // GitHub's build machines, so allow up to a minute instead of the default 5 s.
  }, 60_000);
});
