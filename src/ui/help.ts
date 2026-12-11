/**
 * The "How to play" dialog. It opens by itself on the first visit; after
 * that, only from the ? button.
 */

import { distanceColor, isLight, TRAVLE_COLORS } from '../game/colors.ts';
import type { SaveStore } from '../lib/storage.ts';

const $ = (id: string) => document.getElementById(id)!;

/** Colour the example swatches with the game's real colour functions. */
function paintExamples(dialog: HTMLElement): void {
  for (const swatch of dialog.querySelectorAll<HTMLElement>('.swatch')) {
    const { distance, rating } = swatch.dataset;
    const color =
      distance !== undefined ? distanceColor(Number(distance)) : TRAVLE_COLORS[rating as keyof typeof TRAVLE_COLORS];
    swatch.style.background = color;
    swatch.style.color = isLight(color) ? '#1a1300' : '#fff';
  }
}

export function setUpHelp(store: SaveStore): void {
  const dialog = $('help-dialog') as HTMLDialogElement;
  paintExamples(dialog);
  $('help-button').addEventListener('click', () => dialog.showModal());

  // Remember that the help has been seen once it is closed (by any means).
  dialog.addEventListener('close', () => {
    if (!store.data.seenHelp) store.update((save) => (save.seenHelp = true));
  });
  if (!store.data.seenHelp) dialog.showModal();
}
