/**
 * Graph helpers for the adjacency network ("which constellations share a
 * border"). Used by Sky Travle at runtime and by the build script when it
 * picks Travle puzzles.
 *
 * The graph is small (88 nodes, 255 edges), so plain breadth-first search
 * (BFS) is plenty fast: no need for anything fancier.
 */

import type { ConstellationId } from './types.ts';

export type Adjacency = Record<ConstellationId, ConstellationId[]>;

/**
 * Number of border-crossings from `start` to every constellation.
 * Neighbours of start are at 1, their neighbours at 2, and so on.
 */
export function hopsFrom(adjacency: Adjacency, start: ConstellationId): Map<ConstellationId, number> {
  const hops = new Map<ConstellationId, number>([[start, 0]]);
  const queue: ConstellationId[] = [start];
  // BFS visits nodes in order of distance, so the first time we reach a node
  // is along a shortest route.
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const next of adjacency[node] ?? []) {
      if (!hops.has(next)) {
        hops.set(next, hops.get(node)! + 1);
        queue.push(next);
      }
    }
  }
  return hops;
}

/**
 * How many constellations lie strictly between start and end on the
 * shortest route. Neighbours → 0. Same constellation → −1 (no route needed).
 */
export function shortestIntermediates(
  adjacency: Adjacency,
  start: ConstellationId,
  end: ConstellationId,
): number {
  const hops = hopsFrom(adjacency, start).get(end);
  if (hops === undefined) throw new Error(`No route from ${start} to ${end}`);
  return hops - 1;
}

/**
 * Every constellation that lies on at least one shortest route from start to
 * end (excluding start and end themselves). These are the "green" guesses in
 * Sky Travle.
 *
 * Trick: a node v is on a shortest route exactly when
 *   hops(start → v) + hops(v → end) = hops(start → end).
 */
export function onShortestPaths(
  adjacency: Adjacency,
  start: ConstellationId,
  end: ConstellationId,
): Set<ConstellationId> {
  const fromStart = hopsFrom(adjacency, start);
  const fromEnd = hopsFrom(adjacency, end);
  const total = fromStart.get(end);
  const result = new Set<ConstellationId>();
  if (total === undefined) return result;
  for (const [node, a] of fromStart) {
    const b = fromEnd.get(node);
    if (node !== start && node !== end && b !== undefined && a + b === total) result.add(node);
  }
  return result;
}

/**
 * Does `chosen` (plus start and end) contain a connected chain from start to
 * end? This is the Sky Travle win condition. Extra, unused guesses are fine.
 */
export function chainConnects(
  adjacency: Adjacency,
  start: ConstellationId,
  end: ConstellationId,
  chosen: Iterable<ConstellationId>,
): boolean {
  const allowed = new Set([start, end, ...chosen]);
  // BFS from start, but only walking through allowed constellations.
  const restricted: Adjacency = {};
  for (const id of allowed) restricted[id] = (adjacency[id] ?? []).filter((n) => allowed.has(n));
  return hopsFrom(restricted, start).has(end);
}

/** True if every constellation can be reached from every other one. */
export function isConnected(adjacency: Adjacency): boolean {
  const ids = Object.keys(adjacency);
  if (ids.length === 0) return true;
  return hopsFrom(adjacency, ids[0]).size === ids.length;
}

/**
 * One shortest route from start to end, including both ends, e.g.
 * ['Ori', 'Mon', 'CMi']. Used to show a solution after a lost Travle game.
 * BFS again, but remembering where we came from so we can walk back.
 */
export function shortestPath(adjacency: Adjacency, start: ConstellationId, end: ConstellationId): ConstellationId[] {
  const cameFrom = new Map<ConstellationId, ConstellationId | null>([[start, null]]);
  const queue: ConstellationId[] = [start];
  for (let i = 0; i < queue.length && !cameFrom.has(end); i++) {
    for (const next of [...(adjacency[queue[i]] ?? [])].sort()) {
      if (!cameFrom.has(next)) {
        cameFrom.set(next, queue[i]);
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(end)) throw new Error(`No route from ${start} to ${end}`);
  const path: ConstellationId[] = [];
  for (let node: ConstellationId | null = end; node !== null; node = cameFrom.get(node)!) path.unshift(node);
  return path;
}
