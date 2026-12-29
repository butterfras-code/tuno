import type { Drummer, Foreman } from './storybook/contract.ts';
import { pair } from './squirrel-performer.ts';
import { snare, stick } from './snare.ts';
import { anchors, grip, type Point, type SquirrelAct, type SquirrelOptions } from './squirrels/index.js';

type Family = NonNullable<SquirrelOptions['family']>;

// One stick per buddy. The drummer supplies the lift of each wrist, including 0 at contact.
// The shared stick's tip is 63 units from the grip. Aim each at its own side of the snare.
function stroke([x, y]: Point, target: number, direction: number, lift: number) {
  const dx = target - x, dy = 705 - y;
  const scale = Math.hypot(dx, dy) / 63;
  const down = Math.atan2(dy, dx) * 180 / Math.PI;
  // Lift into the space between the two faces. Keep the tips apart at rest.
  const ready = direction > 0 ? -49 : 229;
  const angle = down + (ready - down) * lift;
  return `<g transform="translate(${x} ${y}) scale(${scale})">${stick(0, 0, angle)}</g>` +
    grip(direction > 0 ? 'steph' : 'carl', [x, y], direction > 0 ? angle : angle - 180);
}
function drummer(family: Family): Drummer {
  const scene = family === 'classic' ? 'squirrels/classic-drum' : 'squirrels/drum';
  const options = { family, act: 'front', still: true, working: 'drum' } as const;
  let wrists: ReturnType<typeof anchors>;
  const draw: Drummer = ({ left = 1, right = 1, blink } = {}) => {
    wrists ??= anchors(options);
    const a = wrists.steph!.far, b = wrists.carl!.far, center = (a[0] + b[0]) / 2;
    // The shared kit's head is at (160,130). Leave room below the feet for the base of the drum.
    const drum = `<g transform="translate(${center} 705) scale(2.5) translate(-160 -130)">${snare}</g>`;
    const props = drum + stroke(a, center - 24, 1, left) + stroke(b, center + 24, -1, right);
    return pair(family, scene, { ...options, blink }, props).replace('viewBox="0 0 1000 800"', 'viewBox="0 64 1000 850"');
  };
  return Object.assign(draw, { frameGap: 24 });
}

const moods: Record<string, SquirrelAct> = {
  idle: 'front', focused: 'listen', anticipate: 'expectant', encourage: 'agree',
  happy: 'delight', excited: 'delight', celebrate: 'delight',
};
function foreman(family: Family): Foreman {
  const scene = family === 'classic' ? 'squirrels/classic-foreman' : 'squirrels/foreman';
  // The tools belong to the front stance. The seven moods change expressions and handle angles.
  const { steph, carl } = anchors({ act: 'front', still: true });
  return {
    frameGap: 32,
    attitude: (mood) => ({ angle: mood === 'focused' ? 9 : mood === 'anticipate' ? -12 : 0 }),
    lively: (mood) => ({ celebrate: 1, excited: .8, happy: .4 }[mood] ?? 0),
    foreman({ tool, helmet, mood = 'idle', pose, time = 0, bounce = 0, blink }) {
      const act = moods[mood] ?? 'front';
      const angle = (pose as { angle?: number } | undefined)?.angle ?? 0;
      const lift = bounce * Math.sin(time * .0075);
      const hat = ([x, y]: Point) => `<g transform="translate(${x} ${y + 18}) scale(.78)">${helmet}</g>`;
      const hats = `<g id="uno-hat">${hat(steph!.crown)}${hat(carl!.crown)}</g>`;
      const turn = angle - 12 * lift;
      const held = `<g id="uno-tool" transform="translate(${steph!.far.join(' ')}) rotate(${turn}) scale(-.86 .86)">${tool}</g>`;
      return pair(family, scene, { act, still: true, working: 'crew', blink }, hats + held + grip('steph', steph!.far, turn));
    },
  };
}

export const storyDrummer = drummer('storybook');
export const classicDrummer = drummer('classic');
export const storyForeman = foreman('storybook');
export const classicForeman = foreman('classic');
