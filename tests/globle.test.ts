import { describe, expect, it } from 'vitest';
import { closeness, distanceColor, isLight } from '../src/game/colors.ts';
import { GlobleGame } from '../src/game/globle.ts';
import { data, distance } from './helpers.ts';

describe('Sky Globle rules', () => {
  it('scores a guess by its distance to the target', () => {
    const game = new GlobleGame(data, 'Ori');
    const r = game.guess('Lyra');
    expect(r).toMatchObject({ kind: 'added', won: false, guess: { id: 'Lyr', distance: distance('Lyr', 'Ori'), order: 1 } });
  });

  it('gives neighbours of the target distance 0 without winning', () => {
    const game = new GlobleGame(data, 'Ori');
    expect(game.guess('Taurus')).toMatchObject({ kind: 'added', won: false, guess: { distance: 0 } });
  });

  it('wins when the target is guessed, and refuses further guesses', () => {
    const game = new GlobleGame(data, 'Ori');
    game.guess('Lyra');
    expect(game.guess('ori')).toMatchObject({ kind: 'added', won: true });
    expect(game.won).toBe(true);
    expect(game.guess('Leo')).toEqual({ kind: 'already-won' });
    expect(game.guesses).toHaveLength(2);
  });

  it('does not allow the same constellation twice, whatever the spelling', () => {
    const game = new GlobleGame(data, 'Ori');
    game.guess('Ursa Major');
    expect(game.guess('UMa').kind).toBe('duplicate');
    expect(game.guess('great bear').kind).toBe('duplicate');
    expect(game.guesses).toHaveLength(1);
  });

  it('does not count asterisms or nonsense as guesses', () => {
    const game = new GlobleGame(data, 'Ori');
    expect(game.guess('Big Dipper').kind).toBe('asterism');
    expect(game.guess('Pluto').kind).toBe('unknown');
    expect(game.guesses).toHaveLength(0);
  });

  it('sorts guesses nearest first', () => {
    const game = new GlobleGame(data, 'Ori');
    for (const g of ['Octans', 'Taurus', 'Lyra', 'Canis Minor']) game.guess(g);
    const sorted = game.guessesByDistance.map((g) => g.distance);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    expect(game.guessesByDistance[0].id).toBe('Tau');
  });

  it('lists the found target first, even ahead of touching neighbours', () => {
    const game = new GlobleGame(data, 'Cyg');
    game.guess('Vulpecula'); // a neighbour: also distance 0
    game.guess('Cygnus');
    expect(game.guessesByDistance.map((g) => g.id)).toEqual(['Cyg', 'Vul']);
  });

  it('leaves guessed constellations out of the suggestions', () => {
    const game = new GlobleGame(data, 'Ori');
    game.guess('Ursa Major');
    expect(game.suggest('ursa').map((c) => c.id)).toEqual(['UMi']);
  });
});

describe('distance colours', () => {
  it('get steadily darker as guesses get closer', () => {
    // Lightness must change monotonically so colour-blind players can read it.
    const lum = (hex: string) => {
      const c = parseInt(hex.slice(1), 16);
      return [16, 8, 0].map((s) => (c >> s) & 255).reduce((a, b) => a + b);
    };
    let previous = Infinity;
    for (let d = 0; d <= 150; d += 5) {
      const l = lum(distanceColor(150 - d)); // from far to near
      expect(l).toBeLessThanOrEqual(previous);
      previous = l;
    }
  });

  it('are palest when far and deepest when touching', () => {
    expect(closeness(0)).toBe(1);
    expect(closeness(200)).toBe(0);
    expect(isLight(distanceColor(140))).toBe(true);
    expect(isLight(distanceColor(0))).toBe(false);
  });
});
