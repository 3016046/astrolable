/**
 * Colours for Sky Globle: how close a guess is to the target.
 *
 * Colour-blind safety
 * -------------------
 * The scale goes from pale cream (far) to deep red (close). What changes most
 * along it is LIGHTNESS, not hue, and lightness differences are visible to
 * people with every common type of colour blindness. It's a slightly darkened
 * version of the ColorBrewer "OrRd" scale, which is designed for this. We
 * also always show the distance as a number, so colour is never the only clue.
 *
 * The target itself gets a different hue (blue) AND a striped pattern, so it
 * stands out even for people who can't tell blue from the other colours.
 */

/** From far (index 0) to close (last). */
const STOPS = ['#fff3d6', '#fdd49e', '#fdbb84', '#fc8d59', '#e34a33', '#c01f12', '#8f0000'];

export const TARGET_COLOR = '#4aa8ff';

/** Distances at or beyond this all get the palest colour. */
const FAR = 120;

/**
 * 0 (far) … 1 (touching). A square root spreads out the close end, where
 * small differences matter most to the player: 10° away already looks
 * clearly "warm", while 80° and 110° look similarly cold.
 */
export function closeness(distanceDeg: number): number {
  return 1 - Math.sqrt(Math.min(Math.max(distanceDeg, 0), FAR) / FAR);
}

/** The fill colour for a guess at this distance, as "#rrggbb". */
export function distanceColor(distanceDeg: number): string {
  const t = closeness(distanceDeg) * (STOPS.length - 1);
  const i = Math.min(Math.floor(t), STOPS.length - 2);
  return mixHex(STOPS[i], STOPS[i + 1], t - i);
}

/** Blend two "#rrggbb" colours; f = 0 gives a, f = 1 gives b. */
function mixHex(a: string, b: string, f: number): string {
  const ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
  const channel = (shift: number) => {
    const x = (ca >> shift) & 255, y = (cb >> shift) & 255;
    return Math.round(x + (y - x) * f);
  };
  return '#' + [16, 8, 0].map((s) => channel(s).toString(16).padStart(2, '0')).join('');
}

/** Relative luminance (0 = black, 1 = white), to choose readable text colour on a swatch. */
export function isLight(hex: string): boolean {
  const c = parseInt(hex.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map((s) => ((c >> s) & 255) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}

/**
 * Sky Travle colours, from the Okabe–Ito palette, which was designed to stay
 * distinguishable for the common kinds of colour blindness. Every rating also
 * has a symbol (✓ ~ ✗), shown in the list and on the globe labels.
 */
export const TRAVLE_COLORS = {
  green: '#009e73',
  /** On a shortest route, but not linked to the start yet. */
  grey: '#a4aabb',
  yellow: '#f0e442',
  red: '#d55e00',
  /** Start and end (also striped). */
  endpoint: '#56b4e9',
  /** A shortest route revealed after losing (darker than grey guesses). */
  solution: '#5d6690',
} as const;

export const TRAVLE_SYMBOLS = { green: '✓', grey: '○', yellow: '~', red: '✗' } as const;
