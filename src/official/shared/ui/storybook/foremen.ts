// Who stays on site in Rhythm Craft and turns from mood to mood. The others are drawn again for each mood.
import * as Uno from '../uno/story/foreman.js';
import * as Trooper from '../trooper/foreman.js';
import * as Daisy from '../daisy/foreman.js';
import { storyForeman } from '../squirrel-roles.ts';
import type { Cast, Foreman } from './contract.ts';
export const foremen: Cast<Foreman> = { Uno, Trooper, Daisy, Squirrels: storyForeman };
