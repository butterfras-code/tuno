import { shown, until, type Script } from '../../watch/journeys/stage.ts';

/** The celebration a teacher calls from the board. It plays itself. The tiger's best moment is 5.6 seconds in. */
export const dream: Script = async stage => {
  await shown(stage, 'the celebration button', '[aria-label="Super celebration"], button[title="Super celebration"]', 7000);
  // Boards celebrate quietly until the teacher asks for the chime. Viewers who leave Watch's sound off never hear it.
  await stage.press('Board menu');
  await stage.press('Options');
  await stage.tick('Celebration sound');
  await stage.press('Close', { within: '[aria-label="Board options"]' });
  await stage.press('Close');
  await stage.open();
  await stage.press('Super celebration', { quiet: true });
  const start = stage.now();
  const celebration = async () => (await stage.see('.celebration'))[0];
  await until(stage, 'the celebration', celebration);
  // Reduced motion shows one picture with its message at once.
  const waits = async () => (await celebration())?.classes.includes('waiting');
  while (await waits() && stage.now() - start < 5600) await stage.pass(30);
  await stage.reach('roar');
  await until(stage, 'the message', async () => !await waits() && (await celebration())?.label, 9000);
  await stage.reach('message');
  await until(stage, 'the end of the celebration', async () => !await celebration(), 12_000);
  await stage.reach('finished');
};
