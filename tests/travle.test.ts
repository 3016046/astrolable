import { describe, expect, it } from 'vitest';
import { shortestIntermediates, shortestPath } from '../src/lib/graph.ts';
import { MAX_HINTS, SPARE_GUESSES, TravleGame } from '../src/game/travle.ts';
import { data } from './helpers.ts';

// Orion → Leo: the shortest routes have 2 constellations in between
// (e.g. Orion → Gemini → Cancer → Leo).
const puzzle = { start: 'Ori', end: 'Leo', shortest: shortestIntermediates(data.adjacency, 'Ori', 'Leo') };

describe('shortestPath', () => {
  it('returns a real route of the shortest length, ends included', () => {
    const path = shortestPath(data.adjacency, 'Ori', 'Leo');
    expect(path[0]).toBe('Ori');
    expect(path.at(-1)).toBe('Leo');
    expect(path.length - 2).toBe(puzzle.shortest);
    for (let i = 1; i < path.length; i++) expect(data.adjacency[path[i - 1]]).toContain(path[i]);
  });
});

describe('Sky Travle rules', () => {
  it('allows shortest + 3 guesses', () => {
    expect(new TravleGame(data, puzzle).maxGuesses).toBe(puzzle.shortest + SPARE_GUESSES);
  });

  it('rates guesses green, yellow or red', () => {
    const game = new TravleGame(data, puzzle);
    expect(game.guess('Gemini')).toMatchObject({ kind: 'added', guess: { rating: 'green' } }); // on a shortest route
    expect(game.guess('Taurus')).toMatchObject({ guess: { rating: 'yellow' } }); // borders Orion, but a detour
    expect(game.guess('Octans')).toMatchObject({ guess: { rating: 'red' } }); // nowhere near
  });

  it('rates a route constellation grey until it is linked to the start, then green', () => {
    const game = new TravleGame(data, puzzle);
    expect(game.guess('Cancer')).toMatchObject({ guess: { rating: 'grey' } }); // on a route, but not touching Orion
    expect(game.guess('Gemini')).toMatchObject({ guess: { rating: 'green' } }); // borders Orion
    expect(game.guesses.map((g) => g.rating)).toEqual(['green', 'green']); // Cancer is linked now
  });

  it('counts a guess as yellow if it borders a guess that is linked to the chain', () => {
    const game = new TravleGame(data, puzzle);
    expect(game.rate('Lyn')).toBe('red'); // Lynx touches neither Orion nor Leo (only a corner of Leo)
    game.guess('Gemini'); // linked to Orion
    expect(game.guess('Lynx')).toMatchObject({ guess: { rating: 'yellow' } }); // borders Gemini
  });

  it('does not count stray guesses as part of the chain', () => {
    const game = new TravleGame(data, puzzle);
    game.guess('Octans'); // red, and not linked to Orion or Leo
    // Mensa borders Octans, but Octans isn't in the chain, so Mensa is still red.
    expect(game.guess('Mensa')).toMatchObject({ guess: { rating: 'red' } });
    expect([...game.chain()].sort()).toEqual(['Leo', 'Ori']);
  });

  it('is won as soon as the guesses connect start and end', () => {
    const game = new TravleGame(data, puzzle);
    game.guess('Octans'); // a wasted guess doesn't matter
    expect(game.guess('Gemini')).toMatchObject({ status: 'playing' });
    expect(game.guess('Cancer')).toMatchObject({ status: 'won' });
    expect(game.guess('Lynx')).toEqual({ kind: 'finished' });
  });

  it('is lost when the guesses run out without a connection', () => {
    const game = new TravleGame(data, puzzle);
    const useless = ['Octans', 'Mensa', 'Apus', 'Pavo', 'Indus', 'Tucana', 'Hydrus', 'Chamaeleon'];
    let last;
    for (const g of useless.slice(0, game.maxGuesses)) last = game.guess(g);
    expect(last).toMatchObject({ status: 'lost' });
    expect(game.guessesLeft).toBe(0);
    expect(game.guess('Gemini')).toEqual({ kind: 'finished' });
  });

  it('refuses the start, the end, repeats, asterisms and nonsense without using a guess', () => {
    const game = new TravleGame(data, puzzle);
    expect(game.guess('Orion').kind).toBe('endpoint');
    expect(game.guess('Leo').kind).toBe('endpoint');
    game.guess('Gemini');
    expect(game.guess('gem').kind).toBe('duplicate');
    expect(game.guess('Big Dipper').kind).toBe('asterism');
    expect(game.guess('Pluto').kind).toBe('unknown');
    expect(game.guesses).toHaveLength(1);
  });

  it('works for every scheduled puzzle: a shortest route wins with a perfect score', () => {
    for (const p of data.travle.slice(0, 60)) {
      const game = new TravleGame(data, p);
      const middle = game.solution().slice(1, -1);
      expect(middle).toHaveLength(p.shortest);
      for (const id of middle) expect(game.guessId(id)).toMatchObject({ guess: { rating: 'green' } });
      expect(game.status).toBe('won');
    }
  });

  it('reports the route the player built, without detours', () => {
    const game = new TravleGame(data, puzzle);
    for (const name of ['Taurus', 'Gemini', 'Cancer']) game.guess(name);
    expect(game.status).toBe('won');
    expect(game.playerRoute()).toEqual(['Ori', 'Gem', 'Cnc', 'Leo']);
  });

  describe('hints', () => {
    const isRoute = (game: TravleGame, inner: string[]) => {
      const full = [game.start, ...inner, game.end];
      return inner.length === game.shortest && full.slice(1).every((id, i) => data.adjacency[full[i]].includes(id));
    };

    it('point along a real shortest route', () => {
      const game = new TravleGame(data, puzzle);
      expect(isRoute(game, game.hintRoute())).toBe(true);
    });

    it('build on any correct guess the player has made', () => {
      const greens = data.constellations.map((c) => c.id).filter((id) => ['green', 'grey'].includes(new TravleGame(data, puzzle).rate(id)));
      expect(greens.length).toBeGreaterThan(0);
      for (const id of greens) {
        const game = new TravleGame(data, puzzle);
        game.guessId(id);
        const route = game.hintRoute();
        expect(route, id).toContain(id);
        expect(isRoute(game, route), id).toBe(true);
      }
    });

    it('unlock in order: next outline, all borders, then initials', () => {
      const game = new TravleGame(data, puzzle);
      expect(game.hintReveal()).toEqual({ next: null, allBorders: false, allInitials: false });
      game.useHint();
      expect(game.hintReveal()).toEqual({ next: game.hintRoute()[0], allBorders: false, allInitials: false });
      game.useHint();
      expect(game.hintReveal().allBorders).toBe(true);
      game.useHint();
      expect(game.hintReveal().allInitials).toBe(true);
      expect(game.useHint()).toBe(false); // only MAX_HINTS
      expect(game.hintsUsed).toBe(MAX_HINTS);
    });

    it('point at what is still missing, with "next" next to the chain', () => {
      const game = new TravleGame(data, puzzle);
      const [first] = game.hintRoute();
      game.guessId(first);
      game.useHint();
      const { next } = game.hintReveal();
      expect(next).not.toBe(first);
      expect(data.adjacency[next!]).toContain(first);
    });

    it('are cleared, with the guesses, by reset (Play again)', () => {
      const game = new TravleGame(data, puzzle);
      for (const id of game.hintRoute()) game.guessId(id);
      expect(game.status).toBe('won');
      game.reset();
      expect(game.status).toBe('playing');
      expect(game.guesses).toEqual([]);
      expect(game.hintsUsed).toBe(0);
      expect(game.useHint()).toBe(true);
    });

    it("can't be used once the game is over", () => {
      const game = new TravleGame(data, puzzle);
      for (const id of game.hintRoute()) game.guessId(id);
      expect(game.status).toBe('won');
      expect(game.useHint()).toBe(false);
    });
  });
});
