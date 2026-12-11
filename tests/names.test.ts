import { describe, expect, it } from 'vitest';
import { createNameMatcher, editDistance, normalizeName } from '../src/lib/names.ts';
import { data } from './helpers.ts';

const matcher = createNameMatcher(data.constellations, data.asterisms);
const idFor = (text: string) => {
  const r = matcher.match(text);
  return r.kind === 'constellation' ? r.id : r.kind;
};

describe('normalizeName', () => {
  it('lowercases and strips accents, spaces and punctuation', () => {
    expect(normalizeName('Boötes')).toBe('bootes');
    expect(normalizeName("  Berenice's Hair ")).toBe('bereniceshair');
  });
});

describe('editDistance', () => {
  it('counts swaps of neighbouring letters as one edit', () => {
    expect(editDistance('oiron', 'orion')).toBe(1);
    expect(editDistance('orion', 'orion')).toBe(0);
    expect(editDistance('lyra', 'lynx')).toBe(2);
  });
});

describe('name matching', () => {
  it('accepts "uma", "Ursa major" and "UMa" as Ursa Major', () => {
    expect(idFor('uma')).toBe('UMa');
    expect(idFor('Ursa major')).toBe('UMa');
    expect(idFor('UMa')).toBe('UMa');
  });

  it('accepts full names, abbreviations and English names in any case', () => {
    expect(idFor('ORION')).toBe('Ori');
    expect(idFor('cma')).toBe('CMa');
    expect(idFor('CMi')).toBe('CMi');
    expect(idFor('Great Bear')).toBe('UMa');
    expect(idFor('Southern Cross')).toBe('Cru');
  });

  it('uses the IAU name Corona Australis but still accepts the older "Austrina"', () => {
    expect(data.constellations.find((c) => c.id === 'CrA')!.name).toBe('Corona Australis');
    expect(idFor('Corona Australis')).toBe('CrA');
    expect(idFor('Corona Austrina')).toBe('CrA');
  });

  it('accepts missing accents', () => {
    expect(idFor('Bootes')).toBe('Boo');
    expect(idFor('Boötes')).toBe('Boo');
  });

  it('treats Serpens as one constellation under either half’s name', () => {
    expect(idFor('Serpens')).toBe('Ser');
    expect(idFor('Serpens Caput')).toBe('Ser');
    expect(idFor('serpens cauda')).toBe('Ser');
  });

  it('forgives small typos in longer names', () => {
    expect(idFor('Orien')).toBe('Ori');
    expect(idFor('Sagitarius')).toBe('Sgr');
    expect(idFor('Cassiopia')).toBe('Cas');
    expect(idFor('Ophiucus')).toBe('Oph');
  });

  it('does not fuzzy-match abbreviations or very short words', () => {
    expect(idFor('Umx')).toBe('unknown');
    expect(idFor('Lio')).toBe('unknown');
  });

  it('rejects asterisms like the Big Dipper, with a hint about where they are', () => {
    const r = matcher.match('Big Dipper');
    expect(r.kind).toBe('asterism');
    if (r.kind === 'asterism') expect(r.asterism.partOf).toContain('UMa');
    expect(idFor('Little Dipper')).toBe('asterism');
    expect(idFor('Summer Triangle')).toBe('asterism');
    expect(idFor('Plough')).toBe('asterism');
    expect(idFor('Sickle')).toBe('asterism'); // "The Sickle" without "the"
  });

  it('rejects things that are not constellations', () => {
    for (const text of ['Pluto', 'Milky Way', 'Andromeda Galaxy', 'Sun', 'hello', '', '   ', 'xyz'])
      expect(idFor(text), text).toBe('unknown');
  });

  it('gives every constellation a unique set of aliases', () => {
    // createNameMatcher throws on a clash; reaching here means none.
    expect(data.constellations.every((c) => c.aliases.includes(normalizeName(c.id)))).toBe(true);
  });
});

describe('autocomplete', () => {
  it('suggests names starting with what was typed first', () => {
    expect(matcher.suggest('can').map((c) => c.id)).toEqual(expect.arrayContaining(['Cnc', 'CVn', 'CMa', 'CMi']));
    expect(matcher.suggest('urs').map((c) => c.id).sort()).toEqual(['UMa', 'UMi']);
  });

  it('returns nothing for empty input', () => {
    expect(matcher.suggest('')).toEqual([]);
  });
});

describe('constellation facts', () => {
  it('names brightest stars with the correct Latin genitive', () => {
    const fact = (id: string) => data.constellations.find((c) => c.id === id)!.brightestStar;
    expect(fact('Ori')).toMatchObject({ name: 'Rigel', designation: 'β Orionis' });
    expect(fact('CMa')).toMatchObject({ name: 'Sirius', designation: 'α Canis Majoris' });
    expect(fact('Cru').designation).toBe('α1 Crucis'); // d3-celestial says "Crux"
  });
});

describe('learn-more facts', () => {
  it('has a story and an origin for every constellation', () => {
    for (const c of data.constellations) {
      expect(c.story.length, c.id).toBeGreaterThan(20);
      expect(c.origin, c.id).not.toBe('');
    }
  });

  it('ranks Hydra as the largest and Crux as the smallest', () => {
    const byRank = [...data.constellations].sort((a, b) => a.sizeRank - b.sizeRank);
    expect(byRank[0].id).toBe('Hya');
    expect(byRank[87].id).toBe('Cru');
  });
});
