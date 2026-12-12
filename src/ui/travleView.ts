/**
 * Retle screen (internally "travle"): connects the game rules (game/travle.ts) to its panel
 * and to the shared globe.
 */

import { geoDistance, geoInterpolate } from 'd3-geo';
import { isLight, TRAVLE_COLORS, TRAVLE_SYMBOLS } from '../game/colors.ts';
import { MODE_NAMES, travleShareText } from '../game/share.ts';
import { computeStats, TRAVLE_BUCKETS, travleLost } from '../game/stats.ts';
import { MAX_HINTS } from '../game/travle.ts';
import { TravleGame, type Rating, type TravleGuess, type TravleOutcome } from '../game/travle.ts';
import type { SavedTravleGame } from '../lib/storage.ts';
import type { GameData } from '../lib/types.ts';
import { SkyGlobe, type LonLat } from '../sky/globe.ts';
import { GuessInput } from './guessInput.ts';
import { learnMoreList } from './learnMore.ts';
import { joinNames, panelParts, say, type ModeView } from './panel.ts';
import { shareWithFeedback } from './results.ts';

const RATING_TEXT: Record<Rating, string> = {
  green: 'linked to the start',
  grey: 'not linked to the start yet',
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
  ui.title.textContent = `${MODE_NAMES.travle} #${o.puzzleNumber}: ${startName} → ${endName}`;

  /**
   * Practice replay: after finishing, the player may play the same puzzle
   * again. That round isn't saved and doesn't open the stats, and Share
   * keeps sharing the FIRST result (captured below when it finished).
   */
  let practice = false;
  /** Green guesses before the latest guess (to tell when one links up others). */
  let previousGreens = 0;
  let firstResult: string | null = null;
  const currentShareText = () =>
    travleShareText(
      o.puzzleNumber,
      game.guesses.map((g) => g.rating),
      game.status === 'won',
      game.maxGuesses,
      location.origin + location.pathname,
      game.hintsUsed,
    );
  const shareText = () => firstResult ?? currentShareText();
  const replayButton = o.root.querySelector<HTMLButtonElement>('.replay-button')!;
  const practiceNote = o.root.querySelector<HTMLElement>('.practice-note')!;
  /** Save today's game, unless this is a practice round. */
  const save = () => {
    if (!practice) o.onChange();
  };
  ui.shareButton.addEventListener('click', () => shareWithFeedback(shareText(), ui.shareFeedback));

  const input = new GuessInput({
    form: ui.form,
    input: ui.input,
    list: ui.suggestions,
    suggest: (text) => game.suggest(text),
    onGuess: (g) => {
      previousGreens = game.guesses.filter((x) => x.rating === 'green').length;
      handle('id' in g ? game.guessId(g.id) : game.guess(g.text));
    },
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
        save();
        if (outcome.status !== 'playing') {
          showEnd();
          // The guess box is now disabled, so move keyboard focus to the
          // results area. (Not straight onto Share: a second Enter press
          // would share by accident.) Tab from there reaches Share.
          ui.results.focus({ preventScroll: true });
          if (!practice) o.onFinish();
        } else if (outcome.guess.rating === 'green') {
          // Say how many guesses turned green, if this one linked up others.
          const linked = game.guesses.filter((g) => g.rating === 'green').length - previousGreens;
          const more = linked > 1 ? ` That links ${linked - 1} more of your guesses too.` : '';
          say(ui.message, `✓ ${c.name} is linked to ${startName}.${more}`);
        } else {
          say(ui.message, `○ ${c.name} isn't linked to ${startName} yet. It turns green once it is.`);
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
    if (!practice) firstResult ??= currentShareText();
    if (game.status === 'won') {
      const n = game.guesses.length;
      const extra = n - game.shortest;
      const score = extra === 0 ? 'A perfect route!' : `${extra} more than the shortest route.`;
      const h = game.hintsUsed;
      const hints = h ? ` (with ${h} ${h === 1 ? 'hint' : 'hints'})` : '';
      const round = practice ? 'Practice round: y' : 'Y';
      say(ui.message, `🎉 ${round}ou linked ${startName} to ${endName} in ${n} ${n === 1 ? 'guess' : 'guesses'}${hints}. ${score}`, 'win');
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
    // Hints: the next constellation dashed, every border, and initials.
    const reveal = game.hintReveal();
    const labelText = new Map<string, string>();
    if (reveal.allInitials) {
      // Every constellation not already named gets its first letter.
      for (const c of o.data.constellations) {
        if (labels.has(c.id)) continue;
        labels.add(c.id);
        labelText.set(c.id, c.name[0]);
      }
    }
    globe.dashed = new Set(reveal.next ? [reveal.next] : []);
    globe.showBoundaries = reveal.allBorders;
    globe.labelText = labelText;
    globe.labels = labels;
    globe.labelPrefix = prefix;
    globe.highlighted = new Set(latest ? [latest.id] : []);
    if (latest) globe.flyTo(game.constellation(latest.id).centroid);
    globe.requestDraw();
  }

  // --- Hints --------------------------------------------------------------
  const hintBox = o.root.querySelector<HTMLElement>('.hints')!;
  const hintButtons = [...hintBox.querySelectorAll<HTMLButtonElement>('button[data-hint]')];
  const hintCount = hintBox.querySelector<HTMLElement>('.hint-count')!;

  /** Only the next unused hint can be pressed; used ones stay marked. */
  function renderHints(): void {
    hintBox.hidden = game.status !== 'playing';
    hintCount.textContent = `(${game.hintsUsed}/${MAX_HINTS})`;
    hintButtons.forEach((button, i) => {
      const used = i < game.hintsUsed;
      button.disabled = i !== game.hintsUsed;
      button.classList.toggle('used', used);
      button.setAttribute('aria-pressed', String(used));
    });
  }

  for (const button of hintButtons) {
    button.addEventListener('click', () => {
      if (!game.useHint()) return;
      save();
      render();
      describeHint();
      // Keyboard users: move on to the next hint button (or the guess box).
      (hintButtons[game.hintsUsed] ?? ui.input).focus({ preventScroll: true });
    });
  }

  /** Say in words what the hint just shown is, so it doesn't rely on the globe alone. */
  function describeHint(): void {
    const { next } = game.hintReveal();
    if (game.hintsUsed === 1 && next) {
      // Name a constellation in the chain that it touches, to say where to look.
      const neighbour = [...game.chain()].find((c) => o.data.adjacency[next].includes(c));
      const where = neighbour ? ` It borders ${game.constellation(neighbour).name}.` : '';
      say(ui.message, `💡 The next constellation you need is outlined on the globe.${where}`);
      globe.flyTo(game.constellation(next).centroid);
    } else if (game.hintsUsed === 2) {
      say(ui.message, '💡 Every constellation border is now drawn, so you can see which ones touch.');
    } else if (game.hintsUsed === 3) {
      say(ui.message, '💡 Every constellation is now labelled with its first letter.');
    }
  }

  function render(latest?: TravleGuess): void {
    paintGlobe(latest);
    ui.count.textContent = `${game.guessesLeft} of ${game.maxGuesses}`;
    renderHints();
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

  // Play again: same puzzle, fresh guesses and hints, nothing saved.
  replayButton.addEventListener('click', () => {
    practice = true;
    game.reset();
    input.disabled = false;
    ui.results.hidden = true;
    practiceNote.hidden = false;
    ui.learnMore.replaceChildren();
    render();
    say(ui.message, `Practice round: link ${startName} to ${endName} again. This round isn't saved.`);
    showWholeRoute();
    input.focus();
  });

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
      title: `${MODE_NAMES.travle} statistics`,
      chartTitle: 'Guesses over the shortest route',
      stats: computeStats(o.history(), o.puzzleNumber, TRAVLE_BUCKETS, travleLost),
      finished: firstResult !== null, // today's first round, not a practice one
      shareText,
    }),
  };
}
