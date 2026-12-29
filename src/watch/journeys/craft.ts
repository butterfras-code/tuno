import { until, type Script, type Seen, type Stage } from './stage.ts';

const visible = async (stage: Stage, selector: string) => (await stage.see(selector)).filter(item => item.shown);
const left = (item: Seen) => item.x - item.width / 2;
const names = new Map([[1, 'Quarter'], [2, 'Half'], [4, 'Whole']]);

/** Read the blueprint the way a student does. A block starts above a beat and is as long as its beats are wide. */
async function plan(stage: Stage) {
  return until(stage, 'the blueprint', async () => {
    const beats = await visible(stage, '.rc-slot'), blocks = await visible(stage, '.rc-blueprint-host .rc-bp-note, .rc-blueprint-host .rc-bp-rest');
    if (!beats.length || !blocks.length) return;
    return blocks.map(block => {
      const beat = beats.reduce((best, item) => Math.abs(left(item) - left(block)) < Math.abs(left(best) - left(block)) ? item : best);
      const length = names.get(Math.round(block.width / beat.width));
      if (!length || !beat.label) throw Error(`No note for a block ${Math.round(block.width)} wide`);
      return { beat: beat.label, piece: `${length} ${block.classes.includes('rc-bp-rest') ? 'Rest' : 'Note'}` };
    });
  });
}
const pieces = async (stage: Stage) => visible(stage, '.rc-piece');
const remaining = async (stage: Stage) => (await pieces(stage)).reduce((sum, item) => sum + Number(/, (\d+) of/.exec(item.label)?.[1]), 0);

/** Solve blueprints for materials until one upgrade is nearly paid for. Finish the last bar and let the crew build it. */
export const craft: Script = async stage => {
  const place = async ({ beat, piece }: { beat: string; piece: string }, quiet: boolean) => {
    const before = await remaining(stage), choice = (await pieces(stage)).find(item => item.label.startsWith(piece + ','));
    if (!choice) throw Error('No ' + piece + ' to place');
    const width = (await stage.see('html'))[0]!.width;
    const slot = async () => (await visible(stage, '.rc-slot')).find(item => item.label === beat && item.x > 0 && item.x < width);
    // On a phone the other bar can be out of reach of a drag, so tap the piece and then its beat.
    if (quiet || !await slot()) {
      // A piece stays chosen while there are more of it.
      if (!choice.pressed) await stage.press(choice.label, { quiet });
      await stage.press(beat, { quiet });
    } else {
      const hand = await stage.grab(`.rc-piece[data-piece-key="${choice.data.pieceKey}"]`, { quick: true });
      const from = (await pieces(stage)).find(item => item.label === choice.label), to = await slot();
      if (!from || !to) throw Error('Nowhere to put the ' + piece);
      await hand.move(to.x - from.x, to.y - from.y, 620);
      await stage.linger(120);
      await hand.drop();
    }
    await until(stage, `the ${piece} on ${beat}`, async () => await remaining(stage) === before - 1);
  };
  const submit = async (quiet: boolean) => {
    await stage.press('Submit', { quiet });
    await until(stage, 'a right answer', async () => (await visible(stage, '.rc-submit-btn')).some(item => item.text.startsWith('Solved')));
  };
  const build = async () => stage.press((await until(stage, 'enough materials', async () => (await visible(stage, '.rc-build-upgrade-btn'))[0])).text);

  await until(stage, 'the builds', async () => (await visible(stage, '.rc-build-card')).length, 7000);
  const card = (await visible(stage, '.rc-build-card')).find(item => item.label.startsWith(stage.setting('build') + ':'));
  if (!card) throw Error('No build called ' + stage.setting('build'));
  if (!card.pressed) await stage.press(card.label);
  await stage.press('Start building');
  for (const piece of await plan(stage)) await place(piece, true);
  await submit(true);
  await build();
  await stage.press('Reveal now');
  await stage.press('Keep building');
  await stage.press((await visible(stage, '.rc-next-btn'))[0]!.text);
  const blocks = await plan(stage), last = 3;
  for (const piece of blocks.slice(0, -last)) await place(piece, true);
  await stage.open();

  for (const [index, piece] of blocks.slice(-last).entries()) {
    await stage.linger(index ? 200 : 500);
    await place(piece, false);
    if (!index) await stage.reach('placed');
  }
  await stage.linger(400);
  await stage.press('Play response');
  await until(stage, 'the end of the playback', async () => (await visible(stage, 'button[aria-label="Play response"]')).length, 25_000);
  await submit(false);
  await stage.reach('solved');
  await stage.linger(1500);
  await build();
  await until(stage, 'the crew', async () => (await visible(stage, '.rc-crew-stage')).length);
  await stage.reach('building');
  await until(stage, 'the finished build', async () => (await visible(stage, '.rc-upgrade-title')).some(item => item.text === stage.setting('payoff') + '!'));
  await stage.reach('built');
  await stage.linger(2600);
};
