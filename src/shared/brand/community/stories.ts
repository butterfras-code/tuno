import type { Journey } from '../../../watch/catalog.ts';
import type { Script } from '../../../watch/journeys/stage.ts';

/** Watch shows every activity without these. An edition with characters of its own can tell its stories here. */
export const stories: readonly Journey[] = [];
export const storyScripts: Readonly<Record<string, Script>> = {};
