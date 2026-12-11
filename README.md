# Astrolable

A free daily browser game that teaches the geography of the night sky, using
the 88 official (IAU) constellations.

- **Alidadle**: find the hidden constellation. Each guess shows how far it
  is from the answer, measured from nearest edge to nearest edge.
- **Retle**: link the start constellation to the end through
  constellations that share a border.

The names come from the astrolabe: the *alidade* is its sighting arm, and
the *rete* (Latin for "net") is its star map. Inside the code the two modes
keep their working names, `globle` and `travle`, which are also the keys of
players' saved progress, so don't rename those.

Everyone gets the same puzzles each day, and new ones arrive at local midnight.
Progress and stats stay in the browser (localStorage). There is no server
and no tracking.

## Running it

You need **Node.js 24 or newer**. It runs the TypeScript build script directly.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # data + game logic tests
npm run build      # production build into dist/
```

While developing, the URL can override today's puzzles. These test games are
kept in memory, so your real saved progress is never touched:

- `?target=Ori` sets the Alidadle answer.
- `?route=Ori-Leo#retle` sets the Retle route.

## How it's built

```
data/raw/            d3-celestial source files (BSD-3-Clause, see data/raw/README.md)
scripts/
  build-data.ts      raw data → public/game-data.json (runs before dev/build/test)
  curated.ts         hand-picked settings: launch date, tiers, names, aliases, schedule
  content/stories.ts the "Learn more" texts
  lib/               precession (J2000 ↔ B1875), boundary repair, distances, schedule
src/
  lib/               shared by the game and the build: types, name matching, graph, daily puzzle, saving
  game/              rules: globle.ts (Alidadle), travle.ts (Retle), stats, share text, colours
  sky/               the globe (d3-geo orthographic projection on a canvas) and its controls
  ui/                the screens, dialogs and "Learn more" cards
  main.ts            starts everything and switches modes
tests/               Vitest tests
```

All the slow work happens once, in `scripts/build-data.ts`:

- converting the boundaries back to the 1875 grid they were drawn on,
- finding which constellations share a border,
- measuring the 88 × 88 distances,
- planning four years of daily puzzles.

The browser just loads the result (`game-data.json`, about 70 KB gzipped).

## Before launch

- [x] Set `LAUNCH_DATE` in `scripts/curated.ts`: launched 11 December 2026.
      Never change it now: that would renumber everyone's puzzles.
- [x] Fact-check `scripts/content/stories.ts` (done against Ian Ridpath's
      *Star Tales*, December 2026). Re-check anything you rewrite.
- [x] Publish (below): live at https://3016046.github.io/astrolable/

## Publishing on GitHub Pages

1. Push this repository to GitHub.
2. On GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` then runs `.github/workflows/deploy.yml`, which tests,
   builds and publishes the game at `https://<user>.github.io/<repo>/`.

The build uses relative paths (`base: './'` in `vite.config.ts`), so it works
under any repository name.

## Credits

- Constellation boundaries, stick figures and stars: [d3-celestial](https://github.com/ofrohn/d3-celestial)
  by Olaf Frohn (BSD-3-Clause; the licence ships with the game as
  `licenses/d3-celestial.txt`). Boundaries come from Davenhall & Leggett (1989),
  CDS VI/49, and stars from XHIP, Anderson & Francis (2012), CDS V/137D.
- Inspired by [Globle](https://globle-game.com) and [Travle](https://travle.earth).
