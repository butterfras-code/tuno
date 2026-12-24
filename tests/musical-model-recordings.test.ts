/** Existing pools, history IDs, sequences, saved work and links, compared with recordings made on dev 2382cd8.
 * A recording says what tUno did. It does not say that every value is musically ideal.
 * See tests/fixtures/musical-model/README.md before changing a fixture.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { characterize, digest, display, fixture, reference, type Recording } from './musical-model-support.ts';
import { keyAccidental, keyName, keyNames, keySignature, letters, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { findPresetSource, fingerprint, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { memoryAdapter, relayAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { canonical } from '../src/shared/canonical.ts';
import { activityUrl, readActivityLink, type ActivityAdapter } from '../src/shared/sharing/activity-link.ts';

const recorded = fixture<Recording>('recorded.json'), current = characterize();

test('catalog cards keep their notes, history IDs, expansion, inputs and seeded sequences', () => {
  assert.deepEqual(Object.keys(current.catalog), Object.keys(recorded.catalog));
  // Compare one card at a time so a failure names the card and the field.
  for (const [id, row] of Object.entries(recorded.catalog)) assert.deepEqual(current.catalog[id], row, id);
});
test('readable seeded sequences are unchanged in Practice, Uno Says, Yard Guard and Class Mode', () => {
  assert.deepEqual(current.examples, recorded.examples);
});
test('every key keeps its Practice notes, game notes, policies and custom-editor results', () => {
  assert.deepEqual(current.keys, recorded.keys);
  assert.deepEqual(current.policies, recorded.policies);
});
test('sound, letter position, staff places and fingering charts are unchanged', () => {
  assert.deepEqual(current.spellings, recorded.spellings);
  assert.deepEqual(current.charts, recorded.charts);
});

test('all 15 signatures agree with hand-entered major scales', () => {
  assert.deepEqual(Object.keys(reference.conventionalMajorScales), [...keyNames]);
  for (const [name, scale] of Object.entries(reference.conventionalMajorScales)) {
    const key = keySignature(name), expected = scale.split(' ').map(display);
    const inKey = letters.map(letter => spelling({ letter, accidental: keyAccidental(letter, key) }));
    assert.deepEqual([...inKey].sort(), [...expected].sort(), name);
    assert.equal(spelling(key.tonic), expected[0]);
    assert.equal(keyName(key), name);
    // The full range used by games and worksheets contains the whole scale.
    const pool = recorded.keys[name]!.gamesAndWorksheets.split(' ').map(label => label.slice(0, -1));
    assert.deepEqual([...new Set(pool)].sort(), [...expected].sort(), name);
  }
});

test('a saved backup opens and writes back without a changed field', () => {
  const saved = fixture<ReturnType<typeof parseBackup>>('saved-work-v7.json');
  const opened = parseBackup(JSON.stringify(saved));
  assert.deepEqual(canonical(opened), canonical(saved));
  assert.deepEqual(canonical(parseBackup(JSON.stringify(opened))), canonical(saved), 'a second save is stable');
});
test('new practice continues the history of a saved range', () => {
  const saved = parseBackup(JSON.stringify(fixture('saved-work-v7.json')));
  const history = new Set(saved.profiles[0]!.contexts.map(context => context.fingerprint));
  const continues = (id: string, adaptive = false, activity: 'practice' | 'challenge' = 'practice') =>
    history.has(fingerprint(normalizePreset(findPresetSource(id, saved.customPresets, 'custom')!), adaptive, activity));
  assert.ok(continues('custom-warmup'));
  assert.ok(continues('custom-f-sharp'));
  assert.ok(continues('custom-chromatic'));
  assert.ok(continues('custom-editor', false, 'challenge'));
  assert.ok(continues('trumpet-bb-starter', true));
  // C♭ major stays in the backup, although new Practice cannot start it.
  assert.throws(() => continues('custom-c-flat'), /C♭ major is unavailable/);
});

test('links already sent to students open with the same notes', async () => {
  const adapters: Record<string, ActivityAdapter<unknown>> = Object.fromEntries(
    [notesAdapter, memoryAdapter, relayAdapter, yardAdapter].map(adapter => [adapter.app, adapter as ActivityAdapter<unknown>]));
  for (const link of fixture<{ about: string; app: string; notes: string; url: string }[]>('links-v1.json')) {
    const adapter = adapters[link.app]!, result = await readActivityLink(link.url, adapter);
    assert.equal(result.kind, 'loaded', link.about);
    if (result.kind !== 'loaded') continue;
    const value = result.value as { ranges?: { pool: string[] }[]; range?: { pool?: string[]; notes?: string[] }; seats?: { notes: string[] }[] };
    const notes = value.ranges?.[0]!.pool ?? value.range?.pool ?? value.range?.notes ?? value.seats![0]!.notes;
    assert.equal(notes.join(' '), link.notes, link.about);
    assert.deepEqual(await readActivityLink(await activityUrl('https://tuno.cc/', adapter, result.value), adapter), result, link.about);
  }
});
test('recordings are deterministic', () => assert.equal(digest(characterize()), digest(current)));
