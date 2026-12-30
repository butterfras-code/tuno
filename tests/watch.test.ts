import assert from 'node:assert/strict';
import test from 'node:test';
import { linkedInstrument, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { parseSpelling, spoken } from '../src/music/spelling.ts';
import { readActivityLink } from '../src/shared/sharing/activity-link.ts';
import { calls, slates } from '../src/official/watch/booth/calls.ts';
import { cueAt, cueTimes } from '../src/official/watch/booth/cues.ts';
import { areas, catalog, journeyById, rotation } from '../src/watch/catalog.ts';
import { scripts } from '../src/watch/journeys/index.ts';
import { answerButton, readStaff } from '../src/watch/journeys/staff.ts';
import { modes, neighbor, nextSpeed, playlist, readAddress, speeds, variantFor, writeAddress } from '../src/watch/program.ts';
import { turns } from '../src/watch/turns.ts';

const named = (label: string) => { const note = readStaff(label); return spoken(note) + ' ' + note.octave; };

test('read lines, spaces and ledger lines on either staff', () => {
  const places = ['first line', 'first space', 'second line', 'second space', 'third line', 'third space', 'fourth line', 'fourth space', 'fifth line'];
  for (const [clef, letters] of [['treble', 'EFGABCDEF'], ['bass', 'GABCDEFGA']] as const) {
    assert.equal(places.map(place => readStaff(`${clef} clef, no key signature, ${place} from bottom`).letter).join(''), letters);
  }
  assert.equal(named('treble clef, no key signature, 2 half-space steps below staff'), 'C 4');
  assert.equal(named('bass clef, no key signature, 2 half-space steps above staff'), 'C 4');
});

test('the key signature counts unless a sign is written before the note', () => {
  assert.equal(named('treble clef, G major, fifth line from bottom'), 'F sharp 5');
  assert.equal(named('treble clef, F major, third line from bottom'), 'B flat 4');
  assert.equal(named('treble clef, G major, fifth line from bottom, natural before the note'), 'F 5');
  assert.equal(named('treble clef, G major, third space from bottom, sharp before the note'), 'C sharp 5');
});

test('an unexpected staff stops the reader', () => {
  for (const label of ['', 'alto clef, first line', 'treble clef, no key signature, somewhere', 'treble clef, H major, first line from bottom']) assert.throws(() => readStaff(label), label);
});

test('answer with fixed Do or the one-octave piano', () => {
  const natural = (letter: string) => ({ ...parseSpelling(letter), octave: 4 });
  assert.deepEqual(Array.from('GBDFA', letter => answerButton(natural(letter), 'Fixed do')), ['Sol', 'Ti', 'Re', 'Fa', 'La']);
  assert.deepEqual(Array.from('FACE', letter => answerButton(natural(letter), 'Piano keys')), ['Answer F 4', 'Answer A 4', 'Answer C 5', 'Answer E 4']);
  assert.throws(() => answerButton({ ...natural('F'), accidental: 1 }, 'Piano keys'));
  assert.throws(() => answerButton(natural('F'), 'Telepathy'));
});

test('every journey is complete and can be told apart', () => {
  assert.deepEqual(Object.keys(scripts).sort(), catalog.map(item => item.id).sort(), 'One script for each journey');
  const unique = (values: readonly string[], what: string) => assert.equal(new Set(values).size, values.length, what);
  unique(catalog.map(item => item.id), 'journeys');
  for (const journey of catalog) {
    assert.match(journey.id, /^[a-z][a-z-]+$/);
    assert.ok(areas[journey.area]);
    assert.ok(journey.title && journey.about.endsWith('.'), journey.id);
    unique(journey.variants.map(item => item.id), journey.id + ' variants');
    unique(journey.milestones.map(item => item.id), journey.id + ' milestones');
    assert.ok(journey.milestones.some(item => item.id === journey.thumbnail), `${journey.id} has no moment called ${journey.thumbnail}`);
    assert.ok(journey.viewports.length, journey.id);
    for (const { caption } of journey.milestones) if (caption) assert.ok(caption.length <= 48, 'A caption is read at a glance: ' + caption);
  }
});

test('an address survives a round trip and anything unknown finds the nearest thing that works', () => {
  for (const mode of modes) for (const journey of [undefined, ...playlist(mode)]) for (const variant of [undefined, ...journey?.variants.slice(1) ?? []]) {
    const address = { mode, ...(journey ? { journey } : {}), ...(variant ? { variant } : {}), locked: mode === 'showcase', speed: variant ? 1.5 as const : 1 as const };
    // A journey with no mode is one to explore, so the Tour names only itself.
    if (mode === 'tour' && journey) assert.equal(readAddress(writeAddress(address)).journey, journey);
    else assert.deepEqual(readAddress(writeAddress(address)), address);
  }
  const plain = { mode: 'tour', locked: false, speed: 1 };
  for (const search of ['', '?mode=party', '?journey=', '?journey=__proto__', '?journey=%3Cscript%3E', '?lock=1', '?variant=g-major', '?speed=99', '?speed=0', '?speed=']) assert.deepEqual(readAddress(search), plain, search);
  assert.deepEqual(readAddress('?journey=chromatic-tug&variant=h-major'), { mode: 'explore', journey: journeyById('chromatic-tug'), locked: false, speed: 1 });
  assert.deepEqual(speeds.map(nextSpeed), [1, 1.5, 2, .5], 'The button goes round');
  assert.equal(readAddress('?mode=tour&journey=bass-fixed-do').mode, 'explore', 'The Tour leaves this one out');
  const booth = readAddress('?mode=showcase&journey=bass-fixed-do&lock=1');
  assert.ok(booth.mode === 'showcase' && booth.locked, 'A locked screen stays one');
  assert.equal(readAddress('?mode=explore&lock=1').locked, false, 'Only a Showcase locks');
});

test('the Tour and the Showcase change the kind of attention every time', () => {
  const all = playlist('tour');
  assert.deepEqual(all.map(item => item?.id), [...rotation], 'Every name in the rotation has a journey');
  assert.equal(new Set(rotation).size, rotation.length);
  assert.deepEqual(playlist('showcase'), all);
  assert.deepEqual(playlist('explore'), catalog);
  for (const journey of all) assert.notEqual(journey.experience, neighbor(all, journey, 1).experience, `${journey.id} and the one after it feel alike`);
});

test('the announcers have something short to say before every journey, and something new the second time round', () => {
  assert.deepEqual(Object.keys(calls).sort(), catalog.map(item => item.id).sort());
  for (const [id, all] of Object.entries(calls)) {
    assert.ok(all.length >= (rotation.some(item => item === id) ? 2 : 1), id);
    for (const line of all.flatMap(call => [call.steph, call.carl])) assert.ok(line.length <= 41, `Two seconds are too short for: ${line}`);
  }
  const lines = Object.values(calls).flat().flatMap(call => [call.steph, call.carl]);
  assert.equal(new Set(lines).size, lines.length, 'Nobody repeats a joke');
  assert.deepEqual(Object.keys(slates).sort(), Object.keys(calls).sort(), 'and each has a plain description');
  for (const about of Object.values(slates)) assert.ok(about.length < 70, `Too long to read beside the hosts: ${about}`);
});

test('an exchange brings the banner and Carl can catch himself', () => {
  const call = { ...calls['yard-guard']![0]!, next: { title: 'Yard Guard', about: slates['yard-guard']! } };
  assert.equal(cueAt(call, cueTimes.banner - 1).banner, undefined, 'The hosts come first');
  assert.equal(cueAt(call, cueTimes.banner).banner, call.next);
  assert.equal(cueAt(call, cueTimes.duration + 9000).banner, call.next, 'It stays while the next one loads');
  assert.deepEqual([1000, 3000, 4000].map(time => cueAt(call, time).mood), [undefined, 'cheer', 'dry']);
  assert.equal(cueAt('guard', 3000).banner, undefined, 'The Workshop has no banner');
});

test('the Showcase goes round and takes variants in turn', () => {
  const all = playlist('showcase');
  let at = all[0]!;
  const seen = all.map(() => { const now = at; at = neighbor(all, at, 1); return now; });
  assert.deepEqual(seen, all);
  assert.equal(at, all[0]);
  assert.equal(neighbor(all, all[0]!, -1), all.at(-1));
  const tug = journeyById('chromatic-tug')!;
  assert.deepEqual([0, 1, 2, 3].map(plays => variantFor(tug, plays).id), ['g-major', 'f-major', 'd-major', 'g-major']);
});

test('Your turn opens what was shown and carries nothing about anyone', async () => {
  const links = await turns();
  assert.deepEqual(Object.keys(links).sort(), catalog.map(item => item.id).sort());
  for (const journey of catalog) {
    const link = new URL(links[journey.id]!, 'https://tuno.cc');
    assert.equal(link.pathname, areas[journey.area].page);
    assert.deepEqual([...link.searchParams.keys()].filter(key => !['activity', 'input', 'game'].includes(key)), []);
    // A game opens by name, as it does from the Arcade.
    if (link.searchParams.has('game')) assert.equal(link.search, '?' + journey.opens);
    if (!link.searchParams.has('activity')) continue;
    const opened = journey.area === 'rhythm' ? await readActivityLink(link.href, rhythmAdapter) : await readActivityLink(link.href, notesAdapter);
    assert.equal(opened.kind, 'loaded', journey.id);
    assert.doesNotMatch(JSON.stringify(opened), /"(answers?|scores|results?|attempts|streak|seat|code|profile|student)"/i, journey.id);
  }
  const instrument = (id: string) => linkedInstrument(new URL(links[id]!, 'https://tuno.cc').href);
  assert.equal(instrument('trumpet-warm-up'), 'trumpet-bb');
  assert.equal(instrument('piano-challenge'), 'piano');
  assert.equal(instrument('note-names'), undefined);
});

test('a linked instrument is one the app knows, and never the microphone', () => {
  const read = (search: string) => linkedInstrument('https://tuno.cc/notes/' + search);
  assert.equal(read('?input=trumpet-bb'), 'trumpet-bb');
  for (const search of ['', '?input=', '?input=mic', '?input=microphone', '?input=kazoo', '?input=piano&input=trumpet-bb']) assert.equal(read(search), undefined, search);
});
