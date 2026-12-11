import { describe, expect, it } from 'vitest';
import { isConnected } from '../src/lib/graph.ts';
import { data, ids } from './helpers.ts';

describe('adjacency', () => {
  it("Orion's neighbours are exactly Taurus, Gemini, Monoceros, Lepus and Eridanus", () => {
    expect(data.adjacency.Ori).toEqual(['Eri', 'Gem', 'Lep', 'Mon', 'Tau']);
  });

  it('every constellation has at least one neighbour', () => {
    for (const id of ids) expect(data.adjacency[id].length, id).toBeGreaterThan(0);
  });

  it('is symmetric: if A borders B then B borders A', () => {
    for (const a of ids) for (const b of data.adjacency[a]) expect(data.adjacency[b], `${b} → ${a}`).toContain(a);
  });

  it('has no self-loops (the two halves of Serpens do not touch each other)', () => {
    for (const id of ids) expect(data.adjacency[id]).not.toContain(id);
  });

  it('is connected: every constellation can be reached from every other', () => {
    expect(isConnected(data.adjacency)).toBe(true);
  });

  it('has 255 neighbour pairs, matching d3-celestial’s own borders file', () => {
    const pairs = ids.reduce((n, id) => n + data.adjacency[id].length, 0) / 2;
    expect(pairs).toBe(255);
  });

  it('does not count corner-only contacts as neighbours', () => {
    expect(data.cornerOnlyPairs).toHaveLength(8);
    for (const [a, b] of data.cornerOnlyPairs) expect(data.adjacency[a]).not.toContain(b);
  });

  it('includes some well-known neighbours', () => {
    expect(data.adjacency.Cru).toEqual(['Cen', 'Mus']); // Crux is surrounded by Centaurus and Musca
    expect(data.adjacency.Ser).toEqual(expect.arrayContaining(['Oph', 'Aql', 'Her', 'Boo'])); // both halves
  });
});
