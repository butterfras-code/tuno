/** Where today's one-accidental limit is enforced, and where it fails silently.
 * "Contract" tests protect behavior that must stay until a later slice changes it on purpose.
 * "Known defect" tests record a problem so that its fix is visible. They do not endorse it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, range, reference, seeded, selection } from './musical-model-support.ts';
import { disjointFingeringNeighbors, hornFingering, trumpetFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { missingAccidentalHint } from '../src/apps/tunotes/domain/keyboard-guidance.ts';
import { C_MAJOR, chromatic, keyAccidental, keyNames, keySignature, letters, parsePitch, pitchLabel, soundLabel, spelling, storable, type Accidental, type AnswerSpelling, type Clef, type WrittenPitch } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import type { Observation } from '../src/apps/tunotes/engine/practice.ts';
import { parseBackup, serialize, type Snapshot } from '../src/apps/tunotes/persistence/store.ts';
import { gameNotes, memoryAdapter, validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { captureRange, validateRange } from '../src/apps/tunotes/sharing.ts';
import { accidentalGlyph, renderStaff, renderStaffQueue, type StaffKey } from '../src/apps/tunotes/ui/staff.ts';
import { parsePitch as parseWritten, parseSpelling, type Alteration, type SpelledPitch } from '../src/music/spelling.ts';
import { canonical } from '../src/shared/canonical.ts';
import { noteName } from '../src/music/pitch.ts';

/** Compile-time contract, checked by `npm run typecheck`. Widening `Accidental` alone gave one compiler error
 * and no failing test, while F𝄪 was labelled, stored and drawn as F. If this line fails, read musical-model.md. */
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const oneAccidental: [Same<Accidental, -1 | 0 | 1>, Same<AnswerSpelling['accidental'], -1 | 0 | 1>, Same<WrittenPitch['accidental'], -1 | 0 | 1>]
  = [true, true, true];
/** A running exercise may hold a double accidental. `storable()` and `fitsStorage()` stand between it and every stored or sent format. */
const exercise: [Same<Preset['pool'][number]['accidental'], Alteration>, Same<Observation['pitch']['accidental'], Alteration>] = [true, true];

/** Values that the current types forbid, but untyped JSON or a widened type could deliver. */
const double = (letter: string, accidental: number, octave = 4) => ({ letter, accidental, octave }) as unknown as WrittenPitch;
const saved = () => fixture<Snapshot>('saved-work-v7.json') as unknown as { customPresets: Record<string, unknown>[]; profiles: { contexts: { fingerprint: string; notes: Record<string, { pitch: { accidental: number }; answer: Record<string, unknown> }[]> }[] }[] };
/** The changed row leaves every screen, and its stored form does not change. Nothing else is set aside. */
const setsAside = (change: (data: ReturnType<typeof saved>) => unknown) => {
  const data = saved(), row = change(data), opened = parseBackup(JSON.stringify(data));
  const unread = [...opened.unread ?? [], ...opened.profiles.flatMap(profile => [...profile.unread?.results ?? [], ...profile.unread?.contexts ?? []])];
  assert.deepEqual(unread.map(entry => entry.raw), [row]);
  assert.deepEqual(canonical(JSON.parse(serialize(opened))), canonical(data));
};

test('contract: current app data allows at most one sharp or flat', () => {
  assert.ok(oneAccidental.every(Boolean) && exercise.every(Boolean));
  for (const source of ['F##4', 'Bbb4', 'F𝄪4', 'B𝄫4', 'F♯4', 'F#9', 'H4', 'f4', 'F4 ', ''])
    assert.throws(() => parsePitch(source), { message: `Invalid written pitch: ${source}; use C4, Bb3 or F#4 (octaves 0–8).` });
  for (const name of ['G#', 'D#', 'A#', 'E#', 'B#', 'Fb', 'c', '']) assert.throws(() => keySignature(name), { message: 'Choose a supported major key.' });
  assert.throws(() => normalizePreset(range('C', { exactRange: true, range: ['F##4', 'C5'] })), /Invalid written pitch/);
});
test('contract: version 1 backups set a double accidental aside in ranges, history, answers and contexts, and never simplify it', () => {
  assert.ok(parseBackup(JSON.stringify(saved())));
  setsAside(data => { data.customPresets[3]!.range = ['F##4', 'C5']; return data.customPresets[3]; });
  setsAside(data => { data.profiles[0]!.contexts[0]!.notes['F4']![1]!.pitch.accidental = 2; return data.profiles[0]!.contexts[0]; });
  setsAside(data => { data.profiles[0]!.contexts[0]!.notes['B♭4']![1]!.answer.accidental = -2; return data.profiles[0]!.contexts[0]; });
  setsAside(data => { const context = data.profiles[0]!.contexts[0]!; context.fingerprint = context.fingerprint.replace('F4', 'F𝄪4'); return context; });
});
test('contract: version 1 links and class ranges refuse a double accidental', () => {
  const plain = captureRange(presets[2]!, false, false), game = gameNotes(presets[2], 'names');
  assert.throws(() => validateRange({ ...plain, source: { ...plain.source, range: ['F##4', 'F5'] } }));
  assert.throws(() => validateRange({ ...plain, pool: plain.pool.map(note => note === 'F4' ? 'F𝄪4' : note) }), /same notes/);
  assert.throws(() => validateGameNotes({ ...game, notes: ['F𝄪4'] }), /Choose notes from the selected range/);
});
test('contract: the class Worker takes a double accidental answer only in a range that has them', async () => {
  // The Worker is untyped JavaScript.
  const { Room } = await import('../classroom/worker.js' as string), { newRelay, relayCommand } = await import('../classroom/hot-dog.js' as string);
  const send = async (answer: string, settings = {}) => {
    let stored: string | null = null;
    const state = { round: 'r', expires: Date.now() + 60000, collective: true, mode: 'practice', prompt: { id: 1 }, settings };
    const room = Object.assign(Object.create(Room.prototype), { load: () => state, broadcast() {}, query(sql: string, ...values: string[]) { if (sql.startsWith('UPDATE')) stored = values[0]!; return [{ name: 'A', answer: stored }]; } });
    await room.webSocketMessage({ deserializeAttachment: () => ({ role: 'student', name: 'A' }), send() {} }, JSON.stringify({ action: 'noteAnswer', round: 'r', prompt: 1, answer }));
    return stored;
  };
  assert.equal(await send('F♯'), '"F♯"');
  assert.equal(await send('E♯'), '"E♯"');
  assert.equal(await send('F𝄪'), null);
  assert.equal(await send('F𝄪', { ranges: [{ source: {} }] }), null);
  const written = { ranges: [{ source: { collection: { version: 2 } } }] };
  assert.equal(await send('F𝄪', written), '"F𝄪"'); assert.equal(await send('F♯', written), '"F♯"'); assert.equal(await send('F♯♯', written), null);
  const relay = newRelay(), state = { relay, settings: { seats: [gameNotes(presets[2], 'names')] } };
  for (const name of ['A', 'B']) relayCommand(state, { role: 'student', name }, { action: 'relayReady' }, null, 0);
  relayCommand(state, { role: 'teacher' }, { action: 'relayStart', cap: 3 }, new Set(['A', 'B']), 0, () => 0);
  const act = (cmd: object) => relayCommand(state, { role: 'student', name: 'A' }, { turn: relay.turn, prompt: relay.players.A.prompt, ...cmd }, null, relay.opens + 1);
  assert.throws(() => act({ action: 'relayAnswer', answer: 'F𝄪' }), /Invalid relay command/);
  act({ action: 'relayAnswer', answer: relay.players.A.note.letter === 'A' ? 'B' : 'A' });
  assert.equal(relay.players.A.status, 'recovering');
  assert.throws(() => act({ action: 'relayPractice', answer: { letter: 'F', accidental: 2 } }), /Invalid relay command/);
});

test('contract: sound, fingering and microphone rules compare sounds, so F𝄪 already equals G', () => {
  const pool = [double('F', 2), parsePitch('G4'), parsePitch('A4')], preset = { ...selection('G4 A4'), pool };
  assert.equal(chromatic(pool[0]!), chromatic(pool[1]!));
  assert.throws(() => new NoteMemory({ ...preset, pool: pool.slice(0, 2) }, seeded(), 'mic'), /two different pitches/);
  assert.deepEqual(disjointFingeringNeighbors(pool, trumpetFingering).get(pool[0]!), [pool[2]]);
});

test('contract: a double accidental is named in full on screen, and refused by every one-accidental format', () => {
  const refusal = { name: 'UnsupportedSpelling', message: 'Unsupported spelling: F𝄪 needs a double accidental.' };
  assert.equal(pitchLabel(double('F', 2)), 'F𝄪4');
  assert.equal(spelling(double('B', -2)), 'B𝄫');
  assert.equal(missingAccidentalHint('F', double('F', 2), presets[2]!), 'Use Shift + ↑ + F for F𝄪');
  assert.throws(() => storable(double('F', 2)), refusal);
  assert.throws(() => captureRange({ ...presets[2]!, pool: [double('F', 2)] }, false, true), /same notes/, 'version 1 has no such note');
  assert.equal(keyAccidental('F', { ...C_MAJOR, fifths: 8 }), 2, 'G♯ major needs F𝄪. Its other letters still take one sharp');
  assert.equal(keyAccidental('C', { ...C_MAJOR, fifths: 8 }), 1);
});

// ── Drawing. A tiny DOM is enough because these functions only create and append nodes. ──
class Node {
  readonly attributes: Record<string, string> = {}; readonly children: Node[] = []; textContent = '';
  setAttribute(name: string, value: string) { this.attributes[name] = String(value); }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  append(...nodes: Node[]) { this.children.push(...nodes); }
  find(kind: string): Node[] { return this.children.flatMap(child => [...(child.attributes.class === kind ? [child] : []), ...child.find(kind)]); }
}
const draw = <T>(run: () => T) => {
  const before = globalThis.document;
  globalThis.document = { createElementNS: () => new Node() } as unknown as Document;
  try { return run() as unknown as Node; } finally { globalThis.document = before; }
};
const accidentals = (staff: Node) => staff.find('note-accidental').map(node => node.attributes.d);
const glyph = (value: number) => draw(() => accidentalGlyph(value, 0, 0, 'note-accidental')).attributes.d;

test('contract: the staff draws each single accidental once, and only when the signature does not supply it', () => {
  assert.equal(new Set([-1, 0, 1].map(glyph)).size, 3);
  const staff = (note: string, key = 'C', signature = true) => accidentals(draw(() => renderStaff(parsePitch(note), 'treble', keySignature(key), false, signature)));
  assert.deepEqual(staff('F#4'), [glyph(1)]);
  assert.deepEqual(staff('Bb4'), [glyph(-1)]);
  assert.deepEqual(staff('F4'), []);
  assert.deepEqual(staff('F#4', 'G'), []);
  assert.deepEqual(staff('F4', 'G'), [glyph(0)]);
  assert.deepEqual(staff('F#4', 'G', false), [glyph(1)]);
  for (const [name, scale] of Object.entries(reference.conventionalMajorScales))
    for (const note of scale.split(' ')) assert.deepEqual(staff(note + '4', name), [], `${note} in ${name}`);
});
test('two staves that look different are announced differently, and neither gives the answer away', () => {
  const staff = (pitch: SpelledPitch, key: string, signature: boolean) => draw(() => renderStaff(pitch, 'treble', keySignature(key), false, signature));
  assert.equal(staff(parsePitch('F#4'), 'C', true).attributes['aria-label'], 'treble clef, C major, first space from bottom, sharp before the note');
  assert.equal(staff(parsePitch('F4'), 'C', true).attributes['aria-label'], 'treble clef, C major, first space from bottom');
  assert.equal(staff(parsePitch('F4'), 'Gb', true).attributes['aria-label'], 'treble clef, G flat major, first space from bottom');
  for (const key of keyNames) for (const signature of [true, false]) {
    const drawings = new Map<string, string>();
    for (const letter of letters) for (const accidental of [-2, -1, 0, 1, 2] as const) for (const octave of [4, 5]) {
      const drawn = staff({ letter, accidental, octave }, key, signature), words = drawn.attributes['aria-label']!;
      const picture = JSON.stringify([accidentals(drawn), drawn.find('notehead').map(node => node.attributes.transform)]);
      assert.equal(drawings.get(words) ?? picture, picture, words);
      drawings.set(words, picture);
      assert.doesNotMatch(words.split(', ').slice(signature ? 2 : 3).join(), /\b[A-G]\b/);
    }
  }
});
test('the note queue prints every sign, and a natural after F♯', () => {
  const queue = (notes: string, key = 'C', options = {}) => accidentals(draw(() => renderStaffQueue(notes.split(' ').map(note => ({ pitch: parsePitch(note), clef: 'treble' as const })), keySignature(key), false, true, options)));
  assert.deepEqual(queue('F#4 F4 F4'), [glyph(1), glyph(0)]);
  assert.deepEqual(queue('F#4 F#4 F5'), [glyph(1), glyph(1)], 'each prompt repeats its own sign, and another octave is another place');
  assert.deepEqual(queue('F4 F#4', 'G'), [glyph(0), glyph(1)]);
  assert.deepEqual(queue('F4', 'C'), [], 'nothing to cancel once F♯ has left the staff');
  assert.deepEqual(queue('F#4 F4', 'C', { responseClef: 'treble' }), [glyph(1), glyph(0)], 'Uno Says replies');
  const next = draw(() => renderStaff(parsePitch('F#4'), 'treble', C_MAJOR, false, true, undefined, { pitch: parsePitch('F4'), clef: 'treble' }));
  assert.deepEqual(accidentals(next), [glyph(1), glyph(0)], 'the next note shown in Practice');
  assert.match(next.find('upcoming-note')[0]!.attributes['aria-label']!, /natural before the note$/);
});
test('a staff draws and describes a double sign', () => {
  const g = { tonic: parseSpelling('G#'), fifths: 8 };
  const staff = (note: string, key: StaffKey, signature = true, clef: Clef = 'treble') => draw(() => renderStaff(parseWritten(note), clef, key, false, signature));
  for (const [note, key, sign, words] of [
    ['F##4', keySignature('C'), 2, 'double sharp'], ['F##4', keySignature('F#'), 2, 'double sharp'], ['F##4', keySignature('Gb'), 2, 'double sharp'],
    ['Bbb4', keySignature('F'), -2, 'double flat'], ['Bbb4', keySignature('E'), -2, 'double flat'],
  ] as const) for (const clef of ['treble', 'bass', 'alto', 'tenor', 'treble-8'] as const) {
    const drawn = staff(note, key, true, clef);
    assert.deepEqual(accidentals(drawn), [glyph(sign)], `${note} ${clef}`);
    assert.ok(drawn.attributes['aria-label']!.endsWith(`, ${words} before the note`));
  }
  assert.deepEqual(accidentals(staff('F##4', g, false)), [glyph(2)]);
  assert.match(staff('F##4', g, false).attributes['aria-label']!, /^treble clef, G sharp major, accidentals on notes, first space from bottom, double sharp before the note$/);
  assert.deepEqual(accidentals(staff('F##4', g)), [], 'the signature already says F𝄪');
  const queue = (notes: string, key: string) => accidentals(draw(() => renderStaffQueue(notes.split(' ').map(note => ({ pitch: parseWritten(note), clef: 'treble' as const })), keySignature(key), false, true)));
  assert.deepEqual(queue('F##4 F#4 F4', 'C'), [2, 1, 0].map(glyph), 'one sharp or one natural is enough');
  assert.deepEqual(queue('F##4 F#4 F#4', 'G'), [2, 1].map(glyph), 'a reminder of the signature, once');
  assert.deepEqual(queue('Bbb4 Bb4 B4', 'F'), [-2, -1, 0].map(glyph));
  assert.deepEqual(queue('F##4 F##4 F##5', 'C'), [2, 2, 2].map(glyph));
});
test('no released range, key or link can hold a double accidental yet', () => {
  for (const preset of presets) for (const note of preset.pool) assert.ok(Math.abs(note.accidental) < 2);
  for (const name of ['G#', 'D#', 'A#', 'Fb']) assert.throws(() => keySignature(name));
  assert.throws(() => normalizePreset(range('C', { collection: { version: 1, linked: true, include: ['F𝄪'], exclude: [] } })));
  assert.throws(() => captureRange({ ...selection('F4 A4'), pool: [double('F', 2)] }, false, true));
});
test('readouts name a sound as the exercise writes it, and the tuner keeps its own names', () => {
  const sound = chromatic(parsePitch('Db4'));
  assert.equal(noteName(sound), 'C♯4', 'the tuner has no exercise to follow');
  assert.equal(soundLabel(sound), 'C♯4');
  assert.equal(soundLabel(sound, normalizePreset(range('Db'))), 'D♭4');
  assert.equal(soundLabel(sound, normalizePreset(range('A'))), 'C♯4');
  assert.equal(soundLabel(chromatic(parsePitch('F4')), normalizePreset(range('F#'))), 'E♯4', 'the key names a note that the range leaves out');
  assert.equal(soundLabel(chromatic(parsePitch('F#4')), normalizePreset(range('C'))), 'F♯4', 'no exercise name, so the usual one');
  assert.equal(soundLabel(chromatic(parsePitch('B#3')), selection('B#3 E4', { keyless: true })), 'B♯3', 'the octave belongs to the letter');
});
test('contract: a sign without a drawing is refused, never drawn as a natural', () => {
  assert.equal(new Set([-2, -1, 0, 1, 2].map(glyph)).size, 5);
  for (const value of [3, -3, 0.5]) assert.throws(() => glyph(value), { message: `No drawing for this accidental: ${value}.` });
});

// ── Known gaps in current data handling and setup ──
test('one range from a newer version is set aside and the rest of the backup opens', () => {
  setsAside(data => { data.customPresets.push({ ...data.customPresets[0]!, id: 'custom-newer', fromNewerVersion: true }); return data.customPresets.at(-1); });
});
test('known defect, slice 5: Uno Says never asks D5 on the two-octave horn card and does not say so', () => {
  const horn = presets.find(preset => preset.id === 'horn-f-two-octaves')!, near = disjointFingeringNeighbors(horn.pool, hornFingering);
  assert.deepEqual(horn.pool.filter(note => !near.get(note)!.length).map(pitchLabel), ['D5']);
  assert.ok(new NoteMemory(horn, seeded(), 'fingering', hornFingering), 'the game still starts');
});
test('known defect, slice 5: a teacher can share Uno Says with a range that cannot start', () => {
  const warmup = normalizePreset(range('C', { instrument: 'trumpet-bb', range: ['C4', 'G4'] }));
  const open = { ...warmup, pool: warmup.pool.filter(note => ['C4', 'G4'].includes(pitchLabel(note))) };
  assert.equal(memoryAdapter.validate({ range: gameNotes(open, 'trumpet-bb'), showKeySignature: false, micOffset: '2' }).range.notes.length, 2);
  assert.throws(() => new NoteMemory(open, seeded(), 'fingering', trumpetFingering), /no fingering in common/);
});
