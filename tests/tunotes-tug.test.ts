import { collectionPool } from '../src/apps/tunotes/domain/collection.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  keyNames,
  keySignature,
  pitchLabel,
  chromatic,
  diatonic,
  parsePitch,
  spelling,
  theoretical,
} from '../src/apps/tunotes/domain/notation.ts';
import { hasNameButton, normalizePreset, runningPreset, clefs, playablePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { emptySnapshot, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange, validateRange, notesAdapter, type NotesActivity } from '../src/apps/tunotes/sharing.ts';

import { activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';
import {
  starts,
  bounds,
  changeKey,
  shift,
  move,
  rangeSource,
  startingPreset,
  defaultMethod,
  availableMethods,
  alias,
} from '../src/apps/tunotes/domain/tug-range.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { expansionPlan } from '../src/apps/tunotes/engine/adaptive.ts';
import { ShuffledBag } from '../src/apps/tunotes/engine/practice.ts';
import { blank, toggleModifier, toggleSpelling } from '../src/apps/tunotes/domain/tug-edits.ts';

test('custom practice retains a real voice or instrument in backups and existing portable ranges', () => {
  for (const instrument of ['vocal-soprano', 'trumpet-bb']) {
    const source = {
      id: 'custom-current',
      name: 'Five',
      clef: 'treble',
      instrument,
      key: keySignature('F'),
      range: ['F4', 'C5'],
      content: 'lines-and-spaces',
      accidentals: 'key-only',
    } as const;
    const backup = (id: string) =>
      JSON.stringify({ ...emptySnapshot(), customPresets: [{ ...source, instrument: id }] });
    const saved = parseBackup(backup(instrument)).customPresets[0]!;
    const preset = normalizePreset(saved);
    assert.deepEqual(preset.pool.map(pitchLabel), ['F4', 'G4', 'A4', 'B♭4', 'C5']);
    assert.equal(validateRange(captureRange(preset, false, true)).source.instrument, instrument);
    assert.equal(parseBackup(backup('unknown-instrument')).unread?.[0]?.newer, true);
  }
});

const soprano = startingPreset('vocal-soprano'),
  initial = bounds(soprano);
const resolve = (s: typeof initial) => normalizePreset(rangeSource(soprano, s));
const written = (s: typeof initial) => collectionPool(rangeSource(soprano, s), s.key, s.rule);
test('all ordinary spellings preserve size and major intervals for each clef and legal span', () => {
  for (const clef of [...clefs, 'treble-8'] as const) {
    for (const size of [5, 8, 12, 15, 22]) {
      for (const pitch of starts) {
        if (diatonic(pitch) + size > 63) continue;
        const source = rangeSource({ ...soprano, clef }, move(initial, pitch, size));
        assert.equal(spelling(source.key!.tonic), spelling(pitch), 'the key never borrows another spelling');
        const p = runningPreset(source);
        if (theoretical(p.key)) assert.throws(() => normalizePreset(source), /Invalid/);
        else assert.deepEqual(normalizePreset(source), p);
        assert.equal(p.clef, clef);
        assert.equal(p.pool.length, size);
        assert.deepEqual(
          p.pool.map(chromatic),
          Array.from(
            { length: size },
            (_, i) => chromatic(pitch) + Math.floor(i / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][i % 7]!,
          ),
        );
        assert.equal(spelling(p.pool[0]!), spelling(pitch));
        const other = alias(pitch);
        if (other && diatonic(other) + size <= 63) {
          const alt = move(initial, other, size);
          assert.deepEqual(written(alt).map(chromatic), p.pool.map(chromatic));
        }
      }
    }
  }
});
test('all 15 conventional major keys keep their written degrees and answer buttons through restore', () => {
  for (const name of keyNames) {
    const span = changeKey({ ...initial, size: 8 }, keySignature(name));
    const p = resolve(span);
    assert.equal(p.key.fifths, keySignature(name).fifths);
    assert.equal(p.pool.length, 8);
    assert.equal(new Set(p.pool.map(n => n.letter)).size, 7);
    assert.deepEqual(p.pool.map(n => chromatic(n) - chromatic(span.first)), [0,2,4,5,7,9,11,12]);
    assert.ok(p.pool.every(n => hasNameButton(p, n)));
    const saved = captureRange(p, false, true);
    assert.deepEqual(normalizePreset(saved.source).pool, p.pool);
  }
});
test('a chosen sharp tonic is its own key, and cannot be stored as a borrowed one', () => {
  for (const flat of ['Ab3','Eb4','Bb3']) {
    const original = move(initial, parsePitch(flat), 8);
    const sharp = move(original, alias(original.first)!);
    assert.equal(sharp.key.fifths, original.key.fifths + 12);
    assert.throws(() => resolve(sharp), /Invalid/);
    assert.throws(() => normalizePreset({ ...rangeSource(soprano, sharp), key: original.key, range: ['G#3', 'G#4'] }), /must match/);
    assert.deepEqual(resolve(move(sharp, original.first)).pool, resolve(original).pool);
  }
});
test('linked respelling keeps edits at both ends and restores them on a round trip', () => {
  for (const flat of ['Db3', 'Gb3']) {
    for (const size of [5, 8, 12, 13, 15, 22]) {
      const original = move(initial, parsePitch(flat), size);
      const other = alias(original.first)!;
      const remove = spelling(written(original)[1]!);
      const rule = { ...original.rule, include: [spelling(other), 'D', 'B♯'], exclude: [remove] };
      const edited = { ...original, rule };
      const sharp = move(edited, other);
      const before = written(edited);
      assert.deepEqual(written(sharp).map(chromatic), before.map(chromatic));
      assert.deepEqual(move(sharp, original.first).rule, rule);
      assert.deepEqual(written(changeKey(sharp, original.key)), before);
    }
  }
});
test('no interior traps over two octaves in both directions, including B/C', () => {
  for (const linked of [true, false])
    for (const size of [5, 8, 12, 15, 22]) {
      let s = move({ ...initial, rule: { ...initial.rule, linked } }, parsePitch('B2'), size);
      for (const d of [1, -1])
        for (let i = 0; i < 25; i++) {
          const prior = s;
          s = shift(s, d);
          assert.equal(chromatic(s.first), chromatic(prior.first) + d);
          assert.equal(written(s).length, size);
          if (!linked) assert.equal(s.key.fifths, -1);
        }
    }
  const s = move({ ...initial, rule: { ...initial.rule, linked: false } }, parsePitch('F#4'), 8);
  assert.equal(s.key.fifths, -1);
  assert.deepEqual(resolve(s).pool.map(pitchLabel), ['F♯4', 'G4', 'A4', 'B♭4', 'C5', 'D5', 'E5', 'F♯5']);
  assert.deepEqual(changeKey(s, keySignature('Db')).first, s.first);
  assert.equal(pitchLabel(changeKey(move(initial, parsePitch('B3')), keySignature('C')).first), 'C4');
});
test('spelling overrides survive growing, shrinking, backups and portable assignments', () => {
  const rule = { ...initial.rule, include: ['F♯', 'A♯'], exclude: ['G'] };
  const s = { ...initial, rule };
  const p = resolve(s);
  assert.equal(new Set(p.pool.map(chromatic)).size, 5);
  assert.equal(p.pool.length, 6);
  assert.equal(availableMethods(p).has('movable-do'), false);
  assert.equal(resolve(move(s, s.first, 15)).pool.filter((n) => spelling(n) === 'F♯').length, 3);
  assert.deepEqual(resolve(move(s, s.first, 5)).pool, p.pool);
  assert.deepEqual(expansionPlan(p), []);
  for (const range of [p, resolve(move(initial, parsePitch('Gb4'), 3)), resolve(move(initial, parsePitch('F#4'), 3))]) {
    const capture = captureRange(range, true, true);
    assert.deepEqual(normalizePreset(validateRange(JSON.parse(JSON.stringify(capture))).source).pool, range.pool);
    const restore = parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [capture.source] }));
    assert.deepEqual(normalizePreset(restore.customPresets[0]!).pool, range.pool);
    assert.equal(playablePreset(range, 'names')?.pool.length, range.pool.length);
  }
  for (const bad of [{ version: 2 }, { exclude: ['F♯'] }, { include: ['Q'] }, { include: ['D', 'D'] }, { foo: true }]) {
    assert.throws(() => normalizePreset({ ...p, collection: { ...rule, ...bad } as typeof rule }));
  }
  assert.throws(() => normalizePreset({ ...p, collection: { ...initial.rule, exclude: soprano.pool.map(spelling) } }));
  for (const old of presets) assert.deepEqual(normalizePreset(old).pool, old.pool);
});
test('use existing instrument starters and compatible input', () => {
  const tuba = startingPreset('tuba');
  assert.equal(tuba.clef, 'bass');
  assert.deepEqual(tuba.range, ['Bb1', 'F2']);
  assert.match(defaultMethod(tuba), /^tuba/);
  assert.equal(defaultMethod(startingPreset('flute')), 'names');
  assert.equal(defaultMethod(startingPreset('trombone')), 'trombone');
  assert.equal(availableMethods(startingPreset('trombone')).get('trombone'), 'Slide positions');
  assert.equal(defaultMethod(soprano), 'movable-do');
  assert.equal(startingPreset('alto').clef, 'alto');
  assert.equal(startingPreset('vocal-tenor').clef, 'treble-8');
});

test('Practice and Challenge links carry octave-wide edits and reject altered pools', async () => {
  const edited = resolve({ ...initial, size: 22, rule: { ...initial.rule, include: ['F♯', 'B'], exclude: ['G'] } });
  const range = captureRange(edited, true, true);
  for (const mode of ['practice', 'challenge'] as const) {
    const value: NotesActivity = {
      mode,
      ranges: [range],
      pace: 'instant',
      intro: false,
      rules: defaultTimed,
      format: 'turns',
    };
    const back = await readActivityLink(await activityUrl('https://tuno.cc/notes/', notesAdapter, value), notesAdapter);
    assert.ok(back.kind === 'loaded'); assert.deepEqual(back.value.ranges[0]!.pool, edited.pool.map(pitchLabel));
    assert.throws(() => notesAdapter.validate({ ...value, ranges: [{ ...range, pool: range.pool.slice(1) }] }));
  }
});

test('practice names, portable bounds and questions follow edits without moving the eight-position span', () => {
  const rule = toggleSpelling(initial.rule, parsePitch('F#4'), false);
  const p = resolve({ ...initial, size: 8, rule });
  const expected = ['F4', 'F♯4', 'G4', 'A4', 'B♭4', 'C5', 'D5', 'E5', 'F5', 'F♯5'];
  assert.equal(p.name, 'F4–F♯5 · F major');
  const saved = captureRange(p, false, true);
  assert.deepEqual(saved.pool, expected);
  assert.deepEqual(saved.source.range, ['F4', 'F5']);
  // Older previews saved the configured endpoints in the generated title.
  const prior = { ...saved, source: { ...saved.source, name: 'F4–F5 Both in F major' } };
  const restored = normalizePreset(validateRange(prior).source);
  assert.equal(restored.name, p.name);
  assert.equal(bounds(restored).size, 8);
  const bag = new ShuffledBag(playablePreset(restored, 'names')!.pool, () => 0.3);
  assert.deepEqual(new Set(expected.map(() => pitchLabel(bag.next()))), new Set(expected));
  const removed = resolve({ ...bounds(restored), rule: { ...blank(), exclude: ['F'] } });
  assert.equal(removed.name, 'G4–E5 · F major');
  assert.equal(bounds(removed).size, 8);
  assert.deepEqual(removed.range, p.range);
});

test('bulk choices layer over key, additions and exclusions through edits and restores', () => {
  for (const [key, accidental] of [['F', -1], ['G', 1], ['F', 0]] as const) {
    const span = changeKey(initial, keySignature(key));
    const original = resolve(span);
    let rule = span.rule;
    for (let i = 0; i < 3; i++) {
      rule = toggleModifier(rule, accidental);
      const expanded = { pool: written({ ...span, rule }) };
      assert.ok(expanded.pool.length > original.pool.length);
      if (accidental === -1) assert.equal(expanded.pool.length, 9);
      rule = toggleModifier(rule, accidental);
      assert.deepEqual(resolve({ ...span, rule }).pool, original.pool);
      assert.deepEqual(rule, blank());
    }
  }
  const manual = toggleSpelling(toggleSpelling(blank(), parsePitch('F#4'), false), parsePitch('Bb4'), true);
  const both = toggleModifier(toggleModifier(manual, 1), -1);
  const edited = toggleSpelling(both, parsePitch('G#4'), false);
  const p = resolve({ ...initial, rule: edited });
  for (const name of ['C♭', 'F♭', 'B♯']) assert.ok(p.pool.some(n => spelling(n) === name));
  assert.deepEqual(p.pool.filter(n => ['G♯','B♭'].includes(spelling(n))), []);
  const backup = parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [captureRange(p, false, true).source] }));
  const restored = bounds(normalizePreset(backup.customPresets[0]!));
  const flats = toggleModifier(restored.rule, 1);
  assert.deepEqual(flats.bulk, [-1]);
  const span = move({ ...restored, rule: flats }, parsePitch('C4'), 12);
  assert.ok(resolve(span).pool.some(n => spelling(n) === 'D♭'));
  const off = toggleModifier(flats, -1);
  assert.deepEqual(resolve({ ...span, rule: off }).pool, resolve({ ...span, rule: manual }).pool);
  assert.deepEqual(resolve({ ...initial, rule: off }).pool.map(pitchLabel), ['F4','F♯4','G4','A4','C5']);
  assert.deepEqual(resolve({ ...restored, rule: blank() }).pool, soprano.pool);
  for (const bulk of [[1,1], [-2], ['1'], null, 1]) {
    assert.throws(() => normalizePreset({ ...p, collection: { ...manual, bulk } as typeof manual }));
  }
});
