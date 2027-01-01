import { names } from '../shared/brand/names.ts';

/** The apps that Watch can show. */
export const areas = {
  /** `page` is the ordinary app, where checks perform a journey. `frame` is its isolated copy for Watch. */
  notes: { name: names.tunotes, page: '/notes/', frame: '/watch/notes/' },
  tune: { name: names.tuno, page: '/tune/', frame: '/watch/tune/' },
  board: { name: names.board, page: '/board/', frame: '/watch/board/' },
  rhythm: { name: names.rhythm, page: '/rhythm/', frame: '/watch/rhythm/' },
} as const;
export type Area = keyof typeof areas;
