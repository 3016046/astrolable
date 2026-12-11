/** Shared test helpers: load the generated game-data.json once. */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameData } from '../src/lib/types.ts';

// `npm test` runs `npm run build:data` first, so this file is always fresh.
export const data: GameData = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'public', 'game-data.json'), 'utf8'),
);

export const ids = data.constellations.map((c) => c.id);
export const indexOf = (id: string) => ids.indexOf(id);
export const distance = (a: string, b: string) => data.distances[indexOf(a)][indexOf(b)];
