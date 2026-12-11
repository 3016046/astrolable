/**
 * Sky Travle screen: connects the game rules (game/travle.ts) to its panel
 * and to the shared globe.
 */

import { geoDistance, geoInterpolate } from 'd3-geo';
import { isLight, TRAVLE_COLORS, TRAVLE_SYMBOLS } from '../game/colors.ts';
import { travleShareText } from '../game/share.ts';
import { computeStats, TRAVLE_BUCKETS, travleLost } from '../game/stats.ts';
import { TravleGame, type Rating, type TravleGuess, type TravleOutcome } from '../game/travle.ts';
import type { SavedTravleGame } from '../lib/storage.ts';
import type { GameData } from '../lib/types.ts';
import { SkyGlobe, type LonLat } from '../sky/globe.ts';
import { GuessInput } from './guessInput.ts';
import { learnMoreList } from './learnMore.ts';
import { joinNames, panelParts, say, type ModeView } from './panel.ts';
import { shareWithFeedback } from './results.ts';

const RATING_TEXT: Record<Rating, string> = {
  green: 'on a shortest route',
  yellow: 'borders your chain',
  red: "doesn't help",
};

export interface TravleOptions {
  root: HTMLElement;
  data: GameData;
  globe: SkyGlobe;
  /** May already contain guesses restored from a save. */
  game: TravleGame;
  puzzleNumber: number;
  history: () => Record<number, SavedTravleGame>;
  onChange: () => void;
  /** When the game is won or lost during this visit. */
  onFinish: () => void;
}

export function createTravleView(o: TravleOptions): ModeView {
  const { game, globe } = o;
  const ui = panelParts(o.root);
  let active = false;
  const startName = game.constellation(game.start).name;
  const endName = game.constellation(game.end).name;
  ui.title.textContent = `Sky Travle #${o.puzzleNumber}: ${startName} → ${endName}`;

  const shareText = () =>
    travleShareText(
      o.puzzleNumber,
      game.guesses.map((g) => g.rating),
      game.status === 'won',
      game.maxGuesses,
      location.origin + location.pathname,
    );
  ui.shareButton.addEventListener('click', () => shareWithFeedback(shareText(), ui.shareFeedback));

  const input = new GuessInput({
    form: ui.form,
    input: ui.input,
    list: ui.suggestions,
    suggest: (text) => game.suggest(text),
    onGuess: (g) => handle('id' in g ? game.guessId(g.id) : game.guess(g.text)),
  });

  const intro = () =>
    say(
      ui.message,
      `Link ${startName} to ${endName} through constellations that share borders. ` +
        `The shortest route has ${game.shortest} in between; you have ${game.maxGuesses} guesses.`,
    );

  function handle(outcome: TravleOutcome): void {
    switch (outcome.kind) {
      case 'added': {
        input.clear();
        const c = game.constellation(outcome.guess.id);
        o.onChange();
        if (outcome.status !== 'playing') {
          showEnd();
          // The guess box is now disabled, so move keyboard focus to the
          // results area. (Not straight onto Share: a second Enter press
          // would share by accident.) Tab from there reaches Share.
          ui.results.focus({ preventScroll: true });
          o.onFinish();
        } else if (outcome.guess.rating === 'green') {
          say(ui.message, `✓ ${c.name} is on a shortest route.`);
        } else if (outcome.guess.rating === 'yellow') {
          say(ui.message, `~ ${c.name} borders your chain, but it's a detour.`);
        } else {
          say(ui.message, `✗ ${c.name} doesn't help here.`);
        }
        render(outcome.guess);
        // Game over: turn the globe to show the whole route (the solution, if lost).
        if (outcome.status !== 'playing') showWholeRoute(1000);
        break;
      }
      case 'endpoint':
        say(ui.message, `${outcome.constellation.name} is the ${outcome.constellation.id === game.start ? 'start' : 'end'}. Guess the constellations in between.`, 'warn');
        break;
      case 'duplicate':
        say(ui.message, `You already guessed ${outcome.constellation.name}.`, 'warn');
        break;
      case 'asterism': {
        const names = outcome.asterism.partOf.map((id) => game.constellation(id).name);
        const where = names.length ? ` Its stars are in ${joinNames(names)}.` : '';
        say(ui.message, `The ${outcome.asterism.name} is an asterism (a star pattern), not one of the 88 constellations.${where}`, 'warn');
        break;
      }
      case 'unknown':
        say(ui.message, `“${outcome.text}” isn't one of the 88 constellations. Check the spelling?`, 'warn');
        break;
      case 'finished':
        break;
    }
  }

  function showEnd(): void {
    input.disabled = true;
    ui.results.hidden = false;
    if (game.status === 'won') {
      const n = game.guesses.length;
      const extra = n - game.shortest;
      const score = extra === 0 ? 'A perfect route!' : `${extra} more than the shortest route.`;
      say(ui.message, `🎉 You linked ${startName} to ${endName} in ${n} ${n === 1 ? 'guess' : 'guesses'}. ${score}`, 'win');
    } else {
      const route = game.solution().map((id) => game.constellation(id).name).join(' → ');
      say(ui.message, `Out of guesses. One shortest route was: ${route}.`, 'lose');
    }
    // Learn about every constellation on the route: the one you built, or the
    // solution if you ran out of guesses.
    const ids = game.status === 'won' ? game.playerRoute() : game.solution();
    ui.learnMore.replaceChildren(
      learnMoreList(
        ids.map((id) => game.constellation(id)),
        o.data,
        game.status === 'won' ? 'Learn more about your route' : 'Learn more about this route',
      ),
    );
  }

  /**
   * Turn and zoom the globe so the start and the end are both in view.
   * In the dome projection a point at angle a from the centre lands at
   * scale × tan(a / 2) pixels out, so we pick the zoom that puts the
   * farther endpoint (plus room for its shape) at 85% of the disc's radius.
   */
  function showWholeRoute(durationMs = 700): void {
    const a = game.constellation(game.start).centroid;
    const b = game.constellation(game.end).centroid;
    const center = geoInterpolate(a, b)(0.5) as LonLat;
    const reach = geoDistance(a, b) / 2 + (15 * Math.PI) / 180; // 15° for the constellation's size
    const fit = 0.85 / Math.tan(Math.min(reach, Math.PI / 2) / 2);
    globe.zoomLevel = Math.min(SkyGlobe.START_ZOOM, fit);
    globe.flyTo(center, durationMs);
  }

  function paintGlobe(latest?: TravleGuess): void {
    if (!active) return;
    const fills = new Map<string, string>();
    const prefix = new Map<string, string>();
    const labels = new Set([game.start, game.end]);

    // After a loss, show one shortest route in grey, underneath the guesses.
    if (game.status === 'lost') {
      for (const id of game.solution().slice(1, -1)) {
        fills.set(id, TRAVLE_COLORS.solution);
        prefix.set(id, '· ');
        labels.add(id);
      }
    }
    for (const g of game.guesses) {
      fills.set(g.id, TRAVLE_COLORS[g.rating]);
      prefix.set(g.id, TRAVLE_SYMBOLS[g.rating] + ' ');
      labels.add(g.id);
    }
    fills.set(game.start, TRAVLE_COLORS.endpoint);
    fills.set(game.end, TRAVLE_COLORS.endpoint);
    prefix.set(game.start, 'Start: ');
    prefix.set(game.end, 'End: ');

    globe.fills = fills;
    globe.striped = new Set([game.start, game.end]);
    globe.labels = labels;
    globe.labelPrefix = prefix;
    globe.highlighted = new Set(latest ? [latest.id] : []);
    if (latest) globe.flyTo(game.constellation(latest.id).centroid);
    globe.requestDraw();
  }

  function render(latest?: TravleGuess): void {
    paintGlobe(latest);
    ui.count.textContent = `${game.guessesLeft} of ${game.maxGuesses}`;
    ui.list.replaceChildren(...game.guesses.map((g) => listItem(g, g === latest)));
  }

  function listItem(g: TravleGuess, isLatest: boolean): HTMLLIElement {
    const c = game.constellation(g.id);
    const color = TRAVLE_COLORS[g.rating];
    const li = document.createElement('li');
    if (isLatest) li.classList.add('latest');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `${c.name}: ${RATING_TEXT[g.rating]}. Show on globe.`);
    button.addEventListener('click', () => {
      globe.highlighted = new Set([g.id]);
      globe.flyTo(c.centroid);
      globe.requestDraw();
    });

    // Colour AND symbol, so the rating never depends on colour alone.
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = color;
    swatch.style.color = isLight(color) ? '#1a1300' : '#fff';
    swatch.textContent = TRAVLE_SYMBOLS[g.rating];

    const name = document.createElement('span');
    name.className = 'guess-name';
    name.textContent = c.name;
    const meaning = document.createElement('span');
    meaning.className = 'guess-meaning';
    meaning.textContent = c.english !== c.name ? c.english : c.id;
    const rating = document.createElement('span');
    rating.className = 'guess-distance';
    rating.textContent = RATING_TEXT[g.rating];

    button.append(swatch, name, meaning, rating);
    li.append(button);
    return li;
  }

  render();
  if (game.status !== 'playing') showEnd();
  else if (game.guesses.length) say(ui.message, `Welcome back! ${game.guessesLeft} guesses left.`);
  else intro();

  return {
    activate() {
      active = true;
      o.root.hidden = false;
      paintGlobe();
      showWholeRoute();
      if (game.status === 'playing') input.focus();
    },
    deactivate() {
      active = false;
      o.root.hidden = true;
    },
    statsView: () => ({
      title: 'Sky Travle statistics',
      chartTitle: 'Guesses over the shortest route',
      stats: computeStats(o.history(), o.puzzleNumber, TRAVLE_BUCKETS, travleLost),
      finished: game.status !== 'playing',
      shareText,
    }),
  };
}
