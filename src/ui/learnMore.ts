/**
 * "Learn more" cards, shown when a game is over: what the constellation is,
 * its story, its brightest star, and when and where to look for it.
 */

import type { Constellation, GameData } from '../lib/types.ts';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WHERE: Record<Constellation['hemisphere'], string> = {
  northern: 'Northern sky: easiest to see from the Northern Hemisphere.',
  southern: 'Southern sky: easiest to see from the Southern Hemisphere.',
  equatorial: 'Near the celestial equator: visible from almost everywhere on Earth.',
};

/** 1 → "1st", 22 → "22nd", 13 → "13th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}

/** "Brightest star: Betelgeuse (α Orionis), magnitude 0.5." */
function brightestStarText(c: Constellation): string {
  const s = c.brightestStar;
  // Many stars have no proper name; then the name *is* the designation.
  const label = s.name && s.name !== s.designation ? `${s.name} (${s.designation})` : s.designation;
  return `${label}, magnitude ${s.magnitude.toFixed(1)}`;
}

/** Plain facts as label/value pairs, for a <dl>. */
export function factsOf(c: Constellation, data: GameData): [string, string][] {
  const neighbours = data.adjacency[c.id].map((id) => data.constellations.find((n) => n.id === id)!.name);
  return [
    ['Brightest star', brightestStarText(c)],
    ['Best seen', `Evenings in ${MONTHS[c.bestMonth - 1]}`],
    ['Where', WHERE[c.hemisphere]],
    ['Size', c.sizeRank === 1 ? 'The largest of the 88' : c.sizeRank === 88 ? 'The smallest of the 88' : `${ordinal(c.sizeRank)} largest of the 88`],
    ['Neighbours', neighbours.join(', ')],
    ['Origin', c.origin],
  ];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** The inside of a card: story and facts. */
function cardBody(c: Constellation, data: GameData): HTMLElement[] {
  const story = el('p', 'learn-story', c.story);
  const facts = el('dl', 'learn-facts');
  for (const [label, value] of factsOf(c, data)) {
    const row = el('div', '');
    row.append(el('dt', '', label), el('dd', '', value));
    facts.append(row);
  }
  return [story, facts];
}

function subtitle(c: Constellation): string {
  return c.english !== c.name ? `the ${c.english}` : '';
}

/** A full card with a heading (Sky Globle: the day's answer). */
export function learnMoreCard(c: Constellation, data: GameData): HTMLElement {
  const card = el('article', 'learn-card');
  const heading = el('h3', 'learn-title', `Learn more: ${c.name}`);
  const sub = subtitle(c);
  if (sub) heading.append(' ', el('span', 'learn-english', sub));
  card.append(heading, ...cardBody(c, data));
  return card;
}

/**
 * A list of collapsed cards (Sky Travle: every constellation on the route).
 * Uses <details>, which is keyboard accessible without any script.
 */
export function learnMoreList(cs: Constellation[], data: GameData, heading: string): HTMLElement {
  const box = el('section', 'learn-card');
  box.append(el('h3', 'learn-title', heading));
  for (const c of cs) {
    const details = el('details', 'learn-item');
    const summary = el('summary', '', c.name);
    const sub = subtitle(c);
    if (sub) summary.append(' ', el('span', 'learn-english', sub));
    details.append(summary, ...cardBody(c, data));
    box.append(details);
  }
  return box;
}
