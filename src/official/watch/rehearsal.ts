import { shown, until, type Script, type Stage } from '../../watch/journeys/stage.ts';

/** “01:58” in seconds. A long timer shows hours first. */
const seconds = (clock: string) => clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const left = async (stage: Stage) => {
  const pairs = (await stage.see('.time .digits')).filter(item => item.shown);
  return pairs.length ? seconds(pairs.map(item => item.text).join(':')) : undefined;
};
const ringing = async (stage: Stage) => (await stage.see('.alarm-alert[open]')).some(item => item.shown);

/** A teacher sets up a board and starts its timer behind the curtain. Most of the two minutes go by there too. */
export const rehearsal: Script = async stage => {
  const friend = stage.setting('friend'), pet = `button.pet[aria-label="${friend}"]`, from = seconds(stage.setting('from'));
  await shown(stage, 'the empty board', '.dock', 7000);
  await stage.press('Choose a starter');
  await stage.press(stage.setting('starter'));
  await stage.press('Create board');
  await shown(stage, 'the timer', '.time');
  // A full board leaves the dogs no room, so take off what the class does not need yet.
  for (const tool of stage.setting('away').split(', ')) await stage.press('Remove ' + tool);
  // A scrolling board puts the dogs away. Let Arrange frame the timer alone there.
  if ((await stage.see('.board-area.stacked')).length) {
    await stage.press('Remove Announcement');
    await stage.press('Remove');
  }
  await stage.press('Board menu');
  await stage.tick(friend);
  await stage.press('Close');
  await stage.press(stage.setting('minutes') + ' min');
  await stage.choose('Alarm sound', stage.setting('sound'));
  // The alarm takes over the whole screen. Have the same dog bring the news.
  await stage.press((await shown(stage, 'the timer buddy', '.choose-buddy')).label);
  await stage.press(friend, { within: '.faces' });
  await stage.press('All tools');
  await stage.press('Arrange');
  if ((await stage.see('.busy-board[open]')).length) await stage.press('Keep everything');
  await shown(stage, friend, pet);
  await stage.press('Move ' + friend, { keyboard: true });
  await stage.press('Start');
  await until(stage, 'the timer to run', async () => (await stage.see('button')).some(item => item.shown && item.text === 'Pause'));
  // Slower for the last stretch, so that a busy computer does not run past the moment.
  for (const [times, end] of [[40, from + 20], [8, from]] as const) {
    await stage.rush(times);
    await until(stage, 'the last seconds', async () => { const time = await left(stage); return time !== undefined && time <= end; }, 150_000);
  }
  await stage.open();

  await stage.reach('getting-ready');
  await stage.linger(1700);
  const dog = await shown(stage, friend, pet);
  if (!await stage.calm()) {
    const hand = await stage.grab(pet, { quick: true });
    await stage.pass(450); // Any sooner and the hand would carry him instead.
    const reach = dog.width * .2;
    let stroke = 0;
    for (; !await ringing(stage); stroke++) {
      await hand.move(stroke % 2 ? reach : -reach, stroke % 3 ? 0 : -reach / 3, 330);
      if (stroke === 3) await stage.reach('distracted');
      await stage.pass(20);
    }
    await hand.drop();
    // A busy computer gets fewer strokes in before the alarm.
    if (stroke <= 3) await stage.reach('distracted');
  } else {
    await stage.press(friend);
    await stage.pass(1200);
    await stage.reach('distracted');
    await until(stage, 'the end of the timer', () => ringing(stage), (from + 5) * 1000);
  }
  await stage.pass(600);
  await stage.reach('alarm');
  await stage.linger(1500);
  await stage.press('Stop alarm');
  await until(stage, 'quiet', async () => !await ringing(stage));
  await stage.linger(500);
  await stage.press(friend);
  await shown(stage, 'one more', pet + ' [data-pose=catch], ' + pet + '[data-pose=catch]');
  await stage.pass(1200);
  await stage.reach('one-more');
  await stage.linger(1700);
};
