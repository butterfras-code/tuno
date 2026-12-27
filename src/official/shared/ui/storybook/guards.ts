// Who stands watch in Yard Guard. The others keep their Classic sprites.
import { guard } from '../uno/story/guard.js';
import { GONE, leaves } from '../uno/story/yard.js';
import * as Trooper from '../trooper/guard.js';
import * as Daisy from '../daisy/guard.js';
import type { Cast, Guard } from './contract.ts';
export const guards: Cast<Guard> = { Uno: { guard, leaves, GONE }, Trooper, Daisy };
