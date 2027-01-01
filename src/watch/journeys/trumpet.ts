import { shown, until, type Key, type Script, type Spot, type Stage } from './stage.ts';

// Written treble positions in this fixed lesson. Lifting everything plays Open (B03).
const valves = new Map<string, readonly Key[]>([
  ['first space from bottom', ['j']],
  ['first line from bottom', ['j', 'k']],
  ['2 half-space steps below staff', []],
  ['1 half-space steps below staff', ['j', 'l']],
]);

/** Three fingertips of a right hand: low on the screen, or beside the music on a phone lying on its side. */
async function fingertips(stage: Stage): Promise<Spot[]> {
  // The hand screen fills the window.
  const { x, y } = await shown(stage, 'the hand screen', '.warm-up .hand-stage'), width = x * 2, height = y * 2;
  if (width > height && height < 500) return [0, 1, 2].map(i => ({ x: width - 74 - [0, 18, 16][i]!, y: height * .56 + (i - 1) * 80 }));
  const middle = width > height ? width * .68 : width / 2;
  return [0, 1, 2].map(i => ({ x: middle + (i - 1) * 82, y: height * .76 - [0, 18, 16][i]! }));
}
/** The app notices the hand by itself. It answers when it has every finger, and again when they lift. */
async function rest(stage: Stage, tips: readonly Spot[], look: number) {
  const hand = await stage.rest('.warm-up .hand-stage', tips);
  await until(stage, 'the app to notice the hand', async () => (await stage.see('.warm-up .hand-prompt')).some(item => item.text.startsWith('Got it.')));
  await stage.linger(look);
  await hand.lift();
  await until(stage, 'valves under the fingers', async () => (await stage.see('.warm-up .hand-stage')).some(item => item.data.phase === 'play'));
}

/** The app's own four-note warm-up, beginning with the hand that finds its place. */
export const trumpet: Script = async stage => {
  await stage.press('Input method: Note Names');
  await stage.press('Fingering');
  await stage.press('Try fingerings');
  await stage.press(stage.setting('instrument'));
  const hand = await shown(stage, 'the hand', '.warm-up .hand-stage', 7000);
  const tips = await fingertips(stage);
  // Without a touchscreen the valves are there already. Touch it once, and the app offers to fit a hand there too.
  if (hand.data.phase !== 'rest') {
    await rest(stage, tips, 0);
    await stage.press('Fit my hand');
  }
  await stage.open();
  await stage.linger(500);
  await rest(stage, tips, 1100);
  await stage.hands(['Valve 1', 'Valve 2', 'Valve 3']);
  await stage.reach('hand');
  let held: readonly Key[] = [];
  const change = async (next: readonly Key[]) => {
    for (const key of held) if (!next.includes(key)) await stage.release(key);
    for (const key of next) if (!held.includes(key)) await stage.hold(key);
    held = next;
  };
  for (let count = 1; count <= 4; count++) {
    await stage.linger(count === 1 ? 800 : 1300);
    const next = await until(stage, `note ${count} of the warm-up`, async () => {
      const label = (await stage.see('.warm-up-staff'))[0]?.label ?? '';
      const [, number, place] = /^treble clef\. Note (\d) of 4, ([^.]+)\./.exec(label) ?? [];
      if (Number(number) !== count) return;
      const fingers = valves.get(place!);
      if (!fingers) throw Error('Unexpected warm-up note: ' + label);
      return { fingers };
    });
    await change(next.fingers);
    await until(stage, `credit for note ${count}`, async () => (await stage.see('.warm-up-note.is-done')).length === count);
    const moment = [, 'first-valve', 'two-valves', 'open'][count];
    if (moment) await stage.reach(moment);
  }
  await stage.linger(650);
  await change([]);
  await stage.reach('finished');
};
