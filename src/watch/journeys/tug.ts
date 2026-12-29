import { practiceScore, readNote } from './notes.ts';
import { answerButton, isCalled } from './staff.ts';
import { until, type Script } from './stage.ts';

/** Shape a range by hand, color one note, then meet that note in practice. */
export const tug: Script = async stage => {
  const handle = () => until(stage, 'the rope', async () => (await stage.see('.tug-inline .tug-handle')).find(item => item.shown), 7000);
  const size = async () => Number(/range, (\d+) notes/.exec((await handle()).label)?.[1]);
  const sized = (count: number) => until(stage, `a rope of ${count} notes`, async () => await size() === count);
  const lowest = async () => (await stage.see('.tug-inline select[aria-label="Starting pitch"]'))[0]?.value;
  await handle();
  await stage.choose('Part', 'Treble clef');
  await stage.choose('Answer method', 'Note names');
  await stage.open();

  // The ruler under the rope gives the distance of one note at every screen size.
  const marks = (await stage.see('.tug-inline .tug-marks button')).filter(mark => mark.shown);
  const [a, b] = [marks[0]!, marks.at(-1)!];
  const note = (b.x - a.x) / (Number(b.text) - Number(a.text));
  const start = await size(), pitch = await lowest();
  let grip = await stage.grab('.tug-inline .tug-handle');
  await grip.move((13 - start) * note, 0, 900);
  await sized(13);
  await stage.reach('pulled');
  await stage.linger(350);
  await grip.move((8 - start) * note, 0, 700);
  await sized(8);
  await stage.linger(250);
  // Eighteen pixels are one half step.
  await grip.move((8 - start) * note, -56, 600);
  await until(stage, 'a higher starting pitch', async () => await lowest() !== pitch);
  await stage.reach('raised');
  await grip.drop();
  await stage.linger(500);

  const key = stage.setting('key');
  await stage.press('Major key');
  await stage.linger(250);
  await stage.press(key);
  await until(stage, key, async () => (await stage.see('.tug-inline [aria-label="Major key"]')).some(item => item.text.includes(key.split(' ')[0]!)));
  await stage.reach('key');
  await stage.linger(700);

  await stage.press('Edit notes');
  await stage.linger(300);
  await stage.press(stage.setting('add'));
  await until(stage, 'a colored rope', async () => (await stage.see('.tug-inline .tug-yard.edited')).some(item => item.shown));
  await stage.reach('colored');
  await stage.linger(1500);
  await stage.press('Done');
  await stage.linger(300);
  await stage.press('Start Practice');
  let met = false;
  for (let answer = 1; answer <= 12 && !(met && answer > 5); answer++) {
    await stage.linger(answer === 1 ? 500 : 620);
    const asked = await readNote(stage);
    await stage.press(answerButton(asked, 'Note names'));
    await practiceScore(stage, answer, answer);
    if (answer === 1) await stage.reach('reading');
    if (!met && isCalled(asked, stage.setting('add'))) {
      met = true;
      await stage.reach('added-note');
    }
  }
  if (!met) throw Error('the added note never came up');
  await stage.linger(1300);
  await stage.press('Finish');
  await until(stage, 'the results on the rope', async () => (await stage.see('.tug-outro[open] .tug-yard svg')).some(item => item.shown));
  await stage.reach('rope');
};
