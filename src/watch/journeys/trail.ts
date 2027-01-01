import { until, type Script, type Stage } from './stage.ts';

const cents = (hz: number, off: number) => hz * 2 ** (off / 1200);
// Carl ends his whistle on the same sharp note the simulated player starts on.
const first = 466.16;
export const whistle = { hz: cents(first, 36), peak: .0275 };
const text = async (stage: Stage, selector: string) => (await stage.see(selector)).find(item => item.shown)?.text ?? '';

/** Two notes on the Trail. Each starts out of tune, goes a little too far, and settles. The paw prints tell the story. */
export const trail: Script = async stage => {
  await until(stage, 'the tuner', async () => (await stage.see('.tuner-stage')).some(item => item.shown), 7000);
  await stage.press('Trail');
  await stage.open();
  await stage.linger(500);
  // Every size shows Wake while the buddy sleeps. A phone has no second button then.
  await stage.press(await text(stage, '.wake-uno-button'));
  await until(stage, 'the tuner to listen', async () => (await text(stage, '.pitch-feedback')) === 'Play a note.');
  await stage.pass(700);

  const reads = (what: string, words: RegExp) => until(stage, what, async () => words.test(await text(stage, '.pitch-detail')));
  const second = Number(stage.setting('second'));
  // These are lengths of a performance, so a check waits through them too.
  await stage.tone(whistle.hz, 0);
  await reads('a sharp note', /sharp/);
  await stage.reach('sharp');
  await stage.pass(1300);
  await stage.tone(cents(first, 33), 500);
  await stage.pass(500);
  await stage.tone(cents(first, -29), 1500);
  await stage.pass(1500);
  await reads('a flat note', /flat/);
  await stage.reach('too-far');
  await stage.pass(350);
  await stage.tone(cents(first, 1), 900);
  await stage.pass(900);
  await reads('a note in tune', /in tune/);
  await stage.reach('settled');
  await stage.pass(3000);
  await stage.tone(null, 0);
  await stage.pass(500);

  await stage.tone(cents(second, -38), 0);
  await reads('the next note, flat', /flat/);
  await stage.pass(800);
  await stage.tone(cents(second, 7), 1500);
  await stage.pass(1500);
  await stage.tone(cents(second, 0), 600);
  await stage.pass(600);
  await reads('the next note in tune', /in tune/);
  await until(stage, 'a treat for holding it', async () => Number((await stage.see('.hold-progress'))[0]?.value) >= 1, 12_000);
  await stage.reach('treat');
  await stage.pass(1700);
  // The Trail keeps its last eight seconds on screen when the sound stops.
  await stage.tone(null, 0);
  await stage.linger(2600);
};
