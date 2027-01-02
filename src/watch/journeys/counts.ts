import { shown, until, type Script } from './stage.ts';

/** Choose a counting style and level, count the resulting rhythm, then tap it in time. */
export const counts: Script = async stage => {
  // The page opens at the dig, where the first layer is one hop away.
  // Each edition names its layers after its own character, so read the name.
  const dig = await until(stage, 'the first layer', async () => (await stage.see('button[aria-label^="Dig to "]')).find(item => item.shown && /\D1$/.test(item.label)), 7000);
  const layer = dig.label.slice('Dig to '.length);
  await stage.open();
  await stage.press('Counting options');
  await stage.reach('style');
  await stage.linger(2000);
  await stage.press('Numbers and plus');
  await stage.linger(1400);
  // Keep the layer clear of a phone’s floating Start button, which names the level there.
  await stage.press(dig.label, { center: true });
  await until(stage, 'the first layer', async () => (await stage.see('.dig-sentence strong'))[0]?.text === layer);
  await stage.reach('level');
  await stage.linger(2100);
  await stage.press((await stage.see('.dig-start'))[0]!.text);
  await shown(stage, 'the rhythm', '.notation');
  await stage.linger(950);
  const attacks: number[] = [];
  let beats = 0;
  for (const event of await stage.see('.notation [data-event]')) {
    const beat = beats % 4 + 1, at = ` for entire unit at Measure ${Math.floor(beats / 4) + 1}, beat ${beat}`;
    const length = event.data.value === 'half' ? 2 : 1;
    if (event.data.kind === 'rest') await stage.press('Rest' + at);
    else attacks.push(beats);
    if (length === 2) await stage.press('Connect' + at);
    for (let i = 0; i < length; i++) await stage.press('Enter ' + (beat + i));
    beats += length;
  }
  if (beats !== 8) throw Error('Expected two measures of four beats');
  await stage.reach('counted');
  await stage.press('Check');
  // Uno digs up the rhythm in time, and then the ways to play it wait in the ground.
  await until(stage, 'the whole rhythm', async () => (await stage.see('.deeper-way[data-way=tap]')).some(item => item.shown), 15_000);
  await stage.reach('checked');
  await stage.linger(1500);
  await stage.press('Tap');
  const pad = async () => (await stage.see('.pad'))[0]?.text ?? '';
  const tempo = Number((await stage.see('.score-tempo input'))[0]?.value);
  await stage.press('Performance pad');
  await shown(stage, 'the count-in', '.pad .count-in-display:not([hidden])');
  await stage.reach('counting-in');
  await until(stage, 'the downbeat', async () => (await pad()).includes('Performing'), 7000);
  const downbeat = stage.now();
  for (const attack of attacks) {
    await stage.pass(downbeat + attack * 60_000 / tempo - stage.now());
    await stage.hold('Space');
    await stage.pass(145);
    await stage.release('Space');
  }
  await until(stage, 'the performance results', async () => (await pad()).includes('Reviewing'), 8000);
  await until(stage, 'the result in the dig', async () => (await stage.see('.ending-scores')).some(item => item.shown));
  await stage.reach('played');
};
