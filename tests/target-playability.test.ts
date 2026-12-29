import { slideWarmUpNotes } from '../src/apps/tunotes/engine/slide.ts';
import { warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, pitchLabel, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { instruments, presets, writtenToConcert } from '../src/apps/tunotes/domain/presets.ts';
import { acceptsFingering, trumpetFingering, type FingeringConfiguration } from '../src/apps/tunotes/domain/fingering.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { Challenge, defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { YardGuard } from '../src/apps/tunotes/engine/yard-guard.ts';
import { HotDog, relayPresetRules } from '../src/apps/tunotes/engine/hot-dog.ts';
import { NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import { handCode, OPEN_FINGERING } from '../src/shared/input/fingering-code.ts';
import { seeded, selection } from './musical-model-support.ts';

const starter = (instrument: string) => presets.find(p => p.id === instrument + '-starter')!;
const rules = relayPresetRules('Zoomies', 2);
function check(chart: FingeringConfiguration, notes: readonly SpelledPitch[], context: string) {
  let previous = [OPEN_FINGERING];
  for (const note of notes) {
    const choices = chart.pitches[chromatic(note)];
    assert.ok(choices?.length, context + ' ' + pitchLabel(note));
    if (chart.placements) {
      assert.ok(choices.every(code => acceptsFingering(chart, note, code)), context + ' ' + pitchLabel(note));
      continue;
    }
    const shapes = choices.map(handCode);
    assert.ok(shapes.every(shape => !previous.includes(shape)), context + ' ' + pitchLabel(note));
    previous = shapes;
  }
}

// B05, TUNODEVELO-163 and TUNODEVELO-137. Seed each launch separately, including the first draw.
for (const item of practiceInstruments) {
  if (!item.instrument) continue;
  const slide = item.value === 'trombone';
  const preset = slide ? presets.find(p => p.id === 'trombone-one-octave')! : starter(item.instrument);
  const chart = instrumentAvailability(item, preset).chart!;
  test(item.value + ' · 500 starts per supported activity', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const random = () => seeded(seed * 7919);
      const options = { inputFingering: () => chart };
      const practice = new Practice(preset, false, () => 0, random(), options);
      check(chart, [practice.pitch], 'Practice ' + seed);
      if (slide) {
        check(chart, slideWarmUpNotes(preset.pool), 'Slide warm-up');
        continue;
      }
      const challenge = new Challenge(preset, defaultTimed, () => 0, random(), options);
      check(chart, [challenge.pitch], 'Challenge ' + seed);
      const yard = new YardGuard({ preset, chart, random: random() });
      check(chart, yard.queue, 'Yard Guard ' + seed);
      const memory = new NoteMemory(preset, random(), 'fingering', chart);
      memory.start(0);
      check(chart, memory.sequence, 'Uno Says ' + seed);
      const relay = new HotDog(['A','B'].map(name => ({name, preset, input: item.value})), rules, 0, random());
      relay.beat();
      check(chart, [relay.pitch], 'Hot Dog ' + seed);
    }
  });
}

test('Yard Guard rechecks retained cards, replenishes after misses and grows without overlapping shapes', () => {
  const preset = starter('trumpet-bb');
  const yard = new YardGuard({ preset, random: seeded(17), adaptive: true });
  yard.setRange(preset, trumpetFingering);
  assert.throws(() => yard.setRange(selection('G4 D4'), trumpetFingering), /no fingering/);
  const played: SpelledPitch[] = [];
  for (let i = 0; i < 90; i++) {
    const note = yard.currentPitch;
    played.push(note);
    if (!i) { assert.equal(yard.answer({letter:'B', accidental:0}), false); assert.equal(yard.currentPitch, note); }
    assert.ok(yard.answer(note));
  }
  assert.ok(yard.activePool.length > preset.pool.length);
  check(trumpetFingering, [...played, ...yard.queue], 'Yard Guard');
});

test('one shared mic follows sounding pitch through transposing handoffs and tempo increases', () => {
  const players = [{name:'A', input:'mic', preset:selection('C4 D4', { instrument:'trumpet-bb' })},
    {name:'B', input:'mic', preset:selection('Bb3 A#3 C4')}];
  const relay = new HotDog(players, rules, 0, () => 0);
  let last: number | undefined;
  for (let i = 0; i < 40; i++) {
    relay.beat();
    const sound = writtenToConcert(relay.pitch, relay.active ? 0 : 2);
    assert.notEqual(sound, last); last = sound;
    relay.answer(relay.pitch, relay.prompt, relay.opened);
  }
  assert.ok(relay.bpm > rules.start);
});

test('different hands keep their own sequence through relay rotations', () => {
  const players = ['trumpet-bb','viola'].map(input => ({name:input, input, preset:starter(input)}));
  const relay = new HotDog(players, rules, 0, seeded(22));
  const notes: SpelledPitch[][] = [[],[]];
  for (let i = 0; i < 60; i++) {
    relay.beat(); notes[relay.active]!.push(relay.pitch);
    relay.answer(relay.pitch, relay.prompt, relay.opened);
  }
  players.forEach(({input,preset}, i) => check(instrumentAvailability(practiceInstruments.find(item => item.value === input)!, preset).chart!, notes[i]!, input));
});

test('mic filters unhearable notes and equal sounds in bags, adaptive draws and lookahead', () => {
  const preset = selection('C1 F#4 Gb4 F#5');
  for (const adaptive of [false, true]) {
    const options = { microphone: () => 2, adaptive, continueAfter:'instant' as const };
    const practice = new Practice(preset, false, () => 0, seeded(), options);
    const challenge = new Challenge(preset, defaultTimed, () => 0, seeded(), options);
    challenge.startPlaying();
    for (const session of [practice, challenge]) for (let i = 0; i < 40; i++) {
      const before = chromatic(session.pitch);
      assert.ok(before > 34);
      session.answer(session.token, session.pitch); session.advance(session.token);
      assert.notEqual(before, chromatic(session.pitch));
    }
  }
  let enabled = false;
  const auto = new Practice(selection('A4 Gb4 F#4'), false, () => 0, () => .999, { microphone: () => enabled ? 2 : undefined,
    continueAfter:'auto', auto:{ value:{type:'whole',dots:0}, bpm:80, lookahead:true, sound:false } });
  assert.equal(chromatic(auto.pitch), chromatic(auto.nextPreview!));
  enabled = true; auto.keepAnswerable();
  assert.notEqual(chromatic(auto.pitch), chromatic(auto.nextPreview!));
});

test('impossible seat and round selections fail before scoring and leave direct controls available', () => {
  for (const [input, notes] of [['trumpet-bb','C4 G4'], ['trumpet-bb','D4 G4'], ['mic','F#4 Gb4'], ['mic','C1 D4'], ['mic','G4']] as const) {
    const preset = selection(notes);
    const options = input === 'mic' ? { microphone: () => 0 } : { inputFingering: () => trumpetFingering };
    assert.throws(() => new Challenge(preset, defaultTimed, () => 0, seeded(), options), /Choose/);
    assert.throws(() => new HotDog(['A','B'].map(name => ({name, preset, input})), rules, 0), /Choose/);
    for (const direct of ['names','piano','fixed-do']) {
      const relay = new HotDog(['A','B'].map(name => ({name, preset, input:direct})), rules, 0, () => 0);
      relay.beat(); assert.equal(relay.pitch, preset.pool[0]);
    }
  }
});

test('a range change in the same Yard Guard run remembers a removed predecessor', () => {
  const yard = new YardGuard({ preset:selection('D4 E4'), chart:trumpetFingering, random:() => 0 });
  assert.equal(pitchLabel(yard.currentPitch), 'D4');
  yard.answer(yard.currentPitch);
  yard.setRange(selection('G4 F4'), trumpetFingering);
  assert.equal(pitchLabel(yard.currentPitch), 'F4', 'G4 also takes 1+3');
  yard.answer(yard.currentPitch);
  yard.setRange(selection('C4 F4'), trumpetFingering);
  assert.equal(pitchLabel(yard.currentPitch), 'C4', 'the continuing hand can lift');
});

test('500 microphone starts and first transitions per instrument and activity', () => {
  for (const { id, transpose } of instruments) {
    const preset = starter(id), offset = id === 'keyboards' ? -24 : transpose;
    const mic = { microphone: () => offset };
    const verify = (a: SpelledPitch, b: SpelledPitch) => {
      const first = writtenToConcert(a, offset), second = writtenToConcert(b, offset);
      assert.ok(first >= 34 && first <= 92 && second >= 34 && second <= 92, id);
      assert.notEqual(first, second, id);
    };
    for (let i = 1; i <= 500; i++) {
      const random = seeded(i * 7919);
      const practice = new Practice(preset, false, () => 0, random, { ...mic, continueAfter: 'instant' });
      const challenge = new Challenge(preset, defaultTimed, () => 0, random, mic);
      challenge.startPlaying();
      for (const round of [practice, challenge]) {
        const first = round.pitch;
        round.answer(round.token, first); round.advance(round.token);
        verify(first, round.pitch);
      }
      const memory = new NoteMemory(preset, random, 'mic', undefined, offset);
      memory.start(0); memory.phase = 'complete'; memory.advance(memory.deadline);
      verify(memory.sequence[0]!, memory.sequence[1]!);
      const relay = new HotDog(['A','B'].map(name => ({ name, preset, input:'mic' })), rules, 0, random);
      relay.beat();
      const first = relay.pitch;
      relay.answer(first, relay.prompt, relay.opened); relay.beat();
      verify(first, relay.pitch);
    }
  }
});

test('authored hand lessons are compatible as written and slide lessons skip overlapping alternates', () => {
  for (const item of practiceInstruments) {
    if (!item.instrument || item.value === 'trombone') continue;
    const lesson = warmUpLesson(item.value)!;
    check(lesson.chart, lesson.notes.map(note => note.pitch), item.value);
  }
  // C3 is sixth position, also an alternate for F3.
  assert.throws(() => slideWarmUpNotes(selection('C3 F3').pool), /slide position/);
  assert.deepEqual(slideWarmUpNotes(selection('C3 F3 G3').pool).map(pitchLabel), ['C3','G3','C3','G3']);
});
