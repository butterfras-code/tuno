// The Classic look of every practice buddy. The original five share ./host.js.
import type { Buddy } from '../../../../shared/theme/buddy.ts';
import * as Uno from './uno.js';
import * as Percy from './percy.js';
import * as Trooper from './trooper.js';
import * as Daisy from './daisy.js';
import * as Ollie from './ollie.js';
import { classicPair } from '../squirrel-performer.ts';
import { classic } from './host.js';

type Classic = ReturnType<typeof classic>;
type Member = Omit<Classic, 'guard'> & Partial<Pick<Classic, 'guard'>>;
export const pack = {
  Uno: classic('Uno', Uno),
  Percy: classic('Percy', Percy),
  Trooper: classic('Trooper', Trooper),
  Daisy: classic('Daisy', Daisy),
  Ollie: classic('Ollie', Ollie),
  Squirrels: classicPair,
} satisfies Record<Buddy, Member>;
