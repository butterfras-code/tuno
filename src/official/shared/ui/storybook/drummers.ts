// Who plays the snare from one drawing. The others lend their portrait to the shared arms in ../drummer.ts.
import { drummer as Uno } from '../uno/story/drum.js';
import { drummer as Trooper } from '../trooper/drum.js';
import { drummer as Daisy } from '../daisy/drum.js';
import { storyDrummer } from '../squirrel-roles.ts';
import type { Cast, Drummer } from './contract.ts';
export const drummers: Cast<Drummer> = { Uno, Trooper, Daisy, Squirrels: storyDrummer };
