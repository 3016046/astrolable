import { describe, expect, it } from 'vitest';
import { formatCountdown, msUntilNextPuzzle } from '../src/lib/daily.ts';
import { computeStats, GLOBLE_BUCKETS, TRAVLE_BUCKETS, travleLost } from '../src/game/stats.ts';
import { globleShareText, guessSquare, travleShareText } from '../src/game/share.ts';
import type { SavedGlobleGame } from '../src/lib/storage.ts';

const won = (n: number): SavedGlobleGame => ({ date: '', target: 'Ori', guesses: Array(n).fill('x'), won: true });
const unfinished: SavedGlobleGame = { date: '', target: 'Ori', guesses: ['Lyr'], won: false };

describe('stats', () => {
  it('is all zero with no games', () => {
    expect(computeStats({}, 10, GLOBLE_BUCKETS)).toMatchObject({ played: 0, wins: 0, winPercent: 0, currentStreak: 0, maxStreak: 0 });
  });

  it('counts a streak ending today', () => {
    const s = computeStats({ 8: won(3), 9: won(5), 10: won(2) }, 10, GLOBLE_BUCKETS);
    expect(s).toMatchObject({ played: 3, wins: 3, winPercent: 100, currentStreak: 3, maxStreak: 3, todayBucket: '1–3' });
  });

  it("keeps yesterday's streak alive until today is won or the day ends", () => {
    expect(computeStats({ 8: won(3), 9: won(5) }, 10, GLOBLE_BUCKETS).currentStreak).toBe(2);
    expect(computeStats({ 8: won(3), 9: won(5), 10: unfinished }, 10, GLOBLE_BUCKETS).currentStreak).toBe(2);
  });

  it('breaks the streak after a missed or unfinished day', () => {
    const s = computeStats({ 1: won(3), 2: won(3), 3: won(3), 5: won(4), 6: unfinished, 7: won(1) }, 8, GLOBLE_BUCKETS);
    expect(s.currentStreak).toBe(1);
    expect(s.maxStreak).toBe(3);
    expect(s.played).toBe(6);
    expect(s.winPercent).toBe(83);
  });

  it('groups wins by number of guesses', () => {
    const s = computeStats({ 1: won(2), 2: won(3), 3: won(5), 4: won(25) }, 4, GLOBLE_BUCKETS);
    expect(s.distribution.map((b) => `${b.label}:${b.count}`)).toEqual(['1–3:2', '4–6:1', '7–10:0', '11–15:0', '16+:1']);
  });
});

describe('Travle stats', () => {
  it('groups wins by guesses over the perfect score', () => {
    const t = (guesses: number, shortest: number, won = true) => ({ date: '', start: 'Ori', end: 'Leo', shortest, guesses: Array(guesses).fill('x'), won });
    const s = computeStats({ 1: t(3, 3), 2: t(5, 3), 3: t(4, 4), 4: t(7, 4, false) }, 4, TRAVLE_BUCKETS, travleLost);
    expect(s.distribution.map((b) => `${b.label}:${b.count}`)).toEqual(['Perfect:2', '+1:0', '+2:1', '+3:0']);
    // Losing today (puzzle 4) ends the streak at once; an unfinished game would not.
    expect(s).toMatchObject({ played: 4, wins: 3, currentStreak: 0, maxStreak: 3, todayBucket: null });
    const unfinished = computeStats({ 1: t(3, 3), 2: t(5, 3), 3: t(4, 4), 4: t(2, 4, false) }, 4, TRAVLE_BUCKETS, travleLost);
    expect(unfinished.currentStreak).toBe(3);
  });
});

describe('share text', () => {
  it('formats Retle results without naming any constellation', () => {
    expect(travleShareText(7, ['green', 'yellow', 'green', 'red', 'green'], true, 7)).toBe('Astrolable Retle #7 🧭 5/7\n🟩🟨🟩🟥🟩');
    expect(travleShareText(7, Array(7).fill('red'), false, 7)).toMatch(/^Astrolable Retle #7 🧭 X\/7\n/);
    // Hints used are shown, so a hinted result is visible.
    expect(travleShareText(7, ['green', 'green'], true, 5, undefined, 2)).toBe('Astrolable Retle #7 🧭 2/5 💡2\n🟩🟩');
  });

  it('matches the format "Astrolable Alidadle #12 🌌 5 guesses" plus squares, without naming the answer', () => {
    const text = globleShareText(12, [95, 40, 20, 0, null], 'https://example.org/');
    expect(text).toBe('Astrolable Alidadle #12 🌌 5 guesses\n⬜🟨🟧🟥🟩\nhttps://example.org/');
  });

  it('says "1 guess" for a first-try win', () => {
    expect(globleShareText(3, [null])).toBe('Astrolable Alidadle #3 🌌 1 guess\n🟩');
  });

  it('shortens very long games but keeps the count and the final square', () => {
    const text = globleShareText(1, [...Array(40).fill(80), null]);
    expect(text).toContain('41 guesses');
    expect(text.split('\n')[1]).toMatch(/…\(\+22\)…🟩$/);
  });

  it('picks squares by distance', () => {
    expect([0, 9.9, 10, 29, 30, 59, 60, 150].map(guessSquare).join('')).toBe('🟥🟥🟧🟧🟨🟨⬜⬜');
  });
});

describe('countdown', () => {
  it('counts down to local midnight', () => {
    expect(msUntilNextPuzzle(new Date(2027, 4, 1, 23, 59, 30))).toBe(30_000);
    expect(formatCountdown(3 * 3600_000 + 7 * 60_000 + 45_000)).toBe('03:07:45');
  });
});
