import { answerButton, readStaff, type SpelledPitch } from './staff.ts';
import { until, type Script, type Stage } from './stage.ts';

/** The note on the staff, read from the page. */
export function readNote(stage: Stage): Promise<SpelledPitch> {
  return until(stage, 'a note on the staff', async () => {
    const staff = (await stage.see('.practice-play:not([hidden]) .staff-panel > .staff')).find(item => item.shown);
    return staff && readStaff(staff.label);
  });
}
const showing = (stage: Stage, what: string, selector: string, text: string) =>
  until(stage, what, async () => (await stage.see(selector)).some(item => item.text.includes(text)));
export const practiceScore = (stage: Stage, correct: number, attempts: number) =>
  showing(stage, `${correct} of ${attempts} correct`, '#practice-counts', `${correct} correct / ${attempts} attempts`);

/** Read ten notes with one honest mistake. The missed note comes back, and the round goes on. */
export const reading: Script = async stage => {
  const method = stage.setting('method'), activity = stage.setting('activity'), preset = stage.setting('preset');
  const challenge = activity === 'Challenge';
  await until(stage, 'the setup', async () => (await stage.see('.tug-inline')).some(item => item.shown), 7000);
  if (challenge) {
    await stage.press('Challenge');
    await stage.press('Goal');
  }
  await stage.choose('Part', stage.setting('part'));
  if (preset) {
    await stage.press('Presets and Custom');
    await stage.press(preset);
    await stage.press('Keep this range');
  }
  await stage.choose('Answer method', method);
  await stage.press('Start ' + activity);
  if (challenge) await stage.press('Ready');
  await stage.open();
  if (challenge) await until(stage, 'the end of the countdown', async () => (await stage.see('.challenge-scene[data-phase=playing]')).length, 8000);
  for (let attempt = 1; attempt <= 11; attempt++) {
    await stage.linger(attempt === 1 ? 200 : attempt === 5 ? 1350 : 700);
    const note = await readNote(stage);
    // F and A are playable in every range here, and one of them is always wrong.
    const guess: SpelledPitch = attempt === 4 ? { letter: note.letter === 'F' ? 'A' : 'F', accidental: 0, octave: 4 } : note;
    await stage.press(answerButton(guess, method));
    const correct = attempt < 4 ? attempt : attempt - 1, streak = attempt < 4 ? attempt : attempt - 4;
    // The tenth correct answer ends a Challenge, and its score leaves with it.
    if (!challenge) await practiceScore(stage, correct, attempt);
    else if (correct < 10) await showing(stage, `${correct} of 10 correct`, '#challenge-stats', `${correct} / 10 correct · ${streak} in a row`);
    if (attempt === 1) await stage.reach('first-answer');
    if (attempt === 4) await stage.reach('miss');
    if (attempt === 5) await stage.reach('recovered');
  }
  if (!challenge) {
    await stage.linger(1600);
    await stage.press('Finish');
    await until(stage, 'the results on the rope', async () => (await stage.see('.tug-outro[open] .tug-yard svg')).some(item => item.shown));
  } else await until(stage, 'the Challenge results', async () => (await stage.see('.challenge-outro[open], #challenge-result:not([hidden]) #challenge-correct')).length);
  await stage.reach('finished');
};
