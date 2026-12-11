/**
 * App entry point: load the data, set up the globe, start today's games
 * (both modes), and switch between them.
 */

import './style.css';
import { GlobleGame } from './game/globle.ts';
import { TravleGame } from './game/travle.ts';
import { globleForDate, localIsoDate, travleForDate } from './lib/daily.ts';
import { shortestIntermediates } from './lib/graph.ts';
import { createNameMatcher } from './lib/names.ts';
import { SaveStore } from './lib/storage.ts';
import type { GameData, TravlePuzzle } from './lib/types.ts';
import { attachControls } from './sky/controls.ts';
import { SkyGlobe, type LonLat } from './sky/globe.ts';
import { createGlobleView } from './ui/globleView.ts';
import { setUpHelp } from './ui/help.ts';
import type { ModeView } from './ui/panel.ts';
import { StatsDialog, startDayClock } from './ui/results.ts';
import { createTravleView } from './ui/travleView.ts';

type Mode = 'globle' | 'travle';

/** Where the globe starts: looking at the celestial equator, RA 6h (Orion's area). */
const START_VIEW: LonLat = [90, 10];

const $ = (id: string) => document.getElementById(id)!;

async function loadGameData(): Promise<GameData> {
  // BASE_URL is "./" (see vite.config.ts), so this works on GitHub Pages too.
  const response = await fetch(`${import.meta.env.BASE_URL}game-data.json`);
  if (!response.ok) throw new Error(`Could not load game data (HTTP ${response.status})`);
  return response.json();
}

function showCredits(data: GameData): void {
  $('credits').replaceChildren(
    ...data.credits.map((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }),
  );
  const license = document.createElement('p');
  const link = document.createElement('a');
  link.href = `${import.meta.env.BASE_URL}licenses/d3-celestial.txt`;
  link.textContent = 'd3-celestial licence';
  license.append(link);
  $('credits').append(license);
}

async function start(): Promise<void> {
  let data: GameData;
  try {
    data = await loadGameData();
  } catch (err) {
    $('sky-status').textContent = 'Sorry, the sky failed to load. Please reload the page.';
    console.error(err);
    return;
  }
  $('sky-status').textContent = '';

  const globe = new SkyGlobe($('sky') as HTMLCanvasElement, data, { center: START_VIEW });
  attachControls(globe, START_VIEW);
  showCredits(data);
  startDayClock();

  const now = new Date();
  const date = localIsoDate(now);
  const globleToday = globleForDate(data, now);
  const travleToday = travleForDate(data, now);
  let target = globleToday.puzzle.target;
  let route: TravlePuzzle = travleToday.puzzle;
  let store = new SaveStore(() => window.localStorage);

  // While developing: `?target=Ori` sets the Globle answer and `?route=Ori-Leo`
  // the Travle route. Those test games are kept in memory only, so they never
  // touch your real saved progress.
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(location.search);
    const ids = new Set(data.constellations.map((c) => c.id));
    const t = params.get('target');
    const [rs, re] = (params.get('route') ?? '').split('-');
    if (t && ids.has(t)) target = t;
    if (rs && re && ids.has(rs) && ids.has(re)) route = { start: rs, end: re, shortest: shortestIntermediates(data.adjacency, rs, re) };
    if (target !== globleToday.puzzle.target || route !== travleToday.puzzle) store = new SaveStore(null);
  }

  const matcher = createNameMatcher(data.constellations, data.asterisms);
  const stats = new StatsDialog(store.persistent);
  let mode: Mode = 'globle';
  const openStatsSoon = (forMode: Mode) =>
    // After a finish, give the globe a moment to turn, then show the stats
    // (unless the player has switched modes in the meantime).
    setTimeout(() => mode === forMode && stats.open(views[forMode].statsView()), 1400);

  // --- Alidadle ("globle" in the code): restore today's game, if saved ---
  const globle = new GlobleGame(data, target, matcher);
  const savedGloble = store.data.globle[globleToday.number];
  if (savedGloble?.target === target) for (const id of savedGloble.guesses) globle.guessId(id);

  // --- Retle ("travle" in the code): same idea ---
  const travle = new TravleGame(data, route, matcher);
  const savedTravle = store.data.travle[travleToday.number];
  if (savedTravle?.start === route.start && savedTravle.end === route.end) {
    for (const id of savedTravle.guesses) travle.guessId(id);
    travle.restoreHints(savedTravle.hints ?? 0);
  }

  const views: Record<Mode, ModeView> = {
    globle: createGlobleView({
      root: $('globle-panel'),
      data,
      globe,
      game: globle,
      puzzleNumber: globleToday.number,
      history: () => store.data.globle,
      onChange: () =>
        store.update((save) => {
          save.globle[globleToday.number] = { date, target, guesses: globle.guesses.map((g) => g.id), won: globle.won };
        }),
      onFinish: () => openStatsSoon('globle'),
    }),
    travle: createTravleView({
      root: $('travle-panel'),
      data,
      globe,
      game: travle,
      puzzleNumber: travleToday.number,
      history: () => store.data.travle,
      onChange: () =>
        store.update((save) => {
          save.travle[travleToday.number] = {
            date,
            start: route.start,
            end: route.end,
            shortest: route.shortest,
            guesses: travle.guesses.map((g) => g.id),
            won: travle.status === 'won',
            hints: travle.hintsUsed,
          };
        }),
      onFinish: () => openStatsSoon('travle'),
    }),
  };

  // --- Switching modes ----------------------------------------------------------
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.mode-tabs button')];
  function show(next: Mode): void {
    mode = next;
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.mode === next));
    for (const m of Object.keys(views) as Mode[]) if (m !== next) views[m].deactivate();
    views[next].activate();
    // Remember the mode in the address (#retle), without adding a history entry.
    history.replaceState(null, '', next === 'globle' ? location.pathname + location.search : '#retle');
  }
  for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.mode as Mode));
  $('stats-button').addEventListener('click', () => stats.open(views[mode].statsView()));
  // #retle opens Retle. (#travle still works: it was the old name.)
  const modeFromAddress = (): Mode => (['#retle', '#travle'].includes(location.hash) ? 'travle' : 'globle');
  // Changing only the #hash doesn't reload the page (e.g. a "#travle" link,
  // or the Back button), so listen for it too.
  window.addEventListener('hashchange', () => show(modeFromAddress()));
  show(modeFromAddress());
  setUpHelp(store);

  // Handy for poking at things from the browser console while developing.
  if (import.meta.env.DEV) Object.assign(window, { globe, data, globle, travle, store });
}

start();
