import { answerButton, readStaff, type SpelledPitch } from './staff.ts';
import { until, type Script, type Stage } from './stage.ts';

const seconds = (clock: string) => clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const says = async (stage: Stage, selector: string) => (await stage.see(selector)).find(item => item.shown)?.text ?? '';

/** Read a few notes slowly behind the curtain, so that the squirrels are winning when it rises. Then read quickly. */
export const yard: Script = async stage => {
  const method = stage.setting('method'), from = seconds(stage.setting('from'));
  const left = async () => seconds(await says(stage, '.yard-hud-timer'));
  const next = (): Promise<SpelledPitch> => until(stage, 'the next note', async () => {
    const staff = (await stage.see('.yard-play .staff-queue')).find(item => item.shown);
    return staff && readStaff(staff.label.replace('Active note: ', ''));
  });
  /** The upgrade's own button, once the pack can pay for it. */
  const offer = async (id: string) => (await stage.see(`.yard-upgrade-btn[data-upgrade=${id}]`)).find(item => item.shown && item.enabled)?.label;
  const dogs = async () => (await stage.see('.yard-dog-slot')).filter(item => item.shown).length;
  const answer = async (quiet: boolean) => stage.press(answerButton(await next(), method), { quiet });
  const buy = async (id: string, quiet = false) => {
    const label = await offer(id);
    if (label) await stage.press(label, { quiet });
    return Boolean(label);
  };

  await until(stage, 'the setup', async () => (await stage.see('.start-split-main')).some(item => item.shown), 7000);
  await stage.press('Start game');
  await until(stage, 'the yard', async () => (await says(stage, '.yard-hud-timer')) !== '', 7000);
  // Time hurries only between answers, and every answer is given, so a slow computer reaches the same moment.
  let faster = false;
  for (let due = await left() - 1; due > from; due -= 2.5) {
    await stage.rush(20);
    await until(stage, 'the game to go on', async () => await left() <= due, 60_000);
    await stage.rush(1);
    await answer(true);
    faster ||= await buy('tempo', true);
  }
  await stage.open();

  const began = await left();
  await answer(false);
  await stage.reach('pressure');
  const few = await dogs();
  let blasted = false;
  for (let pack = few; ;) {
    await stage.pass(300); // The squirrels do not wait for anyone, a check included.
    if (pack < few + 2) {
      if (await buy('ensemble')) {
        await until(stage, 'another dog', async () => await dogs() > pack);
        pack++;
        await stage.reach(pack === few + 1 ? 'recruit' : 'pack');
        await stage.linger(900);
      }
    } else if (began - await left() > 13 && !blasted) {
      blasted = await buy('fortissimo');
      if (blasted) { await stage.reach('blast'); await stage.linger(1500); }
    } else if (blasted && began - await left() > 18) break;
    await answer(false);
  }
  await stage.reach('held');
  await stage.linger(1200);
};
