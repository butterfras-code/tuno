import { portrait } from '../src/official/shared/ui/buddies.ts';
import { createYardActors } from '../src/official/apps/tunotes/ui/yard-guard-actors.ts';
import { buddies } from '../src/shared/theme/buddy.ts';
import { getTheme } from '../src/shared/theme/state.ts';
let family = '';
let emblems: string[] = [];
export function artwork() {
  if (emblems.length && family === getTheme()) return emblems;
  family = getTheme();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const c = canvas.getContext('2d')!;
  c.translate(85, 105);
  c.scale(2, 2);
  createYardActors().squirrel(c, 0, false);
  emblems = [...buddies.map((id) => portrait(id, true)), canvas.toDataURL()];
  return emblems;
}
