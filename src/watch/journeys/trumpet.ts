import { shown, until, type Key, type Script } from './stage.ts';

// Written treble positions in this fixed lesson. Lifting everything plays Open (B03).
const valves = new Map<string, readonly Key[]>([
  ['first space from bottom', ['j']],
  ['first line from bottom', ['j', 'k']],
  ['2 half-space steps below staff', []],
  ['1 half-space steps below staff', ['j', 'l']],
]);

/** The app's own four-note warm-up. */
export const trumpet: Script = async stage => {
  await stage.press('Input method: Note Names');
  await stage.press('Fingering');
  await stage.press('Try fingerings');
  await stage.press(stage.setting('instrument'));
  const hand = await shown(stage, 'the hand', '.warm-up .hand-stage', 7000);
  if (hand.data.phase === 'rest') await stage.press('Place them for me');
  await stage.hands(['Valve 1', 'Valve 2', 'Valve 3']);
  await stage.open();
  let held: readonly Key[] = [];
  const change = async (next: readonly Key[]) => {
    for (const key of held) if (!next.includes(key)) await stage.release(key);
    for (const key of next) if (!held.includes(key)) await stage.hold(key);
    held = next;
  };
  for (let count = 1; count <= 4; count++) {
    await stage.linger(count === 1 ? 500 : 1300);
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
