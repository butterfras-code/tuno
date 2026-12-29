// What they are doing at one moment. `stage` turns the options into a pose for each of them and a frame around them.
import { ICON, PORTRAIT, SOLO, TOGETHER } from './poses.js';
export const durations = Object.freeze({
  idle: 12000, listen: 4000, pitch: 3000, agree: 1600, highFive: 1250, chestBump: 2600, rest: 6000, sleep: 5000, expectant: 3600, skeptical: 3600, concern: 3600, delight: 1600,
  beat: 1000, tap: 420, mischief: 3200, startle: 1500, broadcast: 4000, guard: 3000, throw: 1500, front: 4000, profile: 4000, threeQuarter: 4000,
});
const ALONE = { steph: { portrait: '372 214 400 400', icon: '410 226 300 300' }, carl: { portrait: '260 222 420 420', icon: '340 240 300 300' } };
export function stage(o) {
  if (o.who !== 'pair') return { pose: SOLO, box: ALONE[o.who][o.crop] ?? '0 0 1000 800' };
  const pose = o.crop === 'icon' ? ICON : o.crop === 'portrait' ? PORTRAIT : TOGETHER;
  return { pose, box: pose.box ?? '0 0 1000 800' };
}
