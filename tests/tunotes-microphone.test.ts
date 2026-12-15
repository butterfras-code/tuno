import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIC_SEQUENCE_GLITCH_GRACE_MS,
  MIC_SEQUENCE_HOLD_MS,
  MIC_SEQUENCE_SUSTAIN_TOLERANCE_CENTS,
  MIC_SEQUENCE_TRANSITION_BLANK_MS,
  MIC_SEQUENCE_UNEXPECTED_HOLD_MS,
  MicrophoneHold,
  microphoneTranspositions,
} from '../src/apps/tunotes/engine/microphone.ts';
import { noteFrequency, writtenToConcert } from '../src/music/pitch.ts';
import { instruments, presets } from '../src/apps/tunotes/domain/presets.ts';

const hold = (policy: MicrophoneHold, note: number, offset = 0, start = 0) => {
  let result;
  for (const t of [0, 75, 150, 225, 300]) result = policy.update(start + t, noteFrequency(note), offset);
  return result!;
};
test('written middle C requires the correct sounding octave for every instrument group', () => {
  assert.deepEqual(microphoneTranspositions.map(t => writtenToConcert(60, t.offset)), [60, 58, 53, 51, 48, 46, 39]);
  for (const { offset } of microphoneTranspositions) {
    assert.equal(hold(new MicrophoneHold(), 60 - offset, offset).answer, 60);
    assert.equal(hold(new MicrophoneHold(), 72 - offset, offset).answer, 72);
  }
});
test('requires 300 continuous milliseconds; does not repeatedly submit a held note', () => {
  const policy = new MicrophoneHold();
  for (const time of [0, 70, 140, 210, 299]) assert.equal(policy.update(time, 440, 0).answer, undefined);
  assert.equal(policy.update(300, 440, 0).answer, 69);
  policy.reset(); // New prompt must not reuse a sustained answer.
  assert.equal(hold(policy, 69, 0, 375).answer, undefined);
  policy.update(700, null, 0, true, true);
  assert.equal(hold(policy, 69, 0, 775).answer, undefined, 'a brief quiet gap does not rearm');
});

test('counted notes survive missing, unreliable, out-of-tune and momentarily different readings across prompts', () => {
  for (const enabled of [true, false]) for (const glitch of [null, NaN, 440 * 2 ** (41 / 1200), noteFrequency(70), noteFrequency(81)]) {
    const policy = new MicrophoneHold();
    assert.equal(hold(policy, 69).answer, 69);
    policy.reset(); // Feedback/new prompt.
    policy.update(375, glitch, 0, enabled);
    policy.reset();
    assert.equal(hold(policy, 69, 0, 450).answer, undefined, `glitch ${glitch}`);
    policy.reset();
    assert.equal(hold(policy, 69, 0, 825).answer, undefined, 'later prompts still cannot reuse the note');
  }
});

test('a stable different pitch counts without silence and becomes the new blocked note', () => {
  const policy = new MicrophoneHold();
  assert.equal(hold(policy, 69).answer, 69);
  policy.reset();
  for (const time of [375, 450, 525, 600, 674]) assert.equal(policy.update(time, noteFrequency(71), 0).answer, undefined);
  assert.equal(policy.update(675, noteFrequency(71), 0).answer, 71);
  policy.reset();
  assert.equal(hold(policy, 71, 0, 750).answer, undefined);
  assert.equal(hold(policy, 69, 0, 1125).answer, 69, 'returning to the earlier pitch is a new note');
});

test('250 ms of confirmed quiet rearms a repeated pitch, including release during feedback', () => {
  const policy = new MicrophoneHold();
  assert.equal(hold(policy, 69).answer, 69);
  for (const time of [375, 450, 525, 600, 624, 625]) {
    policy.reset(); // Locked UI renders must not restart the release timer.
    policy.update(time, null, 0, false, true);
  }
  for (const time of [700, 775, 850, 925, 999]) assert.equal(policy.update(time, 440, 0).answer, undefined);
  assert.equal(policy.update(1000, 440, 0).answer, 69, 'a fresh full hold is required after release');
});

test('release must be continuous quiet evidence, never unreliable readings or an analysis gap', () => {
  for (const [time, frequency, quiet] of [[550, null, false], [550, 440, false], [800, null, true]] as const) {
    const policy = new MicrophoneHold();
    hold(policy, 69);
    policy.update(375, null, 0, true, true);
    policy.update(450, null, 0, true, true);
    policy.update(time, frequency, 0, true, quiet);
    policy.update(time + 75, null, 0, true, true);
    assert.equal(hold(policy, 69, 0, time + 150).answer, undefined);
  }
  const policy = new MicrophoneHold();
  hold(policy, 69);
  for (const time of [375, 450, 525, 600, 675, 750]) policy.update(time, null, 0);
  assert.equal(hold(policy, 69, 0, 825).answer, undefined, 'missing pitches alone never prove release');
});

test('a short quiet gap cannot accumulate across returns to a held pitch', () => {
  const policy = new MicrophoneHold();
  hold(policy, 69);
  for (const start of [375, 975, 1575]) {
    for (const time of [start, start + 75, start + 150, start + 249]) policy.update(time, null, 0, true, true);
    assert.equal(hold(policy, 69, 0, start + 250).answer, undefined);
  }
});

test('locked pitch changes cannot answer or rearm; explicit capture reset clears the latch', () => {
  const policy = new MicrophoneHold();
  hold(policy, 69);
  for (const time of [375, 450, 525, 600, 675]) assert.equal(policy.update(time, noteFrequency(71), 0, false).answer, undefined);
  assert.equal(hold(policy, 69, 0, 750).answer, undefined);
  policy.clear();
  assert.equal(hold(policy, 69, 0, 1125).answer, 69);
});
test('silence, tolerance excursions, pitch changes and stale frames restart the hold', () => {
  for (const interruption of [null, 440 * 2 ** (41 / 1200), noteFrequency(70), NaN]) {
    const policy = new MicrophoneHold();
    policy.update(0, 440, 0); policy.update(100, 440, 0);
    policy.update(150, interruption, 0);
    assert.equal(policy.update(200, 440, 0).answer, undefined);
    assert.equal(policy.update(300, 440, 0).answer, undefined);
    assert.equal(policy.update(400, 440, 0).answer, undefined);
    assert.equal(policy.update(500, 440, 0).answer, 69);
  }
  const policy = new MicrophoneHold();
  policy.update(0, 440, 0);
  assert.equal(policy.update(300, 440, 0).progress, 0);
  assert.equal(policy.update(400, 440, 0, false).answer, undefined);
  assert.equal(policy.update(450, 440, 0).progress, 0);
});

test('beginner tolerance accepts pitches up to 40 cents flat or sharp', () => {
  for (const cents of [-40, -35, 35, 40, -41, 41]) {
    const policy = new MicrophoneHold();
    let result;
    for (const time of [0, 75, 150, 225, 300]) result = policy.update(time, 440 * 2 ** (cents / 1200), 0);
    assert.equal(result!.answer, Math.abs(cents) <= 40 ? 69 : undefined, `${cents} cents`);
  }
});

test('timed prompts require a fresh note after a count-in or incomplete previous hold', () => {
  const policy = new MicrophoneHold();
  policy.update(0,440,0,false);
  policy.beginWindow();
  assert.equal(hold(policy,69,0,10).answer,undefined);
  policy.update(350,noteFrequency(70),0);
  policy.beginWindow();
  assert.equal(hold(policy,70,0,400).answer,undefined);
  for (const time of [750, 825, 900, 975, 1000]) policy.update(time, null, 0, true, true);
  assert.equal(hold(policy,70,0,1050).answer,70);
});

test('adaptive ambient noise floor releases a counted note above 0.005 RMS without trusting loud noise', () => {
  const policy = new MicrophoneHold();
  // Learn steady room hum around 0.010 RMS (above the hardcoded 0.005 gate).
  for (let t = 0; t <= 100; t += 25) policy.update(t, null, 0, false, false, 0.01);
  // Play A4 at 0.14 RMS.
  let submitted;
  for (let t = 125; t <= 425; t += 25) submitted = policy.update(t, 440, 0, true, false, 0.14);
  assert.equal(submitted!.answer, 69);
  policy.reset();
  // Loud unreliable noise (0.115 RMS, as in white-noise tests) must NOT release the latch.
  for (let t = 450; t <= 850; t += 25) policy.update(t, null, 0, true, false, 0.115);
  assert.equal(hold(policy, 69, 0, 875).answer, undefined, 'loud unreliable noise cannot prove release');
  // Dropping back to the learned room floor (0.010 RMS) for 250 ms cleanly rearms the pitch.
  for (let t = 1200; t <= 1450; t += 25) policy.update(t, null, 0, true, false, 0.01);
  let rearmed;
  for (let t = 1475; t <= 1775; t += 25) rearmed = policy.update(t, 440, 0, true, false, 0.14);
  assert.equal(rearmed!.answer, 69, 'returning to room noise floor releases the note');
});

test('clearSubmission unblocks a repeating round opener while preserving ambient noise calibration', () => {
  const policy = new MicrophoneHold();
  for (let t = 0; t <= 75; t += 25) policy.update(t, null, 2, false, false, 0.012);
  let r;
  for (let t = 100; t <= 400; t += 25) r = policy.update(t, noteFrequency(58), 2, true, false, 0.16);
  assert.equal(r!.answer, 60);
  // Round transition clears the previous round latch even without dead silence.
  policy.clearSubmission();
  for (let t = 425; t <= 725; t += 25) r = policy.update(t, noteFrequency(58), 2, true, false, 0.16);
  assert.equal(r!.answer, 60);
});

test('sequence hold confirms expected notes quickly, absorbs brief glitches, blanks transitions, and delays wrong notes', () => {
  let expected: number | undefined = 60; // Written C4 on Bb clarinet (sounding Bb3 = 58)
  const policy = new MicrophoneHold({
    holdMs: MIC_SEQUENCE_HOLD_MS,
    unexpectedHoldMs: MIC_SEQUENCE_UNEXPECTED_HOLD_MS,
    glitchGraceMs: MIC_SEQUENCE_GLITCH_GRACE_MS,
    sustainToleranceCents: MIC_SEQUENCE_SUSTAIN_TOLERANCE_CENTS,
    transitionBlankMs: MIC_SEQUENCE_TRANSITION_BLANK_MS,
    expectedNote: () => expected,
  });
  // Expected note with a single dropped frame and a brief +46c vibrato excursion still completes cleanly
  // without crediting the dropped frame toward the 180 ms hold requirement.
  let t = 0, result;
  const frames = [
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58) * 2 ** (46 / 1200), // Within sustain hysteresis (<= 48c)
    null, // Single dropped frame absorbed by glitchGraceMs without resetting or crediting progress
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58),
    noteFrequency(58),
  ];
  for (let i = 0; i < frames.length; i++) {
    result = policy.update(t, frames[i]!, 2, true, false, 0.16);
    if (i < frames.length - 1) assert.equal(result.answer, undefined, `frame ${i} should not confirm early`);
    t += 25;
  }
  assert.equal(result!.answer, 60, 'expected note confirms after brief glitch and vibrato');
  // Advance to Note 2 (written E4 = 64, sounding D4 = 62).
  expected = 64;
  policy.reset();
  // Brief wrong transition pitches during the 120 ms transition blanking window do not start counting.
  for (let i = 0; i < 4; i++) {
    t += 25;
    const tr = policy.update(t, noteFrequency(60), 2, true, false, 0.14); // Wrong pitch D4 written
    assert.equal(tr.progress, 0, 'transition blank ignores unexpected pitch right after accepted note');
    assert.equal(tr.answer, undefined);
  }
  // An unexpected pitch held for 250 ms after blanking still does not falsely fail (needs 420 ms).
  for (let i = 0; i < 10; i++) {
    t += 25;
    const wrong = policy.update(t, noteFrequency(60), 2, true, false, 0.15);
    assert.equal(wrong.answer, undefined, 'short wrong/harmonic note does not immediately end the game');
  }
  // Switching cleanly onto the expected Note 2 (E4) starts immediately and confirms in 180 ms.
  let note2;
  for (let i = 0; i < 9; i++) {
    t += 25;
    note2 = policy.update(t, noteFrequency(62), 2, true, false, 0.16);
    if (note2.answer !== undefined) break;
  }
  assert.equal(note2!.answer, 64, 'expected second note confirms cleanly');
  // A genuinely sustained wrong note (420 ms) still submits and fails as wrong.
  expected = 60;
  policy.reset();
  t += 150;
  let wrongFinal;
  for (let i = 0; i < 20; i++) {
    t += 25;
    wrongFinal = policy.update(t, noteFrequency(65), 2, true, false, 0.16); // Written G4 = 67
    if (wrongFinal.answer !== undefined) break;
  }
  assert.equal(wrongFinal!.answer, 67, 'sustained wrong note still registers as incorrect');
});

test('Uno Says credits only post-window evidence for a fresh anticipated opener', () => {
  for (const [start, note, accepts] of [[385, 71, true], [100, 71, false], [385, 72, false]] as const) {
    let expected: number | undefined;
    const policy = new MicrophoneHold({ openingLeadMs: 200, holdMs: 180, expectedNote: () => expected });
    for (let t = 0; t < 500; t += 25) {
      policy.update(t, t >= start ? noteFrequency(note) : null, 0, false);
    }
    expected = 71;
    policy.beginWindow(500);
    const answers = [];
    for (let t = 500; t <= 750; t += 25) {
      const result = policy.update(t, noteFrequency(note), 0);
      if (result.answer !== undefined) answers.push([result.answer, t]);
    }
    assert.deepEqual(answers, accepts ? [[71, 700]] : []);
  }
});

test('sequence opener survives harmonic changes and releases at a measured low room floor', () => {
  const expected = 74;
  const policy = new MicrophoneHold({ openingLeadMs: 500, holdMs: 180,
    glitchGraceMs: MIC_SEQUENCE_GLITCH_GRACE_MS, expectedNote: () => expected });
  for (let t = 0; t < 250; t += 26) policy.update(t, null, 0, false, false, 0.008);
  for (let t = 260; t < 600; t += 26) {
    policy.update(t, noteFrequency(t === 286 ? 62 : 74), 0, false, false, 0.009);
  }
  policy.beginWindow(600);
  const answers = [];
  for (let i = 0; i < 14; i++) {
    const r = policy.update(600 + i * 26, noteFrequency(i === 4 || i === 5 ? 62 : 74), 0, true, false, 0.009);
    if (r.answer !== undefined) answers.push(r.answer);
  }
  assert.deepEqual(answers, [74]);
  // The player stops and retries. Room noise exceeds 40% of the note level.
  for (let t = 970; t <= 1300; t += 26) policy.update(t, null, 0, true, false, 0.008);
  for (let i = 0; i < 12; i++) {
    const r = policy.update(1350 + i * 26, noteFrequency(expected), 0, true, false, 0.009);
    if (r.answer !== undefined) answers.push(r.answer);
  }
  assert.deepEqual(answers, [74, 74]);
});

test('a separated wrong attack confirms sooner than a pitch change inside a sustained sound', () => {
  for (const separated of [false, true]) {
    const policy = new MicrophoneHold({ expectedNote: () => 65, unexpectedHoldMs: 420,
      articulatedUnexpectedHoldMs: 250, glitchGraceMs: 90 });
    for (let t = 0; t < 150; t += 25) {
      policy.update(t, separated ? null : noteFrequency(71), 0, false);
    }
    const answers = [];
    for (let t = 150; t <= 700; t += 25) {
      const hz = noteFrequency(t === 250 ? 48 : 67);
      const { answer } = policy.update(t, hz, 0);
      if (answer !== undefined) answers.push([answer, t]);
    }
    assert.deepEqual(answers, [[67, separated ? 450 : 625]]);
  }
});

test('all fifteen instrument starter presets define a valid microphone transposition offset', () => {
  const expected: Record<string, number> = {
    'trumpet-bb': 2,
    'clarinet-bb': 2,
    'alto-sax': 9,
    'horn-f': 7,
    'double-bass': 12,
    flute: 0,
    oboe: 0,
    bassoon: 0,
    keyboards: 0,
    trombone: 0,
    euphonium: 0,
    tuba: 0,
    violin: 0,
    viola: 0,
    cello: 0,
  };
  assert.deepEqual(instruments.map(item => item.id).sort(), Object.keys(expected).sort());
  const validOffsets = new Set(microphoneTranspositions.map(t => t.offset));
  for (const instrument of instruments) {
    assert.equal(instrument.transpose, expected[instrument.id]);
    assert.equal(validOffsets.has(instrument.transpose as (typeof microphoneTranspositions)[number]['offset']), true);
    const starter = presets.find(preset => preset.id === `${instrument.id}-starter`);
    assert.ok(starter, `missing starter preset for ${instrument.id}`);
    assert.equal(starter!.instrument, instrument.id);
  }
});
