// The Classic look of all five practice buddies: one figure each, played by ./host.js.
import type { Buddy } from '../../../../shared/theme/buddy.ts';
import * as Uno from './uno.js';
import * as Percy from './percy.js';
import * as Trooper from './trooper.js';
import * as Daisy from './daisy.js';
import * as Ollie from './ollie.js';
import { classic } from './host.js';

export const pack: Record<Buddy, ReturnType<typeof classic>> = {
  Uno: classic('Uno', Uno),
  Percy: classic('Percy', Percy),
  Trooper: classic('Trooper', Trooper),
  Daisy: classic('Daisy', Daisy),
  Ollie: classic('Ollie', Ollie),
};
