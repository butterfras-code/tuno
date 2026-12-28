/** Built-in ranges may be renamed or get another full range. Links, assignments and progress from before keep their notes.
 * No real range changed yet, so these tests run a copy of the source with a changed catalog.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import type { RangeSelection } from '../src/apps/tunotes/sharing.ts';
import { fingerprint, matchingCatalogPreset, normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { captureRange, notesAdapter, validateRange } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { gameNotes, memoryAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { emptySnapshot, readSnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { parsePitch, pitchLabel, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { lessonFor } from '../src/shared/classroom/lessons.ts';
import type { View } from '../src/shared/classroom/connection.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
interface Row { source: PresetSource; notes: string; grows: string }
const { rows }: { rows: Row[] } = JSON.parse(readFileSync(join(root, 'tests/fixtures/musical-model/catalog-v1.json'), 'utf8'));
const groups = (text: string) => text ? text.split(' | ').map(group => group.split(' ')) : [];
const sent = ({ source, notes, grows }: Row): RangeSelection => ({ source, pool: notes.split(' '), expansionPools: groups(grows), adaptive: true, showKeySignature: true });
const row = (id: string) => rows.find(row => row.source.id === id)!;
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

test('every built-in range that grows still opens as it was sent, with its exact notes and steps', () => {
  // When this fails because a definition changed on purpose, copy the old one from the fixture to catalog-history.ts.
  for (const old of rows) {
    const range = validateRange(plain(sent(old))), about = old.source.id;
    assert.deepEqual([range.pool, range.expansionPools], [sent(old).pool, sent(old).expansionPools], about);
    assert.deepEqual(plain(validateRange(range)), plain(range), `${about} has one form`);
    assert.ok(matchingCatalogPreset(normalizePreset(old.source)), about);
  }
});
test('a link shows the name that tUno gives the range, not the sender’s', () => {
  const range = sent(row('trumpet-bb-starter'));
  assert.equal(validateRange({ ...range, source: { ...range.source, name: 'Hello' } }).source.name, 'B♭ Trumpet — Big 5');
  assert.throws(() => validateRange({ ...range, source: { ...range.source, expansion: ['C2', 'C7'] } }), /no longer supported/, 'a full range that tUno never had');
  assert.throws(() => validateRange({ ...range, expansionPools: range.expansionPools.slice(1) }), /no longer supported/);
});

/** This source with another catalog, as a later release would have it. */
async function release(t: test.TestContext, change: (catalog: string) => string, earlier: readonly PresetSource[]) {
  const folder = mkdtempSync(join(tmpdir(), 'tuno-catalog-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(join(root, 'src'), join(folder, 'src'), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'));
  writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
  const catalog = join(folder, 'src/apps/tunotes/domain/presets.ts'), before = readFileSync(catalog, 'utf8'), after = change(before);
  assert.notEqual(after, before, 'the simulated change applies');
  writeFileSync(catalog, after);
  writeFileSync(join(folder, 'src/apps/tunotes/domain/catalog-history.ts'), `export const earlierDefinitions = ${JSON.stringify(earlier)};`);
  const load = <T>(file: string): Promise<T> => import(pathToFileURL(join(folder, 'src', file)).href);
  return {
    sharing: await load<typeof import('../src/apps/tunotes/sharing.ts')>('apps/tunotes/sharing.ts'),
    links: await load<typeof import('../src/shared/sharing/activity-link.ts')>('shared/sharing/activity-link.ts'),
    yard: await load<typeof import('../src/apps/tunotes/yard-sharing.ts')>('apps/tunotes/yard-sharing.ts'),
    games: await load<typeof import('../src/apps/tunotes/arcade-sharing.ts')>('apps/tunotes/arcade-sharing.ts'),
    store: await load<typeof import('../src/apps/tunotes/persistence/store.ts')>('apps/tunotes/persistence/store.ts'),
    operations: await load<typeof import('../src/apps/tunotes/persistence/operations.ts')>('apps/tunotes/persistence/operations.ts'),
    adaptive: await load<typeof import('../src/apps/tunotes/engine/adaptive.ts')>('apps/tunotes/engine/adaptive.ts'),
    presets: await load<typeof import('../src/apps/tunotes/domain/presets.ts')>('apps/tunotes/domain/presets.ts'),
    receive: await load<typeof import('../src/shared/classroom/receive.ts')>('shared/classroom/receive.ts'),
    lessons: await load<typeof import('../src/shared/classroom/lessons.ts')>('shared/classroom/lessons.ts'),
  };
}
const horn = row('horn-f-starter');
const activity = (range: RangeSelection) => ({ mode: 'practice' as const, ranges: [range], pace: 'instant' as const, intro: false, rules: defaultTimed, format: 'turns' as const });
const labels = (steps: readonly (readonly SpelledPitch[])[]) => steps.map(step => step.map(pitchLabel));
/** What this release sends today, made before the simulated change. */
const link = () => activityUrl('https://tuno.cc/', notesAdapter, activity(captureRange(presets.find(p => p.id === 'horn-f-starter')!, true, true)));

const renamed = (catalog: string) => catalog.replace("name: 'F Horn'", "name: 'French horn'");
const higher = (catalog: string) => renamed(catalog).replace("full: ['C2','G5']", "full: ['F3','G5']").replace("full: ['C3','E5']", "full: ['C3','C6']");

test('a renamed built-in range needs no record, and old links show the new name', async t => {
  const later = await release(t, renamed, []), result = await later.links.readActivityLink(await link(), later.sharing.notesAdapter);
  assert.equal(result.kind, 'loaded'); if (result.kind !== 'loaded') return;
  const range = result.value.ranges[0]!;
  assert.deepEqual([range.source.name, range.pool, range.expansionPools], ['French horn — Big 5: C', sent(horn).pool, sent(horn).expansionPools]);
  // A lesson prepared before the change is still ready to start.
  const prepared = plain(lessonFor('practice', activity(captureRange(presets.find(p => p.id === 'horn-f-starter')!, true, true)), false, 'assigned'));
  assert.deepEqual(plain(later.lessons.checked(prepared)), plain({ ...prepared, settings: result.value }));
  assert.throws(() => later.lessons.checked({ ...prepared, settings: { ...prepared.settings as object, pace: 'click' } }));
});
test('without a record of the old full range, an old link is refused and not changed', async t => {
  const later = await release(t, higher, []);
  assert.throws(() => later.sharing.validateRange(plain(sent(horn))), /no longer supported with the same expansion/);
});
test('with a record, a smaller or larger full range keeps old links, assignments, games and lessons whole', async t => {
  const viola = row('viola-starter'), later = await release(t, higher, [horn.source, viola.source]);
  const result = await later.links.readActivityLink(await link(), later.sharing.notesAdapter);
  assert.equal(result.kind, 'loaded'); if (result.kind !== 'loaded') return;
  const range = result.value.ranges[0]!, preset = later.sharing.rangePreset(range);
  assert.deepEqual([range.source.name, range.source.expansion, range.pool, range.expansionPools], ['French horn — Big 5: C', ['C2', 'G5'], sent(horn).pool, sent(horn).expansionPools]);
  // The round itself grows by the steps that were sent, not by today's.
  assert.deepEqual(labels(later.adaptive.expansionPlan(preset)), sent(horn).expansionPools);
  // Today's range is its own: a new link has today's steps.
  const now = later.sharing.captureRange(later.presets.presets.find(p => p.id === 'horn-f-starter')!, true, true);
  assert.deepEqual(now.source.expansion, ['F3', 'G5']); assert.ok(now.expansionPools.length < range.expansionPools.length);
  assert.deepEqual(plain(later.sharing.validateRange(sent(viola))).expansionPools, sent(viola).expansionPools, 'a larger full range');
  // Sending it on gives the same activity again: the class server and every page repeat this check.
  assert.deepEqual(plain(later.sharing.notesAdapter.validate(result.value)), plain(result.value));
  const lesson = later.lessons.lessonFor('practice', result.value, false, 'assigned');
  assert.deepEqual(plain(later.lessons.checked(lesson)), plain(lesson));
  const view = { role: 'student', round: 1, exercise: null, classMode: { mode: 'practice', notes: plain(result.value) } } as unknown as View;
  assert.equal(later.receive.receiveActivity(view), view, 'a student page opens the assignment');
  // Games.
  const old = presets.find(p => p.id === 'horn-f-starter')!;
  const yard = yardAdapter.validate({ timerMode: '2m', muted: false, input: 'names', expansionModel: 'yard-v1', range: captureYardRange(old, 'names', true, true) });
  assert.deepEqual(later.yard.yardAdapter.validate(plain(yard)).range.expansionPools, yard.range.expansionPools);
  const memory = memoryAdapter.validate({ range: gameNotes(old, 'names'), showKeySignature: false, micOffset: '7' });
  assert.deepEqual(later.games.memoryAdapter.validate(plain(memory)).range.notes, memory.range.notes);
});
test('with other notes or another clef, an old link keeps its own notes and its own name', async t => {
  const moved = (catalog: string) => catalog.replace("start: { name: 'Big 5: C', range: ['C4','G4'], key: 'C' }, full: ['C2','G5']", "start: { name: 'Big 5: F', range: ['F3','C4'], key: 'F' }, full: ['C2','G5']");
  const later = await release(t, moved, [horn.source]), range = later.sharing.validateRange(plain(sent(horn)));
  assert.deepEqual([range.source.name, range.pool, range.expansionPools], ['F Horn — Big 5: C', sent(horn).pool, sent(horn).expansionPools]);
  const clef = await release(t, catalog => catalog.replace("id: 'euphonium', name: 'Euphonium (bass clef)', clef: 'bass'", "id: 'euphonium', name: 'Euphonium (bass clef)', clef: 'tenor'"), [row('euphonium-starter').source]);
  assert.equal(clef.sharing.validateRange(plain(sent(row('euphonium-starter')))).source.clef, 'bass');
});

test('progress past a later, smaller limit stays, and Adaptive does not run ahead', async t => {
  const preset = presets.find(p => p.id === 'horn-f-starter')!, steps = sent(horn).expansionPools, at = 1_700_000_000_000;
  const seen = (count: number) => [...sent(horn).pool, ...steps.slice(0, count).flat()];
  const saved = (count: number) => {
    const notes = Object.fromEntries(seen(count).map(label => {
      const pitch = parsePitch(label.replace('♭', 'b').replace('♯', '#')), { letter, accidental } = pitch;
      return [label, Array.from({ length: 5 }, () => ({ pitch, answer: { letter, accidental }, correct: true, responseMs: 900, activity: 'practice', preset: preset.id }))];
    }));
    return { ...emptySnapshot(), profiles: [{ id: 'one', name: 'One', results: [], defaultPresetId: preset.id,
      contexts: [{ fingerprint: fingerprint(preset, true), version: 1, updated: at, notes, learning: { algorithmVersion: 1, expansionCount: count } }] }] };
  };
  const full = saved(steps.length), part = saved(12);
  for (const data of [full, part]) assert.deepEqual(plain(readSnapshot(plain(data))), plain(data), 'today');
  const later = await release(t, higher, [horn.source, row('viola-starter').source]), today = later.presets.presets.find(p => p.id === preset.id)!;
  const plan = labels(later.adaptive.expansionPlan(today));
  assert.ok(plan.length < steps.length);
  for (const [data, count] of [[full, steps.length], [part, 12]] as const) {
    const opened = later.store.readSnapshot(plain(data));
    assert.deepEqual(plain(opened), plain(data), 'nothing is set aside, shortened or rewritten');
    assert.deepEqual(plain(later.store.validateSnapshot(opened)), plain(data), 'and it can be saved again');
    const context = later.operations.savedContext(opened.profiles[0], today, true, 'practice')!;
    const asked = later.adaptive.activePool(today, context.learning).map(pitchLabel);
    assert.ok(asked.every(label => seen(count).includes(label)), 'only notes the student has met');
    assert.deepEqual(new Set(asked), new Set(seen(count).filter(label => [...sent(horn).pool, ...plan.flat()].includes(label))), 'and all of them that remain');
  }
  // Without the rule, twelve steps now also reach G5, which nobody has answered.
  const ahead = later.adaptive.activePool(today, { algorithmVersion: 1, expansionCount: 12 }).map(pitchLabel);
  assert.ok(ahead.includes('G5') && !seen(12).includes('G5'));
});
