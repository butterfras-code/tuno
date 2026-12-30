import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { FingeringConfiguration } from '../src/apps/tunotes/domain/fingering.ts';
import { isOpenNote as isOpen, OPEN_FINGERING, trumpetFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, parsePitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import type { SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import type { AutoSettings } from '../src/apps/tunotes/engine/auto-every.ts';
import { trickyRun } from '../src/apps/tunotes/engine/next-round.ts';
import { Challenge, defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { OPEN_READ_MS, Practice, type ContinueAfter } from '../src/apps/tunotes/engine/practice.ts';
import { StringGestures } from '../src/shared/input/string-input.ts';
import { isOpenFingering, stringStop } from '../src/shared/input/fingering-code.ts';
import { FINGERING_SETTLE_MS, FingeringPolicy, type PromptToken } from '../src/shared/input/fingering-policy.ts';
import { seeded, selection } from './musical-model-support.ts';

const players = inputInstruments.flatMap(item => item.instrument && item.value !== 'trombone' ? [{ ...item, sets: presets.filter(p => p.instrument === item.instrument && !instrumentAvailability(item, p).disabled) }] : []);
const strings = players.filter(item => instrumentAvailability(item, item.sets[0]!).chart?.placements);
const winds = players.filter(item => !strings.includes(item));
const primary = (chart: FingeringConfiguration, pitch: SpelledPitch) => chart.pitches[chromatic(pitch)]![0]!;
const paces: { name: string; pace: ContinueAfter; auto?: AutoSettings }[] = [
  { name: 'Normal', pace: 'instant' }, { name: 'Correct Only', pace: 'correct' },
  { name: 'Auto Every', pace: 'auto', auto: { value: { type: 'whole', dots: 0 }, bpm: 80, lookahead: true, sound: false } },
  { name: 'Auto Every without looking ahead', pace: 'auto', auto: { value: { type: 'half', dots: 0 }, bpm: 80, lookahead: false, sound: false } },
  { name: 'Auto Every at its fastest', pace: 'auto', auto: { value: { type: 'quarter', dots: 0 }, bpm: 150, lookahead: true, sound: false } },
];

/** Practice, the fingering policy and a clock, joined the way the Practice view joins them. */
function round(t: TestContext, preset: Preset, chart: FingeringConfiguration, { pace, auto }: { pace: ContinueAfter; auto?: AutoSettings }, options: { seed?: number; lift?: boolean; adaptive?: boolean; canAnswer?: (pitch: SpelledPitch) => boolean; expansionCount?: number; input?: () => boolean } = {}) {
  t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0, shown = 0, prompt = 1;
  const session = new Practice(preset, false, () => now, seeded(options.seed), {
    canAnswer: options.canAnswer, ...(options.expansionCount ? { learning: { algorithmVersion: 1, expansionCount: options.expansionCount } } : {}),
    continueAfter: pace, auto, adaptive: options.adaptive, liftForOpen: options.lift ?? true, inputFingering: () => options.input?.() === false ? undefined : chart });
  const log: { pitch: SpelledPitch; correct: boolean; at: number; responseMs: number }[] = [];
  const seen: SpelledPitch[] = [session.pitch];
  const note = () => { log.push({ pitch: session.last!.pitch, correct: session.last!.correct, at: now, responseMs: session.last!.responseMs }); };
  const sync = () => session.advanceAuto(note, note);
  const render = () => {
    if (prompt !== session.prompt) { prompt = session.prompt; shown = now; seen.push(session.pitch); }
    if (chart.placements) attacks.update(session.inputToken, !session.inputOpen);
    else if (options.input?.() !== false) policy.update(session.inputToken, !session.inputOpen, isOpen(chart, session.inputPitch), session.earlyNext);
  };
  function submit(code: string, token: PromptToken) {
    sync();
    if (session.queueAutoAnswer(token, { kind: 'fingering', code, instrument: chart.instrument })) return;
    if (!session.answer(token, { kind: 'fingering', code, instrument: chart.instrument })) return;
    if (session.state !== 'feedback') return;
    note(); session.advance(session.token); render();
  }
  const attacks = new StringGestures(submit);
  const policy = new FingeringPolicy(submit, undefined, hand => session.openWait(hand));
  render();
  return { session, policy, attacks, log, seen, get now() { return now; }, get visible() { return now - shown; },
    run(ms: number, each = () => {}) {
      for (const end = now + ms; now < end;) {
        now += 25; t.mock.timers.tick(25);
        if (session.auto) sync(); else session.advance(session.token);
        render(); each();
      }
    } };
}
type Round = ReturnType<typeof round>;
/** Fingers every fingered note, lets go `hold` ms after it counts, and never presses Open. */
function play(game: Round, chart: FingeringConfiguration, notes: number, { react = 400, hold = 0 } = {}) {
  let fingered = 0, letGo = Infinity;
  for (let guard = 0; game.log.length < notes; guard++) {
    assert.ok(guard < notes * 400, `stalled after ${game.log.length} notes on ${pitchLabel(game.session.pitch)}`);
    const before = game.log.length;
    game.run(25);
    if (game.log.length > before && fingered) letGo = game.now + hold;
    const { pitch, prompt, state } = game.session;
    if (game.now >= letGo) { game.policy.change(OPEN_FINGERING); letGo = Infinity; }
    if (state === 'running' && !game.session.countingIn && !isOpen(chart, pitch) && fingered !== prompt && game.visible >= react) {
      if (letGo !== Infinity) { game.policy.change(OPEN_FINGERING); letGo = Infinity; }
      game.policy.change(primary(chart, pitch)); fingered = prompt;
    }
  }
}

for (const { label, instrument, valves, sets } of winds) {
  test(`${label}: a round starts with fingers down and never asks for two open notes in a row`, () => {
    assert.ok(sets.length);
    for (const preset of sets) for (const adaptive of [false, true]) for (const pace of paces) for (let seed = 1; seed <= 4; seed++) {
      const { chart, disabled } = instrumentAvailability({ label, instrument, valves } as (typeof inputInstruments)[number], preset);
      assert.ok(chart && !disabled, preset.id);
      let now = 0;
      // Eight steps opens the whole adaptive range, including the instrument's high notes.
      const session = new Practice(preset, false, () => now, seeded(seed * 7919), { continueAfter: pace.pace, auto: pace.auto, adaptive, liftForOpen: true,
        inputFingering: () => chart, ...(adaptive ? { learning: { algorithmVersion: 1, expansionCount: seed % 2 ? 0 : 8 } } : {}) });
      const context = `${preset.id} ${pace.name} adaptive=${adaptive} seed=${seed}`;
      assert.ok(!isOpen(chart, session.pitch), `${context} starts open`);
      const covered = (pitch: SpelledPitch) => Boolean(chart.pitches[chromatic(pitch)]);
      for (let i = 0; i < 60 && covered(session.pitch) && (!session.nextPreview || covered(session.nextPreview)); i++) {
        const previous = session.pitch;
        // Every seventh note is missed so review, focus and Correct Only repeats take part.
        const code = i % 7 ? primary(chart, previous) : '00000|01110';
        if (session.auto) { now = session.deadline - 1; session.answer(session.token, { kind: 'fingering', code }); now += 1; session.advanceAuto(() => {}); }
        else { session.answer(session.token, { kind: 'fingering', code }); now += 800; assert.ok(session.advance(session.token)); }
        if (!covered(session.pitch)) break;
        if (session.pitch !== previous) assert.ok(!(isOpen(chart, previous) && isOpen(chart, session.pitch)), `${context} repeats open`);
        else assert.equal(pace.pace, 'correct', 'only a missed note in Correct Only comes back at once');
      }
    }
  });

  test(`${label}: lifting plays a whole round in every pace, whenever the student lets go`, t => {
    for (const preset of sets) for (const pace of paces) for (const hold of [0, 100, 350, 700]) {
      const { chart } = instrumentAvailability({ label, instrument, valves } as (typeof inputInstruments)[number], preset);
      const fastest = pace.auto?.bpm === 150;
      if (fastest && hold) continue; // A 400 ms note leaves no time to hold on and still finger the next one.
      const game = round(t, preset, chart!, pace);
      play(game, chart!, 24, { react: fastest ? 0 : 400, hold });
      const context = `${preset.id} ${pace.name} hold=${hold}`;
      assert.deepEqual(game.log.filter(entry => !entry.correct).map(entry => pitchLabel(entry.pitch)), [], context);
      assert.ok(game.log.some(entry => isOpen(chart!, entry.pitch)), `${context} includes open notes`);
      if (!pace.auto) for (const entry of game.log) {
        if (isOpen(chart!, entry.pitch)) assert.ok(entry.responseMs >= 300 + FINGERING_SETTLE_MS, `${context}: open counted after ${entry.responseMs} ms`);
      }
    }
  });
}

const c = selection('C4 D4 E4 F4 G4'), normal = paces[0]!, correct = paces[1]!, whole = paces[2]!, half = paces[3]!;
/** Plays until an open note is showing, with the hand left as `hold` leaves it. */
function untilOpen(game: Round, release: boolean) {
  while (true) {
    const { pitch, prompt } = game.session;
    assert.ok(!isOpen(trumpetFingering, pitch));
    game.policy.change(primary(trumpetFingering, pitch)); game.run(FINGERING_SETTLE_MS);
    if (release) game.policy.change(OPEN_FINGERING);
    while (game.session.prompt === prompt) game.run(25);
    if (isOpen(trumpetFingering, game.session.pitch)) return;
    if (!release) game.policy.change(OPEN_FINGERING);
  }
}

test('a hand that already let go waits for the note to be read, and a new press starts over', t => {
  const game = round(t, c, trumpetFingering, correct);
  untilOpen(game, true);
  const before = game.log.length;
  game.run(OPEN_READ_MS - game.visible - 25); assert.equal(game.log.length, before, 'not before one second');
  game.run(25); assert.equal(game.log.length, before + 1); assert.ok(game.log.at(-1)!.correct);
  assert.ok(game.log.at(-1)!.responseMs >= OPEN_READ_MS, 'history keeps the time the student took');
});

test('a wrong fingering on an open note is still wrong', t => {
  const game = round(t, c, trumpetFingering, correct);
  untilOpen(game, true); game.run(500);
  game.policy.change('00000|01000'); game.run(FINGERING_SETTLE_MS);
  assert.equal(game.log.at(-1)!.correct, false);
  const missed = game.log.length, pitch = game.session.pitch;
  game.policy.change(OPEN_FINGERING);
  game.run(800 + OPEN_READ_MS - 50); assert.equal(game.log.length, missed); assert.equal(game.session.pitch, pitch);
  game.run(50); assert.ok(game.log.at(-1)!.correct, 'keeping the hand up fixes it');
});

test('letting go of the previous answer too soon to have read the note takes the full second', t => {
  for (const [lift, counted] of [[100, OPEN_READ_MS], [400, 400 + FINGERING_SETTLE_MS]] as const) {
    const game = round(t, c, trumpetFingering, normal);
    untilOpen(game, false);
    const before = game.log.length;
    game.run(lift); game.policy.change(OPEN_FINGERING);
    game.run(counted - lift - 25); assert.equal(game.log.length, before);
    game.run(25); assert.equal(game.log.length, before + 1);
  }
});

test('a finger tried and lifted on an open note counts after a full second up', t => {
  const game = round(t, c, trumpetFingering, normal);
  untilOpen(game, false);
  const before = game.log.length;
  game.run(100); game.policy.change('00000|01100'); game.run(200); game.policy.change(OPEN_FINGERING);
  game.run(OPEN_READ_MS - 25); assert.equal(game.log.length, before);
  game.run(25); assert.ok(game.log.at(-1)!.correct); assert.equal(game.log.length, before + 1);
});

test('a student who stops is credited for at most the one open note after their last answer', t => {
  for (const pace of paces) for (let seed = 1; seed <= 20; seed++) {
    const game = round(t, c, trumpetFingering, pace, { seed: seed * 7919 });
    while (game.session.countingIn) game.run(25);
    game.policy.change(primary(trumpetFingering, game.session.pitch)); game.run(FINGERING_SETTLE_MS);
    game.policy.change(OPEN_FINGERING);
    game.run(60_000);
    const after = game.log.slice(1).filter(entry => entry.correct);
    assert.ok(after.length <= 1, `${pace.name} credited ${after.length}`);
    if (after.length) assert.ok(isOpen(trumpetFingering, game.seen[1]!), 'only the very next note');
  }
});

test('a student who never plays is never credited', t => {
  for (const pace of paces) for (const notes of [c, selection('C4 F4')]) {
    const game = round(t, notes, trumpetFingering, pace);
    game.run(60_000);
    assert.equal(game.session.correct, 0, pace.name);
  }
});

test('leaving, pausing or switching input forgets the lifted hand', t => {
  for (const pace of [correct, whole]) for (const when of ['before', 'during'] as const) {
    const game = round(t, c, trumpetFingering, pace);
    while (game.session.countingIn) game.run(25);
    untilOpen(game, when === 'during' || pace.auto !== undefined);
    if (when === 'before') game.policy.change(OPEN_FINGERING);
    game.run(100);
    // The Practice view cancels the policy on blur, hiding, pausing and changing input.
    game.policy.cancel();
    const right = game.session.correct;
    game.run(10_000);
    assert.equal(game.session.correct, right, `${pace.name} ${when}`);
  }
});

test('Auto Every waits for three quarters of an open note, and a press cancels it', t => {
  for (const pace of [whole, half]) {
    const game = round(t, c, trumpetFingering, pace);
    while (game.session.countingIn) game.run(25);
    untilOpen(game, true);
    const right = game.session.correct, length = game.session.beats * game.session.pulseMs;
    while (game.visible < length * .75 - 50) game.run(25);
    assert.equal(game.session.correct, right);
    game.run(75); assert.equal(game.session.correct, right + 1);
  }
});

test('an all-Open wind range cannot sustain a sequence, even with explicit Open available', t => {
  for (const pace of [normal, correct, whole]) for (const notes of ['C4', 'C4 G4']) {
    assert.throws(() => round(t, selection(notes), trumpetFingering, pace), /no fingering in common/);
  }
});

test('one fingered note among open ones alternates and never stalls', t => {
  for (const adaptive of [false, true]) for (const pace of paces.slice(0, 4)) {
    const game = round(t, selection('C4 F4 G4 C5'), trumpetFingering, pace, { adaptive });
    play(game, trumpetFingering, 40);
    assert.ok(game.log.every(entry => entry.correct));
    game.seen.forEach((pitch, i) => assert.equal(isOpen(trumpetFingering, pitch), i % 2 === 1));
    assert.equal(new Set(game.seen.map(pitchLabel)).size, 4, 'every open note is still asked');
  }
});

test('a note that can be open or fingered accepts both, and an open alternate alone never answers itself', t => {
  // E5 is open or 1–2. A5 is 1–2, C6 is open.
  const game = round(t, selection('E5 D5'), trumpetFingering, normal);
  untilOpen(game, false);
  game.policy.change('00000|01100'); game.run(FINGERING_SETTLE_MS);
  assert.equal(pitchLabel(game.log.at(-1)!.pitch), 'E5'); assert.ok(game.log.at(-1)!.correct);
  const horn = instrumentAvailability(inputInstruments.find(item => item.value === 'horn-f')!, selection('E5 D5')).chart!;
  assert.ok(!isOpen(horn, parsePitch('E5')) && horn.pitches[chromatic(parsePitch('E5'))]!.some(isOpenFingering));
  const high = round(t, selection('E5 F4'), horn, correct);
  high.policy.change(primary(horn, high.session.pitch)); high.run(FINGERING_SETTLE_MS); high.policy.change(OPEN_FINGERING);
  const answered = high.log.length; high.run(5000);
  assert.equal(high.log.length, answered);
});

test('open strings stay identifiable alongside stopped alternatives', () => {
  for (const [value, opens, fingered] of [
    ['violin', 'G3 D4 A4 E5', 'A3 B5'], ['viola', 'C3 G3 D4 A4', 'D3 E5'],
    ['cello', 'C2 G2 D3 A3', 'D2 D4'], ['double-bass', 'E2 A2 D3 G3', 'F#2 B3'],
    ['trumpet-bb', 'C4 G4 C5 E5 G5 C6', 'D4 A5'], ['horn-f', 'C4 G4', 'F4 C5 E5'],
  ]) {
    const { chart } = instrumentAvailability(inputInstruments.find(item => item.value === value)!, c);
    for (const note of opens!.split(' ')) assert.ok(isOpen(chart!, parsePitch(note)), `${value} ${note}`);
    for (const note of fingered!.split(' ')) assert.ok(!isOpen(chart!, parsePitch(note)), `${value} ${note}`);
  }
});

function playStrings(game: Round, chart: FingeringConfiguration, notes: number) {
  const { session, attacks } = game;
  for (let i = 0; i < notes; i++) {
    for (let wait = 0; session.countingIn || session.state === 'feedback'; wait += 25) {
      assert.ok(wait < 5000, 'the next card should be ready');
      game.run(25);
    }
    const stop = stringStop(primary(chart, session.pitch))!;
    attacks.down('finger', stop.finger ? stop.placement : '1');
    if (!stop.finger) attacks.up('finger');
    game.run(session.auto ? 50 : OPEN_READ_MS + FINGERING_SETTLE_MS);
    assert.equal(session.attempts, i, 'preparing or lifting the hand cannot answer');
    if (stop.position === 'half' || stop.position === 'first') attacks.position = stop.position;
    attacks.down('attack', stop.string);
    attacks.up('attack');
    attacks.up('finger');
    game.run(150);
    assert.equal(session.correct, i + 1, chart.instrument + ' ' + session.continueAfter);
  }
}

for (const { sets, ...item } of strings) {
  test(`${item.label}: open and stopped notes need fresh attacks through every pace`, t => {
    for (const preset of sets) {
      const { chart } = instrumentAvailability(item, preset);
      const open = preset.pool.find(p => isOpen(chart!, p))!;
      const repeated = selection(pitchLabel(open), { instrument: item.instrument });
      const canAnswer = (pitch: SpelledPitch) => Boolean(chart!.pitches[chromatic(pitch)]);
      for (const pace of paces) for (const source of [repeated, preset]) {
        const game = round(t, source, chart!, pace, { adaptive: source === preset, canAnswer, expansionCount: 8 });
        playStrings(game, chart!, 20);
        assert.ok(game.seen.every(canAnswer));
      }
    }
  });
}

test('notes stay evenly shared', () => {
  for (const { sets, ...item } of players) for (const preset of sets) {
    const { chart } = instrumentAvailability(item as (typeof inputInstruments)[number], preset);
    const count = (liftForOpen: boolean) => {
      const asked = new Map(preset.pool.map(pitch => [pitchLabel(pitch), 0]));
      const session = new Practice(preset, false, () => 0, seeded(), { continueAfter: 'instant', inputFingering: () => chart, liftForOpen });
      for (let i = 0; i < preset.pool.length * 100; i++) {
        asked.set(pitchLabel(session.pitch), asked.get(pitchLabel(session.pitch))! + 1);
        session.answer(session.token, session.pitch); session.advance(session.token);
      }
      return [...asked.values()];
    };
    const now = count(true), then = count(false), spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    assert.ok(spread(now) <= spread(then) + 8, `${preset.id} ${now} was ${then}`);
  }
});

test('Challenge starts fingered without inheriting automatic Open credit', t => {
  for (let seed = 1; seed <= 20; seed++) {
    const notes = (options: ConstructorParameters<typeof Practice>[4]) => {
      const session = new Practice(c, false, () => 0, seeded(seed * 7919), { continueAfter: 'instant', ...options });
      return Array.from({ length: 30 }, () => { const label = pitchLabel(session.pitch); session.answer(session.token, session.pitch); session.advance(session.token); return label; });
    };
    assert.deepEqual(notes({ liftForOpen: true }), notes({}), 'direct input order is unchanged');
  }
  assert.equal(new Challenge(c, defaultTimed, () => 0, () => .999, { inputFingering: () => trumpetFingering }).openWait('resting'), undefined);
  assert.equal(pitchLabel(new Challenge(c, defaultTimed, () => 0, () => .999, { inputFingering: () => trumpetFingering }).pitch), 'F4');
  const old = round(t, c, trumpetFingering, correct, { lift: false });
  while (isOpen(trumpetFingering, old.session.pitch)) { old.policy.open(); old.run(250); }
  untilOpen(old, true);
  const answered = old.log.length; old.run(5000);
  assert.equal(old.log.length, answered);
});

test('changing to bass replaces out-of-position notes with playable attacks', () => {
  const bass = instrumentAvailability(inputInstruments.find(item => item.value === 'double-bass')!, c).chart!;
  let replaced = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let on = false;
    const covered = (pitch: SpelledPitch) => !on || Boolean(bass.pitches[chromatic(pitch)]);
    const session = new Practice(presets.find(p => p.id === 'double-bass-starter')!, false, () => 0, seeded(seed * 7919), { continueAfter: 'instant', adaptive: true, liftForOpen: true,
      canAnswer: covered, inputFingering: () => on ? bass : undefined, learning: { algorithmVersion: 1, expansionCount: 8 } });
    on = true;
    if (covered(session.pitch)) continue;
    replaced++; session.keepAnswerable();
    assert.ok(covered(session.pitch), pitchLabel(session.pitch));
  }
  assert.ok(replaced);
});

test('notes that adaptive practice adds are played by lifting too', t => {
  for (const { sets, ...item } of winds) {
    const preset = sets[0]!, { chart } = instrumentAvailability(item as (typeof inputInstruments)[number], preset);
    const canAnswer = (pitch: SpelledPitch) => Boolean(chart!.pitches[chromatic(pitch)]);
    for (const pace of paces.slice(0, 3)) {
      const game = round(t, preset, chart!, pace, { adaptive: true, canAnswer, expansionCount: 8 });
      play(game, chart!, 30);
      assert.ok(game.log.every(entry => entry.correct), `${item.value} ${pace.name}`);
      assert.ok(game.seen.every(canAnswer));
      if (game.session.activePreset.pool.length > preset.pool.length) assert.ok(game.seen.some(pitch => !preset.pool.some(p => pitchLabel(p) === pitchLabel(pitch))), 'added notes were asked');
    }
  }
});

test('a short run on slipped notes uses the same input, and a finished round takes no answer', t => {
  for (const { sets, ...item } of players) for (const preset of [sets[0]!, sets.at(-1)!]) for (const slipped of preset.pool) {
    const { chart } = instrumentAvailability(item as (typeof inputInstruments)[number], preset);
    const run = trickyRun(preset, preset.pool, { missed: pitch => pitchLabel(pitch) === pitchLabel(slipped) ? 2 : 0 } as Parameters<typeof trickyRun>[2], { chart });
    if (!run) continue;
    const game = round(t, run, chart!, normal);
    if (chart!.placements) playStrings(game, chart!, 12);
    else {
      if (run.pool.some(pitch => !isOpen(chart!, pitch))) assert.ok(!isOpen(chart!, game.session.pitch));
      play(game, chart!, 12);
    }
    assert.ok(game.log.every(entry => entry.correct));
  }
  const game = round(t, c, trumpetFingering, correct);
  untilOpen(game, true); game.run(500);
  const right = game.session.correct;
  game.session.finish(); t.mock.timers.tick(5000);
  assert.equal(game.session.correct, right);
});

test('switching to fingering during a round works from the next note', t => {
  let on = false;
  const game = round(t, c, trumpetFingering, normal, { input: () => on });
  for (let i = 0; i < 7 || !isOpen(trumpetFingering, game.session.pitch); i++) { game.session.answer(game.session.token, game.session.pitch); game.run(25); }
  on = true; game.run(5000);
  const right = game.session.correct;
  assert.equal(isOpen(trumpetFingering, game.session.pitch), true, 'an open note does not answer itself after a switch');
  game.policy.change('00000|01000'); game.run(100); game.policy.change(OPEN_FINGERING); game.run(OPEN_READ_MS);
  assert.equal(game.session.correct, right + 1);
  assert.ok(!isOpen(trumpetFingering, game.session.pitch));
});
