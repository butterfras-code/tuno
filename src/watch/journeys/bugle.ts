import { until, type Grip, type Script, type Stage } from './stage.ts';

const beat = 300;
/** First Call, which also sends racehorses to the gate. A bugle has no valves, so it is all partials: G, C, E and high G
 * are the third to the sixth. Each length is in beats. */
const call = [[3, .5], [4, .5], [5, .5], [6, 1], [6, .5], [6, .5], [5, 1], [5, .5], [5, .5], [4, 1], [5, 1], [4, 1], [3, 1.6]] as const;
const answer = [[3, .5], [4, .5], [5, .5], [6, 1], [6, .5], [6, .5], [5, 1], [5, .5], [5, .5], [4, 1], [3, .5], [3, .5], [4, 2.4]] as const;

const reading = async (stage: Stage) => (await stage.see('.explorer-reading')).find(item => item.shown)?.text ?? '';
async function tap(stage: Stage, key: string, ms: number) {
  await stage.hold(key);
  // A held partial is the air, so the length held is the length heard.
  await stage.pass(ms * .8);
  await stage.release(key);
  await stage.pass(ms * .2);
}

/** Play a bugle call on one fingering, then again with a valve down. Then hand it to an instrument that slides. */
export const bugle: Script = async stage => {
  await until(stage, 'the instruments', async () => (await stage.see('.explorer select')).some(item => item.shown), 7000);
  await stage.choose('Instrument', stage.setting('first'));
  await until(stage, 'the partials', async () => (await stage.see('.partial-rail')).some(item => item.shown));
  await stage.hands(['Valve 1', 'Valve 2', 'Valve 3']);
  await stage.open();
  await stage.linger(300);
  for (const [partial, length] of call) await tap(stage, String(partial), length * beat);
  await until(stage, 'the last note of the call', async () => (await reading(stage)).includes('Open · Partial 3'));
  await stage.reach('call');
  await stage.linger(700);

  await stage.hold('j');
  await stage.hold('k');
  await until(stage, 'two valves', async () => (await reading(stage)).includes('1 + 2'));
  await stage.linger(500);
  await stage.reach('lowered');
  for (const [partial, length] of answer) await tap(stage, String(partial), length * beat);
  await stage.release('j');
  await stage.release('k');
  await stage.linger(500);

  await stage.choose('Instrument', stage.setting('second'));
  const stops = await until(stage, 'the slide', async () => {
    const found = (await stage.see('.slide-rail > span')).filter(item => item.shown);
    return found.length === 7 && found;
  });
  await stage.reach('slide');
  await stage.linger(900);
  const middle = stops[3]!;
  const to = (hand: Grip, stop: number, ms: number) => hand.move(stops[stop - 1]!.x - middle.x, stops[stop - 1]!.y - middle.y, ms);
  const settled = (position: number) => until(stage, 'position ' + position, async () => (await stage.see('.slide-rail'))[0]?.data !== undefined &&
    (await reading(stage)).includes('Position ' + position));
  const hand = await stage.grab('.slide-rail');
  await to(hand, 1, 500);
  await settled(1);
  // Keep blowing while the arm moves. Letting go of the partial would be silence.
  await stage.hold('u');
  await stage.linger(250);
  for (let position = 2; position <= 7; position++) {
    await to(hand, position, 170);
    await settled(position);
    await stage.linger(120);
  }
  await stage.reach('farthest');
  await to(hand, 1, 650);
  await settled(1);
  await stage.linger(300);
  await stage.release('u');
  await hand.drop();
  await stage.linger(1100);
};
