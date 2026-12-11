/**
 * Both mode panels in index.html have the same parts (guess box, message,
 * results, list). This finds them inside a panel, so the two views don't
 * need separate ids for everything.
 */

import type { StatsView } from './results.ts';

export interface PanelParts {
  root: HTMLElement;
  title: HTMLElement;
  form: HTMLFormElement;
  input: HTMLInputElement;
  suggestions: HTMLUListElement;
  message: HTMLElement;
  results: HTMLElement;
  shareButton: HTMLButtonElement;
  shareFeedback: HTMLElement;
  /** Filled with "Learn more" cards when the game is over. */
  learnMore: HTMLElement;
  list: HTMLOListElement;
  count: HTMLElement;
}

export function panelParts(root: HTMLElement): PanelParts {
  const q = <T extends HTMLElement>(selector: string) => {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`Missing ${selector} in #${root.id}`);
    return el;
  };
  return {
    root,
    title: q('.panel-title'),
    form: q('.guess-form'),
    input: q('.guess-input'),
    suggestions: q('.suggestions'),
    message: q('.message'),
    results: q('.results'),
    shareButton: q('.share-button'),
    shareFeedback: q('.share-feedback'),
    learnMore: q('.learn-more'),
    list: q('.guess-list'),
    count: q('.guess-count'),
  };
}

export type Tone = 'info' | 'warn' | 'win' | 'lose';

export function say(message: HTMLElement, text: string, tone: Tone = 'info'): void {
  message.textContent = text;
  message.dataset.tone = tone;
}

/** What main.ts needs from each mode. */
export interface ModeView {
  /** Show this mode's state on the shared globe and point the globe at it. */
  activate(): void;
  /** Stop drawing on the globe (the other mode is showing). */
  deactivate(): void;
  /** The stats dialog contents for this mode. */
  statsView(): StatsView;
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
