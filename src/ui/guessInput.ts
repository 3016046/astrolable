/**
 * The guess box: a text input with an autocomplete list underneath.
 *
 * It follows the WAI-ARIA "combobox with listbox" pattern, so it works with
 * a keyboard and screen readers:
 *   - typing shows matching constellations;
 *   - ↓ / ↑ move through them (the input keeps focus; `aria-activedescendant`
 *     tells screen readers which option is highlighted);
 *   - Enter guesses the highlighted option, or the typed text if none is;
 *   - Escape closes the list.
 * Clicking or tapping an option guesses it too.
 */

import type { Constellation, ConstellationId } from '../lib/types.ts';

export interface GuessInputOptions {
  form: HTMLFormElement;
  input: HTMLInputElement;
  list: HTMLUListElement;
  /** Suggestions for the current text. */
  suggest: (text: string) => Constellation[];
  /** Called with a picked suggestion (an id) or free text. */
  onGuess: (guess: { id: ConstellationId } | { text: string }) => void;
}

export class GuessInput {
  private readonly o: GuessInputOptions;
  private options: Constellation[] = [];
  private active = -1; // index of the highlighted option, −1 = none

  constructor(options: GuessInputOptions) {
    this.o = options;
    const { form, input, list } = options;

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');
    list.setAttribute('role', 'listbox');

    input.addEventListener('input', () => this.update());
    input.addEventListener('keydown', (e) => this.onKey(e));
    // Close the list when focus leaves (but after a click on an option has registered).
    input.addEventListener('blur', () => setTimeout(() => this.close(), 120));

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });

    // `pointerdown` + preventDefault keeps focus in the input (so the
    // phone keyboard stays open) while still picking the option.
    list.addEventListener('pointerdown', (e) => {
      const li = (e.target as HTMLElement).closest('li');
      if (!li) return;
      e.preventDefault();
      this.pick(Number(li.dataset.index));
    });
  }

  set disabled(value: boolean) {
    this.o.input.disabled = value;
    this.o.form.querySelector('button')!.disabled = value;
    if (value) this.close();
  }

  focus(): void {
    this.o.input.focus();
  }

  clear(): void {
    this.o.input.value = '';
    this.close();
  }

  private submit(): void {
    if (this.active >= 0) return this.pick(this.active);
    const text = this.o.input.value.trim();
    if (text) this.o.onGuess({ text });
  }

  private pick(index: number): void {
    const c = this.options[index];
    if (c) this.o.onGuess({ id: c.id });
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (this.options.length === 0) this.update();
      if (this.options.length === 0) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // Wrap around, passing through "nothing highlighted" (−1).
      const n = this.options.length + 1;
      this.setActive(((this.active + 1 + step + n) % n) - 1);
    } else if (e.key === 'Escape') {
      this.close();
    }
  }

  private update(): void {
    this.options = this.o.suggest(this.o.input.value);
    this.active = -1;
    this.render();
  }

  private close(): void {
    this.options = [];
    this.active = -1;
    this.render();
  }

  private setActive(index: number): void {
    this.active = index;
    this.render();
  }

  private render(): void {
    const { input, list } = this.o;
    list.replaceChildren(
      ...this.options.map((c, i) => {
        const li = document.createElement('li');
        li.id = `${list.id}-option-${i}`;
        li.dataset.index = String(i);
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === this.active));
        const name = document.createElement('span');
        name.textContent = c.name;
        const extra = document.createElement('span');
        extra.className = 'option-extra';
        extra.textContent = `${c.id} · ${c.english}`;
        li.append(name, extra);
        return li;
      }),
    );
    const open = this.options.length > 0;
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (this.active >= 0) {
      input.setAttribute('aria-activedescendant', `${list.id}-option-${this.active}`);
      list.children[this.active]?.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }
}
