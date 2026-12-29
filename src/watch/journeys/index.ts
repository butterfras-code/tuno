import { counts } from './counts.ts';
import { dream } from './dream.ts';
import { reading } from './notes.ts';
import type { Script } from './stage.ts';
import { trumpet } from './trumpet.ts';
import { tug } from './tug.ts';

/** The catalog describes a journey. This says how it goes. */
export const scripts: Readonly<Record<string, Script>> = {
  'chromatic-tug': tug,
  'note-names': reading,
  'trumpet-warm-up': trumpet,
  'bass-fixed-do': reading,
  'piano-challenge': reading,
  'big-dream': dream,
  'count-then-play': counts,
};
