/** Major keys past seven signs: G♯, D♯, A♯ and their neighbors. Written correctly both ways, played, and never stored. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromatic, conventionalKey, diatonic, keyAccidental, keyNames, keyPositions, keySignature, letters, majorKey, parsePitch, pitchLabel, sameSound, spelling, theoretical, type AnswerSpelling, type Clef } from '../src/apps/tunotes/domain/notation.ts';
import { fitsStorage, hasNameButton, normalizePreset, runningPreset } from '../src/apps/tunotes/domain/presets.ts';
import { movableReady, syllableFor } from '../src/apps/tunotes/domain/solfege.ts';
import { blank, toggleModifier, toggleSpelling } from '../src/apps/tunotes/domain/tug-edits.ts';
import { alias, bounds, changeKey, move, rangeSource, shift, startingPreset, stepKey, storedSource, type Span } from '../src/apps/tunotes/domain/tug-range.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { printedSignature } from '../src/apps/tunotes/ui/staff.ts';
import { expansionPlan } from '../src/apps/tunotes/engine/adaptive.ts';
import { printedAccidentals } from '../src/music/accidentals.ts';
import { label, parseSpelling, signatureOrder } from '../src/music/spelling.ts';
import { requireSendable } from '../src/shared/sharing/sending.ts';

const clefs: readonly Clef[] = ['treble', 'bass', 'alto', 'tenor', 'treble-8'];
/** Every note with at most one sharp or flat has a major key inside the spelling model. */
const tonics = letters.flatMap(letter => ([-1, 0, 1] as const).map((accidental): AnswerSpelling => ({ letter, accidental })));
const named = (name: string) => majorKey(parseSpelling(name) as AnswerSpelling);
const soprano = startingPreset('vocal-soprano');
const from = (start: string, size = 8, rule = blank()): Span => move({ ...bounds(soprano), rule }, parsePitch(start), size);
const play = (span: Span) => runningPreset(rangeSource(soprano, span));
const notes = (span: Span) => play(span).pool.map(pitchLabel).join(' ');
const names = (fifths: number) => signatureOrder(fifths).map(label).join(' ');

test('a signature prints each letter once, single signs first and the double signs of a theoretical key last', () => {
  assert.equal(names(7), 'F♯ C♯ G♯ D♯ A♯ E♯ B♯');
  assert.equal(names(8), 'C♯ G♯ D♯ A♯ E♯ B♯ F𝄪', 'G♯ major');
  assert.equal(names(9), 'G♯ D♯ A♯ E♯ B♯ F𝄪 C𝄪', 'D♯ major');
  assert.equal(names(10), 'D♯ A♯ E♯ B♯ F𝄪 C𝄪 G𝄪', 'A♯ major');
  assert.equal(names(-7), 'B♭ E♭ A♭ D♭ G♭ C♭ F♭');
  assert.equal(names(-8), 'E♭ A♭ D♭ G♭ C♭ F♭ B𝄫', 'F♭ major');
  for (let fifths = -14; fifths <= 14; fifths++) {
    const signs = signatureOrder(fifths);
    assert.equal(signs.length, Math.min(7, Math.abs(fifths)));
    assert.equal(new Set(signs.map(sign => sign.letter)).size, signs.length);
    assert.equal(signs.reduce((sum, sign) => sum + sign.accidental, 0), fifths);
  }
});
test('the 15 ordinary signatures keep their signs, places and spacing in every clef', () => {
  for (const clef of clefs) for (const name of keyNames) {
    const key = keySignature(name), count = Math.abs(key.fifths), { signs, width } = printedSignature(key, clef);
    assert.equal(width, count * 19);
    assert.deepEqual(signs.map(({ value, position, x }) => [value, position, x]),
      keyPositions[clef][key.fifths > 0 ? 'sharp' : 'flat'].slice(0, count).map((position, i) => [Math.sign(key.fifths), position, i * 19]));
    assert.deepEqual(printedSignature(key, clef, false), { signs: [], width: 0 });
  }
});
test('a theoretical signature keeps each letter on its usual line or space, with room for every sign', () => {
  for (const clef of clefs) for (const name of ['G#', 'D#', 'A#', 'E#', 'B#', 'Fb']) {
    const key = named(name), { signs, width } = printedSignature(key, clef);
    const usual = new Map(printedSignature(keySignature(key.fifths > 0 ? 'C#' : 'Cb'), clef).signs.map(sign => [sign.name[0], sign.position]));
    assert.equal(signs.length, 7);
    for (const sign of signs) {
      assert.equal(sign.position, usual.get(sign.name[0]), `${name} ${clef} ${sign.name}`);
      assert.equal(sign.value, keyAccidental(sign.name[0] as AnswerSpelling['letter'], key));
    }
    // A double flat reaches 14 units further left than a single one.
    signs.forEach((sign, i) => assert.ok(sign.x - (signs[i - 1]?.x ?? -19) === (sign.value === -2 ? 33 : 19)));
    assert.equal(width, signs.at(-1)!.x + 19);
  }
});
test('every major scale has each letter once in each octave, and the right sounds', () => {
  for (const tonic of tonics) for (const octave of [2, 4]) for (const size of [5, 8, 15]) {
    const start = { ...tonic, octave }, p = play(move(bounds(soprano), start, size));
    assert.deepEqual(p.key, majorKey(tonic));
    assert.deepEqual(p.pool.map(diatonic), Array.from({ length: size }, (_, i) => diatonic(start) + i), pitchLabel(start));
    assert.deepEqual(p.pool.map(note => chromatic(note) - chromatic(start)), Array.from({ length: size }, (_, i) => 12 * Math.floor(i / 7) + [0, 2, 4, 5, 7, 9, 11][i % 7]!));
    assert.ok(p.pool.every(note => hasNameButton(p, note)));
  }
  assert.equal(notes(from('G#3')), 'G♯3 A♯3 B♯3 C♯4 D♯4 E♯4 F𝄪4 G♯4');
  assert.equal(notes(from('D#4')), 'D♯4 E♯4 F𝄪4 G♯4 A♯4 B♯4 C𝄪5 D♯5');
  assert.equal(notes(from('A#3')), 'A♯3 B♯3 C𝄪4 D♯4 E♯4 F𝄪4 G𝄪4 A♯4', 'B♯3 sounds like C4 and stays in octave 3');
});
test('Key signature and On notes say the same scale in ordinary and theoretical keys', () => {
  for (const tonic of tonics) {
    const p = play(move(bounds(soprano), { ...tonic, octave: 4 }, 7));
    assert.ok(printedAccidentals(p.pool, p.key.fifths, 'measure').every(sign => sign === undefined), 'the signature supplies every sign');
    assert.deepEqual(printedAccidentals(p.pool, 0, 'measure').map(sign => sign ?? 0), p.pool.map(note => note.accidental), 'every sign is on its note');
  }
});
test('moving by semitones prefers ordinary keys, and a chosen spelling stays until the student moves again', () => {
  assert.equal(pitchLabel(shift(from('G4'), 1).first), 'A♭4');
  for (let steps = -12; steps <= 12; steps++) for (const start of ['C4', 'G4', 'G#4', 'D#4', 'A#4']) if (steps)
    assert.ok(!theoretical(shift(from(start), steps).key), `${start} ${steps}`);
  const flat = from('Ab3'), sharp = move(flat, alias(flat.first)!);
  assert.equal(spelling(sharp.key.tonic), 'G♯');
  for (const size of [3, 5, 8, 15]) assert.equal(spelling(move(sharp, sharp.first, size).key.tonic), 'G♯', 'a new size keeps it');
  assert.equal(spelling(shift(sharp, 0, 12).key.tonic), 'G♯', 'so does a sideways pull');
  assert.equal(pitchLabel(shift(sharp, 1).first), 'A3');
  assert.equal(pitchLabel(shift(sharp, -1).first), 'G3');
  assert.deepEqual(move(sharp, flat.first), flat);
  // The start and key stay independent once unlinked. Linking again follows the written start.
  const unlinked = move({ ...sharp, rule: { ...sharp.rule, linked: false } }, parsePitch('A3'));
  assert.equal(spelling(unlinked.key.tonic), 'G♯');
  assert.equal(notes(unlinked), 'A3 B♯3 C♯4 D♯4 E♯4 F𝄪4 G♯4 A4');
  assert.equal(spelling(move({ ...unlinked, rule: blank() }, unlinked.first).key.tonic), 'A');
  assert.equal(notes(changeKey(sharp, keySignature('Eb'))).split(' ')[0], 'E♭3');
});
test('stepping through keys never leads out to a theoretical one', () => {
  assert.equal(stepKey(keySignature('C#'), 1).fifths, 7);
  assert.equal(stepKey(keySignature('G'), 1).fifths, 2);
  for (const name of ['G#', 'D#', 'A#']) {
    assert.equal(stepKey(named(name), 1).fifths, named(name).fifths);
    assert.equal(spelling(stepKey(named(name), -1).tonic), 'C♯');
  }
  assert.equal(spelling(stepKey(named('Fb'), 1).tonic), 'C♭');
});
test('individual note choices follow a respelling, including F𝄪 and G', () => {
  const flat = from('Ab3'), without = { ...flat, rule: toggleSpelling(flat.rule, parsePitch('G4'), true) };
  const sharp = move(without, alias(without.first)!);
  assert.deepEqual(sharp.rule.exclude, ['F𝄪']);
  assert.equal(notes(sharp), 'G♯3 A♯3 B♯3 C♯4 D♯4 E♯4 G♯4');
  assert.deepEqual(move(sharp, flat.first).rule, without.rule);
  const bulk = toggleModifier(sharp.rule, -1);
  assert.deepEqual([bulk.bulk, bulk.exclude], [[-1], ['F𝄪']], 'a bulk choice keeps it too');
  // An added G is a second name in G♯ major. In A♭ major it becomes the second name F𝄪.
  const added = { ...sharp, rule: toggleSpelling(blank(), parsePitch('G4'), false) };
  assert.match(notes(added), /F𝄪4 G4 G♯4$/);
  assert.match(notes(move(added, flat.first)), /F𝄪4 G4 A♭4$/);
  assert.equal(fitsStorage(play(move(added, flat.first))), false);
  // A removal that no longer means anything does not block saving.
  const natural = play(shift(sharp, 1));
  assert.ok(fitsStorage(natural));
  assert.deepEqual(natural.collection!.exclude, []);
});
test('a theoretical range is played, and has no version 1 form, even when it has no double', () => {
  for (const span of [from('G#3'), from('G#3', 3), from('D#4', 5), from('A#3', 15)]) {
    const source = rangeSource(soprano, span), p = runningPreset(source);
    assert.equal(fitsStorage(p), false);
    assert.throws(() => normalizePreset(source), /Invalid/);
    const sent = captureRange(p, false, true);
    assert.deepEqual([sent.source.collection!.version, sent.pool], [2, p.pool.map(pitchLabel)], 'a class or link would get its version 2 form, never other notes');
    assert.throws(() => requireSendable(sent), /can’t be shared yet/);
    assert.deepEqual(expansionPlan(p), []);
    const stored = normalizePreset(storedSource(source));
    assert.deepEqual(stored.key, conventionalKey(p.key));
    assert.deepEqual(stored.pool.map(chromatic), p.pool.map(chromatic), 'Custom opens the same sounds under the ordinary key');
  }
  const ordinary = rangeSource(soprano, from('Ab3'));
  assert.equal(storedSource(ordinary), ordinary);
  assert.deepEqual(runningPreset(ordinary), normalizePreset(ordinary));
});
test('movable Do follows the written degrees of a theoretical key', () => {
  const p = play(from('G#3'));
  assert.ok(movableReady(p));
  assert.deepEqual(p.pool.map(note => syllableFor(note.letter, p.key.tonic.letter)), ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti', 'Do']);
  for (const tonic of tonics) assert.ok(sameSound(conventionalKey(majorKey(tonic)).tonic, tonic));
});
