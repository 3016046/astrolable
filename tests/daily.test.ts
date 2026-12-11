import { describe, expect, it } from 'vitest';
import { daysBetween, globleForDate, localIsoDate, travleForDate } from '../src/lib/daily.ts';
import { chainConnects, onShortestPaths, shortestIntermediates } from '../src/lib/graph.ts';
import { data, ids } from './helpers.ts';

/** A local-time date (what the player's clock says). */
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const [ly, lm, ld] = data.launchDate.split('-').map(Number);

describe('daysBetween', () => {
  it('counts calendar days, ignoring the time of day', () => {
    expect(daysBetween('2027-01-01', local(2027, 1, 1, 0))).toBe(0);
    expect(daysBetween('2027-01-01', local(2027, 1, 1, 23))).toBe(0);
    expect(daysBetween('2027-01-01', local(2027, 1, 2, 0))).toBe(1);
    expect(daysBetween('2027-01-01', local(2028, 1, 1))).toBe(365);
  });

  it('is not thrown off by daylight-saving changes', () => {
    // Whatever time zone the tests run in, each day in March–April and
    // October–November adds exactly one.
    for (const month of [3, 10]) {
      const first = daysBetween('2027-01-01', local(2027, month, 1));
      for (let d = 1; d <= 60; d++) expect(daysBetween('2027-01-01', local(2027, month, 1 + d))).toBe(first + d);
    }
  });

  it('formats local dates as YYYY-MM-DD', () => {
    expect(localIsoDate(local(2027, 3, 9))).toBe('2027-03-09');
  });
});

describe('daily Sky Globle', () => {
  it('gives the same answer for the same date, whatever the time', () => {
    const morning = globleForDate(data, local(2027, 5, 17, 0));
    const evening = globleForDate(data, local(2027, 5, 17, 23));
    expect(evening).toEqual(morning);
  });

  it('numbers puzzles from 1 on launch day and changes at midnight', () => {
    expect(globleForDate(data, local(ly, lm, ld)).number).toBe(1);
    expect(globleForDate(data, local(ly, lm, ld + 1, 0)).number).toBe(2);
  });

  it('serves puzzle #1 before launch instead of crashing', () => {
    expect(globleForDate(data, local(2020, 1, 1)).number).toBe(1);
  });

  it('only schedules real constellations', () => {
    for (const p of data.globle) expect(ids).toContain(p.target);
  });

  it('never repeats a constellation on consecutive days', () => {
    for (let i = 1; i < data.globle.length; i++) expect(data.globle[i].target).not.toBe(data.globle[i - 1].target);
  });

  it('serves only famous constellations on Mondays and none obscure in the first 4 weeks', () => {
    const tier = new Map(data.constellations.map((c) => [c.id, c.tier]));
    for (let day = 0; day < data.globle.length; day++) {
      const date = local(ly, lm, ld + day);
      const t = tier.get(data.globle[day].target);
      if (date.getDay() === 1) expect(t, `day ${day}`).toBe('famous');
      if (day < 28) expect(t, `day ${day}`).not.toBe('obscure');
    }
  });
});

describe('daily Sky Travle', () => {
  it('gives the same pair for the same date', () => {
    expect(travleForDate(data, local(2027, 8, 3, 1))).toEqual(travleForDate(data, local(2027, 8, 3, 22)));
  });

  it('always has a valid route with 3 to 6 constellations in between', () => {
    for (const p of data.travle) {
      expect(p.start).not.toBe(p.end);
      const between = shortestIntermediates(data.adjacency, p.start, p.end);
      expect(between).toBe(p.shortest);
      expect(between).toBeGreaterThanOrEqual(3);
      expect(between).toBeLessThanOrEqual(6);
    }
  });

  it('uses only famous or medium constellations as start and end', () => {
    const tier = new Map(data.constellations.map((c) => [c.id, c.tier]));
    for (const p of data.travle) {
      expect(tier.get(p.start)).not.toBe('obscure');
      expect(tier.get(p.end)).not.toBe('obscure');
    }
  });
});

describe('graph helpers', () => {
  it('finds the constellations on shortest routes (the "green" guesses)', () => {
    // Orion → Canis Minor: only via Monoceros (or Gemini, which also borders both).
    expect(shortestIntermediates(data.adjacency, 'Ori', 'CMi')).toBe(1);
    expect([...onShortestPaths(data.adjacency, 'Ori', 'CMi')].sort()).toEqual(['Gem', 'Mon']);
  });

  it('detects when guesses connect start to end', () => {
    expect(chainConnects(data.adjacency, 'Ori', 'CMi', ['Mon'])).toBe(true);
    expect(chainConnects(data.adjacency, 'Ori', 'CMi', ['Tau', 'Lep'])).toBe(false);
    expect(chainConnects(data.adjacency, 'Ori', 'CMi', ['Tau', 'Lep', 'Gem'])).toBe(true); // extra guesses are fine
  });
});

describe('gentle start', () => {
  it('keeps Sky Travle routes short (≤ 4 in between) for the first 4 weeks', () => {
    for (const p of data.travle.slice(0, 28)) expect(p.shortest).toBeLessThanOrEqual(4);
  });
});
