/**
 * Alidadle screen (internally "globle"): connects the game rules (game/globle.ts) to its panel
 * on the page (guess box, message, results, list) and to the shared globe.
 */

import { distanceColor, isLight, TARGET_COLOR } from '../game/colors.ts';
import { GlobleGame, type Guess, type GuessOutcome } from '../game/globle.ts';
import { globleShareText, MODE_NAMES } from '../game/share.ts';
import { computeStats, GLOBLE_BUCKETS } from '../game/stats.ts';
import type { SavedGlobleGame } from '../lib/storage.ts';
import type { GameData } from '../lib/types.ts';
import type { SkyGlobe } from '../sky/globe.ts';
import { GuessInput } from './guessInput.ts';
import { learnMoreCard } from './learnMore.ts';
import { joinNames, panelParts, say, type ModeView } from './panel.ts';
import { shareWithFeedback } from './results.ts';

/** "touching", "<1°" or "37°". */
export function formatDistance(d: number): string {
  if (d === 0) return 'touching';
  if (d < 1) return '<1°';
  return `${Math.round(d)}°`;
}

export interface GlobleOptions {
  root: HTMLElement;
  data: GameData;
  globe: SkyGlobe;
  /** May already contain guesses restored from a save. */
  game: GlobleGame;
  puzzleNumber: number;
  /** All saved Alidadle games, for stats. */
  history: () => Record<number, SavedGlobleGame>;
  /** After every counted guess (to save progress). */
  onChange: () => void;
  /** When the game is won during this visit. */
  onFinish: () => void;
}

export function createGlobleView(o: GlobleOptions): ModeView {
  const { game, globe } = o;
  const ui = panelParts(o.root);
  let active = false;
  /**
   * Alidadle's sky spins slowly while you look for the answer, until you
   * touch the sky or make a guess. Switching modes only pauses it.
   */
  let spinDone = false;
  const stopSpinning = () => {
    spinDone = true;
    globe.stopSpin();
  };
  ui.title.textContent = `${MODE_NAMES.globle} #${o.puzzleNumber}`;

  const shareText = () =>
    globleShareText(
      o.puzzleNumber,
      game.guesses.map((g) => (g.id === game.target ? null : g.distance)),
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

  function handle(outcome: GuessOutcome): void {
    switch (outcome.kind) {
      case 'added': {
        input.clear();
        stopSpinning(); // the globe now flies to the guess
        const c = game.constellation(outcome.guess.id);
        o.onChange();
        if (outcome.won) {
          showWin();
          // The guess box is now disabled, so move keyboard focus to the
          // results area. (Not straight onto Share: a second Enter press
          // would share by accident.) Tab from there reaches Share.
          ui.results.focus({ preventScroll: true });
          o.onFinish();
        } else if (outcome.guess.distance === 0) {
          say(ui.message, `${c.name} touches the hidden constellation. So close!`);
        } else {
          say(ui.message, `${c.name} is ${formatDistance(outcome.guess.distance)} away.`);
        }
        render(outcome.guess);
        break;
      }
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
      case 'already-won':
        break;
    }
  }

  function showWin(): void {
    const n = game.guesses.length;
    const name = game.constellation(game.target).name;
    say(ui.message, `🎉 You found ${name} in ${n} ${n === 1 ? 'guess' : 'guesses'}! Come back tomorrow for a new one.`, 'win');
    input.disabled = true;
    ui.results.hidden = false;
    ui.learnMore.replaceChildren(learnMoreCard(game.constellation(game.target), o.data));
  }

  /** Put this game's state on the shared globe (only while this mode is showing). */
  function paintGlobe(latest?: Guess): void {
    if (!active) return;
    const fills = new Map<string, string>();
    for (const g of game.guesses) fills.set(g.id, g.id === game.target ? TARGET_COLOR : distanceColor(g.distance));
    globe.fills = fills;
    globe.striped = new Set(game.won ? [game.target] : []);
    globe.labels = new Set(game.guesses.map((g) => g.id)); // names only for guessed constellations
    globe.labelPrefix = new Map();
    // Clear Retle's hint drawings (the globe is shared between modes).
    globe.dashed = new Set();
    globe.labelText = new Map();
    globe.showBoundaries = false;
    globe.highlighted = new Set(latest ? [latest.id] : []);
    if (latest) globe.flyTo(game.constellation(latest.id).centroid);
    globe.requestDraw();
  }

  /** Redraw the globe and the list. `latest` is the guess just made, if any. */
  function render(latest?: Guess): void {
    paintGlobe(latest);
    ui.count.textContent = String(game.guesses.length);
    ui.list.replaceChildren(...game.guessesByDistance.map((g) => listItem(g, g === latest)));
  }

  function listItem(g: Guess, isLatest: boolean): HTMLLIElement {
    const c = game.constellation(g.id);
    const isTarget = g.id === game.target;
    const color = isTarget ? TARGET_COLOR : distanceColor(g.distance);

    const li = document.createElement('li');
    if (isLatest) li.classList.add('latest');
    const button = document.createElement('button');
    button.type = 'button';
    const spoken = isTarget ? 'the answer' : g.distance === 0 ? 'touching the answer' : `${formatDistance(g.distance)} away`;
    button.setAttribute('aria-label', `${c.name}, ${spoken}. Show on globe.`);
    button.addEventListener('click', () => {
      globe.highlighted = new Set([g.id]);
      globe.flyTo(c.centroid);
      globe.requestDraw();
    });

    // The swatch shows the colour AND the number, so colour is never the only clue.
    const swatch = document.createElement('span');
    swatch.className = 'swatch' + (isTarget ? ' target' : '');
    swatch.style.background = color;
    swatch.style.color = isLight(color) ? '#1a1300' : '#fff';
    swatch.textContent = isTarget ? '★' : formatDistance(g.distance).replace('touching', '0°');

    const name = document.createElement('span');
    name.className = 'guess-name';
    name.textContent = c.name;
    const meaning = document.createElement('span');
    meaning.className = 'guess-meaning';
    meaning.textContent = c.english !== c.name ? c.english : c.id;
    const dist = document.createElement('span');
    dist.className = 'guess-distance';
    dist.textContent = isTarget ? 'found!' : formatDistance(g.distance);

    button.append(swatch, name, meaning, dist);
    li.append(button);
    return li;
  }

  // Restored game: draw it.
  render();
  if (game.won) showWin();
  else if (game.guesses.length) {
    const n = game.guesses.length;
    say(ui.message, `Welcome back! You've made ${n} ${n === 1 ? 'guess' : 'guesses'} so far.`);
  }

  return {
    activate() {
      active = true;
      o.root.hidden = false;
      const last = game.guesses.at(-1);
      paintGlobe();
      if (last) globe.flyTo(game.constellation(last.id).centroid);
      if (!game.won) input.focus();
      // Spin the sky until the player touches it or makes a guess.
      globe.onTouch = stopSpinning;
      if (!spinDone && !game.won) globe.startSpin();
    },
    deactivate() {
      active = false;
      o.root.hidden = true;
      globe.stopSpin(); // paused; it carries on when Alidadle is shown again
      globe.onTouch = () => {};
    },
    statsView: () => ({
      title: `${MODE_NAMES.globle} statistics`,
      chartTitle: 'Guesses needed',
      stats: computeStats(o.history(), o.puzzleNumber, GLOBLE_BUCKETS),
      finished: game.won,
      shareText,
    }),
  };
}
