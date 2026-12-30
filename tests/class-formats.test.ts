import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vocabulary, type Vocabulary } from './class-vocabulary.ts';
import { range, reference, selection } from './musical-model-support.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, presets, type Preset, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { captureRange, notesAdapter, type NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { openSaved, storedForm } from '../src/apps/tunotes/domain/saved-range.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { classActivities, type ClassActivity } from '../src/shared/classroom/activities.ts';
import { classFormats, declaredFormats, readDeclaration } from '../src/shared/classroom/formats.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { adapterFor } from '../src/shared/classroom/projector-demo.ts';
// @ts-expect-error classroom/worker.js is plain JS without a declaration file.
import { Room } from '../classroom/worker.js';

const baseline = JSON.parse(readFileSync(new URL('./fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8')) as
  { activities: Record<string, { examples: unknown[]; accepts: Vocabulary }> };

test('a declaration is a list of exact known names, and anything else is the baseline', () => {
  const read = (value: unknown) => readDeclaration(value).join(',');
  assert.equal(read(declaredFormats()), classFormats.join(','));
  for (const value of [undefined, null, '', 7, {}, ['range-collection-1'], 'RANGE-COLLECTION-1', ' range-collection-1', 'range-collection-9', '\u0000%%%,,,{}', 'range-collection-1,' + 'x'.repeat(300)]) assert.equal(read(value), '', String(value).slice(0, 30));
  assert.equal(read('mouse-telepathy,range-collection-1,serial-A1B2C3,range-collection-1'), 'range-collection-1');
  assert.ok(declaredFormats().length <= 256, 'readDeclaration must accept every page of this version');
  assert.ok(classFormats.every(name => /^[a-z]+(-[a-z]+)*-\d+$/.test(name)));
});
test('the class server keeps a declaration with the socket only, and repeats no text it was sent', async t => {
  let kept: Record<string, unknown> = {};
  const state = { round: 'r', suite: true, expires: Date.now() + 60000, projected: { kind: 'rhythm' }, teacher: crypto.randomUUID() }, sent: string[] = [], writes: string[] = [];
  const socket = { serializeAttachment: (value: typeof kept) => { kept = structuredClone(value); }, deserializeAttachment: () => kept, send: (text: string) => sent.push(text) };
  const globals = globalThis as unknown as Record<string, unknown>, before = { pair: globals.WebSocketPair, response: globals.Response };
  t.after(() => { globals.WebSocketPair = before.pair; globals.Response = before.response; });
  globals.WebSocketPair = function () { return { 0: {}, 1: socket }; };
  globals.Response = class { status: number; constructor(_: unknown, init: { status: number }) { this.status = init.status; } static json = (_: unknown, init: { status: number }) => ({ status: init.status }); };
  const room = Object.assign(Object.create(Room.prototype), { load: () => state, save: () => writes.push('save'), ctx: { getWebSockets: () => [], acceptWebSocket() {} }, query(sql: string) { if (/INSERT|UPDATE|DELETE|CREATE/.test(sql)) writes.push(sql); return []; } });
  for (const [query, expected] of [['', undefined], ['?reads=serial-A1B2C3,uncommon-names-1', ['uncommon-names-1']], ['?reads=' + 'x'.repeat(5000), undefined]] as const) {
    const response = await room.fetch({ url: 'http://localhost/class-api/ABCDEF/live' + query, headers: new Headers({ Upgrade: 'websocket', 'Sec-WebSocket-Protocol': 'room, ' + state.teacher }) });
    assert.equal(response.status, 101);
    assert.deepEqual(kept.reads, expected);
    assert.equal(kept.role, 'teacher');
  }
  assert.deepEqual(writes, []);
  assert.doesNotMatch(sent.join(), /A1B2C3|xxxx/);
  assert.deepEqual(JSON.parse(sent[0]!).classMode.reads, classFormats);
});

const collection = { version: 1 as const, linked: true, include: ['F♯'], exclude: ['B'] };
const activity = (preset: Preset, mode = 'practice') => notesAdapter.validate({ mode, ranges: [captureRange(preset, false, true)], pace: 'instant', intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' }) as NotesActivity;
const key = (name: string, more: Partial<PresetSource> = {}) => normalizePreset(range(name, more));
test('a payload needs exactly the formats that a baseline page would refuse or get wrong', () => {
  const needs = (...values: unknown[]) => requiredFormats(...values).sort().join(' ');
  for (const name of Object.keys(reference.conventionalMajorScales)) {
    const own = reference.conventionalMajorScales[name]!.split(' ').some(note => ['E#', 'B#', 'Cb', 'Fb'].includes(note));
    const expected = own ? 'uncommon-names-1' : '', preset = key(name);
    assert.equal(needs(activity(preset)), expected, name + ' in Practice');
    assert.equal(needs({ range: gameNotes(preset, 'names') }), expected, name + ' in Uno Says');
    assert.equal(needs({ range: gameNotes(preset, 'trumpet-bb') }), '', name + ' by fingering, which baseline pages play');
    const yard = (input: 'names' | 'trumpet-bb') => yardAdapter.validate({ timerMode: '2m', input, muted: false, expansionModel: 'yard-v1', range: captureYardRange(preset, input, false, true) });
    assert.equal(needs(yard('names')), expected, name + ' in Yard Guard');
    assert.equal(needs(yard('trumpet-bb')), '');
  }
  // An added E♯ in C major has no name button on any page, so nobody loses it.
  assert.equal(needs({ range: { ...gameNotes(presets[2], 'names'), notes: ['E♯5'] } }), '');
  assert.equal(needs(activity(key('C', { collection }))), 'range-collection-1');
  assert.equal(needs(activity(key('F#', { range: ['F#4', 'F#5'], collection: { ...collection, include: [], exclude: [] } }))), 'range-collection-1 uncommon-names-1');
  assert.equal(needs({ range: gameNotes({ ...selection('E#5'), key: keySignature('F#') }, 'names') }, activity(key('C', { collection }))), 'range-collection-1 uncommon-names-1', 'several payloads together');
  assert.equal(needs(null, undefined, 'collection', 5, []), '');
});
test('a game answered with slide positions needs its own format', () => {
  const preset = presets.find(p => p.id === 'trombone-one-octave')!;
  assert.deepEqual(requiredFormats({ range: gameNotes(preset, 'trombone') }), ['slide-positions-1']);
  assert.deepEqual(requiredFormats(yardAdapter.validate({ timerMode: '2m', input: 'trombone', muted: false, expansionModel: 'yard-v1', range: captureYardRange(preset, 'trombone', false, true) })), ['slide-positions-1']);
  assert.deepEqual(requiredFormats({ range: gameNotes(preset, 'names') }, activity(preset)), [], 'trombone notes alone are nobody’s news');
});
test('a format newer than the list is needed by nobody’s declaration', () => {
  for (const later of [{ version: 3 }, { version: '2' }, {}, null, 'one']) {
    const needs = requiredFormats({ source: { collection: later } });
    assert.deepEqual(needs, ['unregistered']);
    assert.equal(canRead(classFormats, needs), false);
  }
  assert.deepEqual(readDeclaration('unregistered'), []);
  assert.equal(canRead(undefined, []), true);
  assert.equal(canRead(undefined, ['range-collection-1']), false);
  assert.equal(canRead(['uncommon-names-1'], ['range-collection-1', 'uncommon-names-1']), false);
});
test('movable Do in Practice needs the uncommon names, because baseline pages check the range first', () => {
  for (const name of ['F#', 'C#', 'Gb', 'Cb']) {
    const value = notesAdapter.validate({ ...activity(key(name)), solfege: 'movable' });
    assert.deepEqual(requiredFormats(value), ['uncommon-names-1'], name);
    // Games look the notes up without the names' buttons.
    assert.deepEqual(requiredFormats({ range: gameNotes(key(name), 'movable-do') }), [], name);
  }
  assert.deepEqual(requiredFormats(notesAdapter.validate({ ...activity(key('D')), solfege: 'movable' })), []);
});
test('a range with double sharps or flats has its own format, which says nothing about version 1', () => {
  const source: PresetSource = { ...range('F#'), id: 'custom-shared', range: ['F#4', 'F#5'], collection: { version: 1, linked: true, include: ['F𝄪'], exclude: [] } };
  const value = activity(openSaved(storedForm(source)));
  assert.deepEqual(requiredFormats(value).sort(), ['range-collection-2', 'uncommon-names-1']);
  assert.equal(canRead(['range-collection-1', 'uncommon-names-1'], requiredFormats(value)), false);
});

/** New since the baseline, with the format that `requiredFormats` reports for it. */
const registered: Record<string, string> = { collection: 'range-collection-1', drill: 'chromatic-solfege-1', trombone: 'slide-positions-1', goal: 'merge-beats-1' };
const advice = `Released pages do not know this. Give it a name in formats.ts, find it in format-needs.ts, and list it in this test. See docs/architecture/class-formats.md.`;
test('every field, choice and activity that a class can send is in the baseline or has a format name', () => {
  assert.deepEqual(Object.keys(classActivities).filter(id => !baseline.activities[id]), [], 'New activity. ' + advice);
  const added = new Set<string>();
  for (const [id, { examples, accepts }] of Object.entries(baseline.activities)) {
    const { validate } = adapterFor(id as ClassActivity);
    for (const [path, names] of Object.entries(vocabulary(validate, examples)))
      for (const name of names) if (!accepts[path]?.includes(name)) {
        assert.ok(registered[name], `${id}: ${path} accepts “${name}”. ${advice}`);
        added.add(name);
      }
  }
  assert.deepEqual([...added], Object.keys(registered));
  assert.ok(Object.values(registered).every(name => (classFormats as readonly string[]).includes(name)));
});
test('everything that baseline pages can send is still accepted, and needs no format', () => {
  for (const [id, { examples }] of Object.entries(baseline.activities)) for (const example of examples)
    assert.deepEqual(requiredFormats(adapterFor(id as ClassActivity).validate(structuredClone(example))), [], id);
});
test('the guard notices a new field and a new choice', () => {
  const { validate } = adapterFor('mutt-merge'), examples = baseline.activities['yard-sweeper']!.examples;
  assert.deepEqual(vocabulary(validate, [{ layout: 3 }]), { '.': ['goal', 'layout'] });
  assert.ok(vocabulary(adapterFor('yard-sweeper').validate, examples)['.size=']!.includes('Medium'));
});
