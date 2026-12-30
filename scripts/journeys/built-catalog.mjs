/** The journeys in the build that is being checked. Community has no stories: see src/shared/brand/artwork.json. */
import { stories } from '../../src/official/watch/stories.ts';
import * as whole from '../../src/watch/catalog.ts';
import * as program from '../../src/watch/program.ts';
import { community } from '../built-brand.mjs';

const present = list => community ? list.filter(journey => !stories.includes(journey)) : list;
export const catalog = present(whole.catalog);
export const playlist = mode => present(program.playlist(mode));
