// Who keeps the beat in UnoMet from one drawing. The others move their own tail and head in ../../../ui/beat-dog.ts.
import { beat as Uno } from '../uno/story/beat.js';
import { beat as Trooper } from '../trooper/beat.js';
import { beat as Daisy } from '../daisy/beat.js';
import { storyPair } from '../squirrel-performer.ts';
import type { Beat, Cast } from './contract.ts';
export const beats: Cast<Beat> = { Uno, Trooper, Daisy, Squirrels: storyPair.beat };
