import { storyScripts } from '../../official/watch/stories.ts';
import { bugle } from './bugle.ts';
import { counts } from './counts.ts';
import { craft } from './craft.ts';
import { merge } from './merge.ts';
import { reading } from './notes.ts';
import type { Script } from './stage.ts';
import { trail } from './trail.ts';
import { trumpet } from './trumpet.ts';
import { tug } from './tug.ts';
import { yard } from './yard.ts';

/** The catalog describes a journey. This says how it goes. */
export const scripts: Readonly<Record<string, Script>> = {
  'chromatic-tug': tug,
  'note-names': reading,
  'trumpet-warm-up': trumpet,
  'bass-fixed-do': reading,
  'piano-challenge': reading,
  'yard-guard': yard,
  'mutt-merge': merge,
  'bugle-call': bugle,
  'tuner-trail': trail,
  ...storyScripts,
  'rhythm-craft': craft,
  'count-then-play': counts,
};
