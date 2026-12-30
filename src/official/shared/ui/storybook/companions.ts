// Who performs in the tuner, in tuNotes and on Show & Tail. The others still use the pack in ../expectant-uno.ts.
import * as Uno from '../uno/story/acting.js';
import * as Trooper from '../trooper/acting.js';
import * as Percy from '../percy/acting.js';
import * as Daisy from '../daisy/acting.js';
import { storyPair } from '../squirrel-performer.ts';
import type { Cast, Companion } from './contract.ts';
export const companions: Cast<Companion> = { Uno, Trooper, Percy, Daisy, Squirrels: storyPair.companion };
