/** Where today's one-accidental limit is enforced, and where it fails silently.
 * "Contract" tests protect behavior that must stay until a later slice changes it on purpose.
 * "Known defect" tests record a problem so that its fix is visible. They do not endorse it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, range, reference, seeded, selection } from './musical-model-support.ts';
import { disjointFingeringNeighbors, hornFingering, trumpetFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { missingAccidentalHint } from '../src/apps/tunotes/domain/keyboard-guidance.ts';
import { C_MAJOR, chromatic, keyAccidental, keySignature, parsePitch, pitchLabel, spelling, type Accidental, type AnswerSpelling, type WrittenPitch } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import type { Observation } from '../src/apps/tunotes/engine/practice.ts';
import { parseBackup, serialize, type Snapshot } from '../src/apps/tunotes/persistence/store.ts';
import { gameNotes, memoryAdapter, validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { captureRange, validateRange } from '../src/apps/tunotes/sharing.ts';
import { accidentalGlyph, renderStaff, renderStaffQueue } from '../src/apps/tunotes/ui/staff.ts';
import { canonical } from '../src/shared/canonical.ts';
import { noteName } from '../src/music/pitch.ts';

/** Compile-time contract, checked by `npm run typecheck`. Widening `Accidental` alone gave one compiler error
 * and no failing test, while F𝄪 was labelled, stored and drawn as F. If this line fails, read musical-model.md. */
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const oneAccidental: [Same<Accidental, -1 | 0 | 1>, Same<AnswerSpelling['accidental'], -1 | 0 | 1>, Same<Preset['pool'][number]['accidental'], -1 | 0 | 1>, Same<Observation['pitch']['accidental'], -1 | 0 | 1>]
  = [true, true, true, true];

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
  assert.ok(oneAccidental.every(Boolean));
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
test('contract: the class Worker refuses a double accidental answer', async () => {
  // The Worker is untyped JavaScript.
  const { Room } = await import('../classroom/worker.js' as string), { newRelay, relayCommand } = await import('../classroom/hot-dog.js' as string);
  const send = async (answer: string) => {
    let stored: string | null = null;
    const state = { round: 'r', expires: Date.now() + 60000, collective: true, mode: 'practice', prompt: { id: 1 }, settings: {} };
    const room = Object.assign(Object.create(Room.prototype), { load: () => state, broadcast() {}, query(sql: string, ...values: string[]) { if (sql.startsWith('UPDATE')) stored = values[0]!; return [{ name: 'A', answer: stored }]; } });
    await room.webSocketMessage({ deserializeAttachment: () => ({ role: 'student', name: 'A' }), send() {} }, JSON.stringify({ action: 'noteAnswer', round: 'r', prompt: 1, answer }));
    return stored;
  };
  assert.equal(await send('F♯'), '"F♯"');
  assert.equal(await send('E♯'), '"E♯"');
  assert.equal(await send('F𝄪'), null);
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

test('contract: a double accidental that bypasses the types is refused, never renamed', () => {
  // Before the spelling module these returned F4, B, "Use → + F for F" and one sharp.
  const refusal = { name: 'UnsupportedSpelling', message: 'Unsupported spelling: F𝄪 needs a double accidental.' };
  assert.throws(() => pitchLabel(double('F', 2)), refusal);
  assert.throws(() => spelling(double('B', -2)), { name: 'UnsupportedSpelling' });
  assert.throws(() => missingAccidentalHint('F', double('F', 2), presets[2]!), refusal);
  // G♯ major needs F𝄪. Its other letters still take one sharp.
  assert.throws(() => keyAccidental('F', { ...C_MAJOR, fifths: 8 }), refusal);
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
test('known defect, slice 4: F♯ and F are announced with the same words', () => {
  const words = (note: string) => draw(() => renderStaff(parsePitch(note), 'treble', C_MAJOR)).attributes['aria-label'];
  assert.equal(words('F#4'), words('F4'));
});
test('known defect, slice 6: the note queue draws no natural after F♯', () => {
  const entries = ['F#4', 'F4'].map(note => ({ pitch: parsePitch(note), clef: 'treble' as const }));
  assert.deepEqual(accidentals(draw(() => renderStaffQueue(entries, C_MAJOR))), [glyph(1)]);
});
test('known defect, slice 6: the microphone readout can rename the exercise note', () => {
  assert.equal(noteName(chromatic(parsePitch('Db4'))), 'C♯4');
});
test('known defect, slice 9: the accidental drawing falls back to a natural for a double', () => {
  assert.equal(glyph(2), glyph(0));
  assert.equal(glyph(-2), glyph(0));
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
