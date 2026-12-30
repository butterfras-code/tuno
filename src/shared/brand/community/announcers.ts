import type { Announcers } from '../../../watch/interlude.ts';

/** Without announcers, the filmstrip introduces the next demonstration. An edition can bring its own. */
export const announcers: (() => Announcers) | undefined = undefined;
