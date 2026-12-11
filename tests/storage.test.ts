import { describe, expect, it } from 'vitest';
import { SaveStore, type StorageLike } from '../src/lib/storage.ts';

/** A fake localStorage backed by a Map. */
function fakeStorage(initial: Record<string, string> = {}): StorageLike & { map: Map<string, string> } {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const game = { date: '2027-01-03', target: 'Ori', guesses: ['Lyr', 'Ori'], won: true };

describe('SaveStore', () => {
  it('starts empty and saves changes', () => {
    const storage = fakeStorage();
    const store = new SaveStore(storage);
    expect(store.data.globle).toEqual({});
    store.update((d) => (d.globle[3] = game));
    expect(new SaveStore(storage).data.globle[3]).toEqual(game); // a fresh load sees it
  });

  it('survives localStorage throwing when it is accessed (blocked storage)', () => {
    const store = new SaveStore(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(store.persistent).toBe(false);
    store.update((d) => (d.globle[1] = game)); // no crash, kept in memory
    expect(store.data.globle[1]).toEqual(game);
  });

  it('survives getItem and setItem throwing (e.g. storage full)', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('nope');
      },
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    const store = new SaveStore(broken);
    store.update((d) => (d.seenHelp = true));
    expect(store.data.seenHelp).toBe(true);
    expect(store.persistent).toBe(false);
  });

  it('ignores junk, old versions and malformed games', () => {
    expect(new SaveStore(fakeStorage({ 'astrolable:save': '{not json' })).data.globle).toEqual({});
    expect(new SaveStore(fakeStorage({ 'astrolable:save': '{"version":0,"globle":{"1":{}}}' })).data.globle).toEqual({});
    const mixed = JSON.stringify({
      version: 1,
      globle: { 2: game, x: game, 3: { target: 5 }, 4: { ...game, guesses: [1, 2] } },
    });
    expect(Object.keys(new SaveStore(fakeStorage({ 'astrolable:save': mixed })).data.globle)).toEqual(['2']);
  });

  it('reads Retle saves from before hints existed as 0 hints', () => {
    const retle = { date: '2026-12-11', start: 'Her', end: 'Ori', shortest: 4, guesses: ['Aql'], won: false };
    const old = JSON.stringify({ version: 1, travle: { 1: retle } });
    expect(new SaveStore(fakeStorage({ 'astrolable:save': old })).data.travle[1].hints).toBe(0);
    const withHints = JSON.stringify({ version: 1, travle: { 1: { ...retle, hints: 2 } } });
    expect(new SaveStore(fakeStorage({ 'astrolable:save': withHints })).data.travle[1].hints).toBe(2);
  });
});
