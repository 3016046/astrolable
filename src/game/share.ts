/**
 * The spoiler-free result text for the Share button, e.g.
 *
 *   Astrolable Alidadle #12 🌌 5 guesses
 *   ⬜🟨🟧🟥🟩
 *   https://…
 *
 * Each square is one guess, in the order made, showing how close it was.
 * It reveals how well you did, but not which constellation was the answer.
 */

export const GAME_NAME = 'Astrolable';
/** What players see. (In the code the modes are still called globle and travle.) */
export const MODE_NAMES = { globle: 'Alidadle', travle: 'Retle' } as const;

/** Emoji for one guess. `null` distance = the answer itself. */
export function guessSquare(distance: number | null): string {
  if (distance === null) return '🟩';
  if (distance < 10) return '🟥'; // touching or very close
  if (distance < 30) return '🟧';
  if (distance < 60) return '🟨';
  return '⬜';
}

/** Long games would make a huge line of squares; keep the start and the finish. */
const MAX_SQUARES = 20;

/** Retle squares: one per guess, by rating. */
const RATING_SQUARE = { green: '🟩', grey: '⬜', yellow: '🟨', red: '🟥' } as const;

/**
 * e.g. "Astrolable Retle #12 🧭 5/7\n🟩🟨🟩🟥🟩". "X/7" if not solved, and
 * "💡2" on the first line if 2 hints were used.
 * Spoiler-free: no constellation names (the route alone gives nothing away,
 * but the guesses would).
 */
export function travleShareText(
  puzzleNumber: number,
  ratings: (keyof typeof RATING_SQUARE)[],
  won: boolean,
  maxGuesses: number,
  url?: string,
  hints = 0,
): string {
  const score = won ? String(ratings.length) : 'X';
  const hintMark = hints > 0 ? ` 💡${hints}` : '';
  const lines = [
    `${GAME_NAME} ${MODE_NAMES.travle} #${puzzleNumber} 🧭 ${score}/${maxGuesses}${hintMark}`,
    ratings.map((r) => RATING_SQUARE[r]).join(''),
  ];
  if (url) lines.push(url);
  return lines.join('\n');
}

export function globleShareText(puzzleNumber: number, distances: (number | null)[], url?: string): string {
  const n = distances.length;
  let squares = distances.map(guessSquare);
  if (squares.length > MAX_SQUARES) {
    const hidden = squares.length - (MAX_SQUARES - 1);
    squares = [...squares.slice(0, MAX_SQUARES - 2), `…(+${hidden})…`, squares.at(-1)!];
  }
  const lines = [`${GAME_NAME} ${MODE_NAMES.globle} #${puzzleNumber} 🌌 ${n} ${n === 1 ? 'guess' : 'guesses'}`, squares.join('')];
  if (url) lines.push(url);
  return lines.join('\n');
}

/**
 * Copy text to the clipboard. Returns false if the browser refused
 * (no permission, not a secure page, very old browser); the caller should
 * then show the text so the player can copy it by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older fallback: select a hidden textarea and use the "copy" command.
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
