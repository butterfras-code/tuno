import type { Drummer, Foreman } from './storybook/contract.ts';
import { pair } from './squirrel-performer.ts';
import { snare, stick } from './snare.ts';
import { anchors, type Point, type SquirrelAct, type SquirrelOptions } from './squirrels/index.js';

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
  return `<g transform="translate(${x} ${y}) scale(${scale})">${stick(0, 0, angle)}</g>`;
}
function drummer(family: Family): Drummer {
  const scene = family === 'classic' ? 'squirrels/classic-drum' : 'squirrels/drum';
  const options = { family, act: 'front', still: true } as const;
  let wrists: ReturnType<typeof anchors>;
  return ({ left = 1, right = 1 } = {}) => {
    wrists ??= anchors(options);
    const a = wrists.steph!.far, b = wrists.carl!.far, center = (a[0] + b[0]) / 2;
    // The shared kit's head is at (160,130). Leave room below the feet for the base of the drum.
    const drum = `<g transform="translate(${center} 705) scale(2.5) translate(-160 -130)">${snare}</g>`;
    const props = drum + stroke(a, center - 24, 1, left) + stroke(b, center + 24, -1, right);
    return pair(family, scene, options, props).replace('viewBox="0 0 1000 800"', 'viewBox="0 64 1000 850"');
  };
}

const moods: Record<string, SquirrelAct> = {
  idle: 'front', focused: 'listen', anticipate: 'expectant', encourage: 'agree',
  happy: 'delight', excited: 'delight', celebrate: 'delight',
};
function foreman(family: Family): Foreman {
  const scene = family === 'classic' ? 'squirrels/classic-foreman' : 'squirrels/foreman';
  const places = new Map<SquirrelAct, ReturnType<typeof anchors>>();
  return {
    attitude: (mood) => ({ angle: mood === 'focused' ? 9 : mood === 'anticipate' ? -12 : 0 }),
    lively: (mood) => ({ celebrate: 1, excited: .8, happy: .4 }[mood] ?? 0),
    foreman({ tool, helmet, mood = 'idle', pose, time = 0, bounce = 0 }) {
      const act = moods[mood] ?? 'front', options = { family, act, still: true };
      if (!places.has(act)) places.set(act, anchors(options));
      const { steph, carl } = places.get(act)!;
      const angle = (pose as { angle?: number } | undefined)?.angle ?? 0;
      const lift = bounce * Math.sin(time * .0075);
      const size = Math.min(.78, (carl!.crown[0] - steph!.crown[0]) / 285);
      const hat = ([x, y]: Point) => `<g transform="translate(${x} ${y + 18}) scale(${size})">${helmet}</g>`;
      const hats = `<g id="uno-hat">${hat(steph!.crown)}${hat(carl!.crown)}</g>`;
      const held = `<g id="uno-tool" transform="translate(${steph!.far.join(' ')}) rotate(${angle - 12 * lift}) scale(-.86 .86)">${tool}</g>`;
      return pair(family, scene, options, hats + held);
    },
  };
}

export const storyDrummer = drummer('storybook');
export const classicDrummer = drummer('classic');
export const storyForeman = foreman('storybook');
export const classicForeman = foreman('classic');
