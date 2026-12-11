/**
 * Pieces shared by both modes: the day clock (countdowns + "new puzzle"
 * banner), the Share button behaviour, and the statistics dialog.
 */

import type { Stats } from '../game/stats.ts';
import { copyText } from '../game/share.ts';
import { formatCountdown, localIsoDate, msUntilNextPuzzle } from '../lib/daily.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * One timer drives every countdown on the page AND the new-day check, so
 * they can never disagree. If the page stays open past midnight, today's
 * puzzles are over: we show the banner and every countdown says "ready now".
 * We also check when the tab becomes visible again, because phones pause
 * timers in background tabs.
 */
export function startDayClock(): void {
  const startedOn = localIsoDate(new Date());
  let newDay = false;
  const tick = () => {
    if (newDay) return;
    const now = new Date();
    if (localIsoDate(now) !== startedOn) {
      newDay = true;
      $('new-day').hidden = false;
      for (const p of document.querySelectorAll('.countdown')) p.textContent = 'A new puzzle is ready now!';
      return;
    }
    const left = formatCountdown(msUntilNextPuzzle(now));
    for (const span of document.querySelectorAll('.countdown-time')) span.textContent = left;
  };
  tick();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick();
  });
  $('new-day-button').addEventListener('click', () => location.reload());
}

/** Copy the share text and say how it went in `feedback`. */
export async function shareWithFeedback(text: string, feedback: HTMLElement): Promise<void> {
  if (await copyText(text)) {
    feedback.textContent = 'Copied to clipboard!';
    return;
  }
  // Couldn't copy: show the text so it can be copied by hand.
  const pre = document.createElement('pre');
  pre.className = 'share-fallback';
  pre.textContent = text;
  feedback.replaceChildren("Couldn't copy automatically. Here's your result:", pre);
}

export interface StatsView {
  title: string;
  /** Heading above the bar chart, e.g. "Guesses needed". */
  chartTitle: string;
  stats: Stats;
  /** Is today's game over (won or lost)? Then the dialog offers Share. */
  finished: boolean;
  shareText: () => string;
}

export class StatsDialog {
  private readonly dialog = $<HTMLDialogElement>('stats-dialog');
  private shareText: () => string = () => '';

  constructor(persistent: boolean) {
    $('storage-warning').hidden = persistent;
    $('dialog-share-button').addEventListener('click', () =>
      shareWithFeedback(this.shareText(), $('dialog-share-feedback')),
    );
  }

  open(view: StatsView): void {
    const { stats } = view;
    this.shareText = view.shareText;
    $('stats-heading').textContent = view.title;
    $('distribution-heading').textContent = view.chartTitle;
    $('dialog-share-feedback').textContent = '';

    $('stats-grid').replaceChildren(
      ...[
        ['Played', stats.played],
        ['Win %', stats.winPercent],
        ['Current streak', stats.currentStreak],
        ['Best streak', stats.maxStreak],
      ].map(([label, value]) => {
        const div = document.createElement('div');
        const dd = document.createElement('dd');
        dd.textContent = String(value);
        const dt = document.createElement('dt');
        dt.textContent = String(label);
        div.append(dd, dt);
        return div;
      }),
    );

    // Bars scaled to the biggest bucket. The count is always written on the bar.
    const max = Math.max(1, ...stats.distribution.map((b) => b.count));
    $('distribution').replaceChildren(
      ...stats.distribution.map((b) => {
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.className = 'bar-label';
        label.textContent = b.label;
        const bar = document.createElement('span');
        bar.className = 'bar' + (b.label === stats.todayBucket ? ' today' : '');
        bar.style.width = `${Math.max(8, (b.count / max) * 100)}%`;
        bar.textContent = String(b.count);
        li.setAttribute('aria-label', `${b.label}: ${b.count} ${b.count === 1 ? 'win' : 'wins'}`);
        li.append(label, bar);
        return li;
      }),
    );

    $('dialog-results').hidden = !view.finished;
    if (!this.dialog.open) this.dialog.showModal();
  }
}
