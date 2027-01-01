import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { linkedInstrument, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { parseSpelling, spoken } from '../src/music/spelling.ts';
import { readActivityLink } from '../src/shared/sharing/activity-link.ts';
import { commentary, commentator, greet, limits, momentAt, planBreak, problems, script, talking, turnTime, welcome, type Break, type Turn } from '../src/official/watch/booth/commentary.ts';
import { opening, pausing, speech, type Syllable } from '../src/official/watch/booth/speech.ts';
import { areas, catalog, journeyById, rotation, type Journey } from '../src/watch/catalog.ts';
import { scripts } from '../src/watch/journeys/index.ts';
import { answerButton, readStaff } from '../src/watch/journeys/staff.ts';
import { seedChance } from '../src/watch/journeys/stage.ts';
import { modes, neighbor, nextSpeed, playlist, readAddress, shuffled, speeds, variantFor, writeAddress } from '../src/watch/program.ts';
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
  // The library always plays one that somebody chose.
  for (const mode of modes) for (const journey of [...mode === 'library' ? [] : [undefined], ...playlist(mode)]) for (const variant of [undefined, ...journey?.variants.slice(1) ?? []]) {
    const address = { mode, ...(journey ? { journey } : {}), ...(variant ? { variant } : {}), locked: mode === 'showcase', speed: variant ? 1.5 as const : 1 as const,
      ...(mode === 'library' ? { visit: { from: 'arcade' as const, cutscenes: false } } : {}) };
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

test('the commentary is complete, fits and never repeats a joke', () => {
  assert.deepEqual(problems(script, catalog.map(item => item.id)), []);
  for (const id of rotation) for (const { after } of commentary[id]?.takes ?? []) assert.ok(after?.turns.length, `They look back at ${id}`);
  const bad = { welcome, 'yard-guard': { about: '', takes: [{ before: { turns: [{ who: 'steph' as const, says: 'x'.repeat(42), extra: 9 }] } }] } };
  assert.deepEqual(problems(bad, ['yard-guard', 'mutt-merge']).length, 4, 'A missing demonstration, no description, a long line and a long pause');
  const turn = { who: 'carl', says: 'Mm.', carl: ['asleep', 'awake'], when: 2 } as unknown as Turn;
  assert.deepEqual(problems({ welcome, 'yard-guard': { label: 'Live from the very top of the oak', about: 'A game.', takes: [{ before: { turns: [turn] } }] } }, ['yard-guard']).length, 3, 'A reaction nobody has, a change after the end and a long label');
  const { welcome: _, ...without } = script, talkative = { ...welcome, title: '', turns: [...welcome.turns, { who: 'carl' as const }, { who: 'steph' as const }] };
  assert.deepEqual(problems(without, catalog.map(item => item.id)).length, 1);
  assert.deepEqual(problems({ ...script, welcome: talkative }, catalog.map(item => item.id)).length, 2, 'A welcome without a title that goes on for too long');
});

test('every round of the Tour has an order of its own', () => {
  let state = 7;
  const chance = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 2 ** 32;
  const list = playlist('tour'), orders = new Set<string>(), openings = new Set<string>();
  let last: Journey | undefined;
  for (let i = 0; i < 300; i++) {
    const round = shuffled(list, { after: last }, chance);
    assert.deepEqual(new Set(round), new Set(list), 'Everyone gets a turn');
    for (const journey of round) assert.notEqual(journey.experience, neighbor(round, journey, 1).experience, 'Two of a kind apart');
    assert.notEqual(round[0]!.experience, last?.experience, 'Also from one round to the next');
    orders.add(round.map(item => item.id).join()); openings.add(round[0]!.id);
    last = round.at(-1);
  }
  assert.ok(orders.size > 250, `${orders.size} different orders`);
  assert.equal(openings.size, list.length, 'Any of them may open');
  const first = journeyById('mutt-merge')!;
  assert.equal(shuffled(list, { first }, chance)[0], first, 'One that was asked for begins');
  assert.deepEqual(shuffled(list, {}, () => 1 - 2 ** -53), list, 'The checks can hold the order still');
});

/** Every line in the script, the way it is said in its own turn. */
const everyLine = () => [welcome, ...Object.values(commentary).flatMap(({ takes }) => takes.flatMap(({ before, after }) => [before, ...after ? [after] : []]))]
  .flatMap(talk => planBreak(undefined, talk, { title: '', about: '' }).cues).filter(cue => cue.turn.says);
const highest = ({ from, top, to }: Syllable) => Math.max(from, top, to);
/** Without the small differences, to compare two ways to write a line. */
const evenly = (says: string) => speech('steph', says, 3000, () => .5);

test('every line fits its time, and the mouth stops before the bubble goes', () => {
  assert.equal(pausing('Good.'), 0);
  assert.equal(pausing('Do it, or don’t. …Please?'), 340, 'Each pause gives a line a little more');
  assert.equal(turnTime({ who: 'carl', says: 'So, no.' }) - turnTime({ who: 'carl', says: 'So  no.' }), 170, 'in the bubble too');
  for (const cue of everyLine()) {
    const { spoken, from, to, turn: { who, says } } = cue, room = talking(cue), end = spoken.at(-1)!;
    assert.ok(room <= to - from - 400 && end.at + end.length <= room, `“${says}” ends in time`);
    assert.ok(room >= 350 + 45 * says!.length + pausing(says!) || cue.turn.extra! < 0, `“${says}” is not rushed`);
    if (says!.startsWith('(')) { assert.equal(spoken.length, 1, 'He does it and does not say it'); continue; }
    assert.ok(spoken.filter(item => item.begins).length === says!.split(/\s+/).filter(word => /[a-z0-9]/i.test(word)).length, `“${says}” has all its words`);
    spoken.forEach((item, i) => assert.ok(item.length > 60 && item.length < 520 && (!i || item.at + 1e-6 >= spoken[i - 1]!.at + spoken[i - 1]!.length), `“${says}” is one syllable after another`));
    assert.notDeepEqual(speech(who, says!, room), spoken, 'and never the same twice');
  }
});

test('a word in capitals is the highest in its line', () => {
  let loud = 0;
  for (const { turn: { who, says } } of everyLine()) {
    if (!/[A-Z]{2,}/.test(says!)) continue;
    loud++;
    const words = says!.split(/\s+/).filter(word => /[a-z0-9]/i.test(word));
    for (let i = 0; i < 40; i++) {
      const line = speech(who, says!, 3000), top = Math.max(...line.map(highest)), at = line.findIndex(item => highest(item) === top);
      assert.match(words[line.slice(0, at + 1).filter(item => item.begins).length - 1]!, /[A-Z]{2,}/, says);
    }
  }
  assert.ok(loud > 10);
  const [first, second] = [evenly('MY dog ran home.'), evenly('My dog ran home.')];
  assert.ok(highest(first[0]!) > highest(second[0]!) && highest(first.at(-1)!) < highest(second.at(-1)!), 'What follows drops');
  const top = (line: Syllable[]) => line.indexOf(line.reduce((a, b) => b.top > a.top ? b : a));
  assert.equal(top(evenly('It is a tent for him.')), 3, 'Without one, the last word that means something');
});

test('the mark at the end decides how a line ends', () => {
  const end = (says: string) => evenly(says).at(-1)!, spread = (says: string) => { const line = evenly(says); return Math.max(...line.map(highest)) - Math.min(...line.map(item => item.to)); };
  const kinds = { rises: 0, falls: 0 };
  for (const { spoken, turn: { says } } of everyLine()) {
    const last = spoken.at(-1)!, wondering = /(^|[.!?…] )(but |so |and |well, |oh, |wait, |hey, |carl, |steph, )*(what|why|how|who|where|when|which)(’s)?\b[^.!?…]*\?$/i.test(says!);
    if (says!.endsWith('?') && !wondering) { kinds.rises++; assert.ok(last.to > last.top && last.top > last.from, `“${says}” goes up`); }
    else if (/[?.!]$/.test(says!)) { kinds.falls += Number(wondering); assert.ok(last.to < last.top, `“${says}” comes down`); }
  }
  assert.ok(kinds.rises > 5 && kinds.falls > 5, JSON.stringify(kinds));
  assert.ok(end('Dogs, sure.').to < -3, 'A period drops');
  assert.ok(evenly('Dogs, sure.')[0]!.to > end('Dogs.').to + 4, 'A comma lifts');
  assert.ok(end('He is home…').length > end('He is home.').length && spread('He is home…') < spread('He is home.'), 'It trails off');
  assert.ok(spread('He is home!') > spread('He is home.'), 'and widens');
  const [flat, usual] = ['yeah. neat.', 'Yeah. Neat.'];
  assert.ok(spread(flat) < spread(usual) / 2 && evenly(flat).every((item, i) => item.loud < evenly(usual)[i]!.loud), 'All in lowercase, he can hardly be bothered');
});

test('the mouth moves with the syllables and not on its own', () => {
  for (const cue of everyLine()) {
    const { spoken, from, turn: { who, says } } = cue, at = (time: number) => momentAt({ cues: [cue], coming: { title: '', about: '' }, banner: 0, length: Infinity }, from + time);
    let last = 0;
    for (let time = 0; time < talking(cue); time += 8) {
      const { voice, mouth } = at(time);
      assert.ok(voice === who && mouth! >= 0 && mouth! <= 1 && Math.abs(mouth! - last) < .4, `“${says}” moves smoothly`);
      last = mouth!;
    }
    for (const { at: begins, length, loud, then } of spoken) {
      assert.ok(Math.abs(opening(spoken, begins + length * .4) - Math.min(1, loud * .75)) < 1e-6, 'Wider for a stronger one');
      if (then === 'pause' || then === 'end') assert.ok(opening(spoken, begins + length + 1) < .01, `“${says}” shuts in a pause`);
    }
    assert.deepEqual([at(talking(cue) + 1).voice, at(talking(cue) + 1).mouth], ['none', undefined]);
  }
});

const said = ({ cues }: Break) => cues.map(cue => cue.turn.says);
const lines = (id: string, take: number, part: 'before' | 'after') => commentary[id]!.takes[take]![part]!.turns.map(turn => turn.says);
test('what they say belongs to the demonstration, in any order', () => {
  const { between } = commentator(), to = (id: string, last?: string) => said(between({ id, title: id }, last));
  assert.deepEqual(to('chromatic-tug', 'yard-guard'), [...lines('yard-guard', 0, 'after'), ...lines('chromatic-tug', 0, 'before')]);
  assert.deepEqual(to('big-dream', 'chromatic-tug'), [...lines('chromatic-tug', 0, 'after'), ...lines('big-dream', 0, 'before')], 'Shuffled');
  assert.deepEqual(to('mutt-merge'), lines('mutt-merge', 0, 'before'), 'Nothing about one that was skipped');
  assert.deepEqual(to('yard-guard', 'mutt-merge'), [...lines('mutt-merge', 0, 'after'), ...lines('yard-guard', 1, 'before')], 'The next take, the second time round');
  assert.deepEqual(to('chromatic-tug', 'yard-guard'), [...lines('yard-guard', 1, 'after'), ...lines('chromatic-tug', 1, 'before')], 'and the end that goes with it');
  assert.deepEqual(to('yard-guard', 'chromatic-tug').slice(-2), lines('yard-guard', 0, 'before'), 'Then from the top');
});

test('Watch opens with a welcome of a few lines, and then the first introduction', () => {
  const coming = { id: 'yard-guard', title: 'Yard Guard' }, { between } = commentator();
  const plan = between(coming, undefined, greet(welcome)), at = (time: number) => momentAt(plan, time);
  assert.deepEqual(said(plan), [...welcome.turns.map(turn => turn.says), ...lines('yard-guard', 0, 'before')]);
  assert.ok(welcome.turns.length <= limits.welcome);
  assert.deepEqual(at(0).banner, { label: 'Welcome', title: welcome.title, about: welcome.about }, 'It says how to take over from the start');
  assert.match(welcome.about, /controls/);
  const introduction = at(plan.cues.find(cue => cue.part === 'before')!.from).banner;
  assert.deepEqual([introduction?.title, introduction?.label], ['Yard Guard', 'Instant replay'], 'With a label of its own');
  assert.equal(greet(welcome, true).banner.about, welcome.locked);
  assert.deepEqual(said(between({ id: 'mutt-merge', title: 'Mutt Merge' }, 'yard-guard')), [...lines('yard-guard', 0, 'after'), ...lines('mutt-merge', 0, 'before')], 'Only once');
  assert.ok(planBreak(undefined, { turns: [] }, { title: '', about: '' }, greet({ ...welcome, turns: [] })).banner > 3000, 'Even without a word there is time to read it');
});

test('a break gives every turn its time and keeps the banner for the introduction', () => {
  const coming = { title: 'Yard Guard', about: 'A note-reading game.' };
  const plan = planBreak({ turns: [{ who: 'carl', says: 'He was a TIGER!', carl: ['protest', 'dry'] }] }, { turns: [{ who: 'steph', says: 'Up next!', steph: 'cheer', carl: ['asleep', 'startled'], when: .8 }, { who: 'carl', carl: 'dry' }] }, coming);
  const [last, first, look] = plan.cues, at = (time: number) => momentAt(plan, time);
  assert.equal(at(last!.from).speaker, 'carl');
  assert.equal(at(last!.from).banner, undefined, 'It waits until they have finished with the last one');
  assert.deepEqual([at(last!.from).mood, at(last!.to - 1).mood], [{ carl: 'protest' }, { carl: 'dry' }], 'He catches himself, and she is as usual');
  assert.deepEqual([at(0).mood, at(first!.from - 1).mood], [{ carl: 'protest' }, { carl: 'dry' }], 'In place from the start, and kept between two turns');
  const share = (part: number) => at(first!.from + (first!.to - first!.from) * part).mood;
  assert.deepEqual([share(.7), share(.9)], [{ steph: 'cheer', carl: 'asleep' }, { steph: 'cheer', carl: 'startled' }], 'Each has a reaction, and he wakes late in her line');
  assert.equal(at(last!.to - 1).voice, 'none', 'The mouth stops before the bubble');
  assert.equal(at(first!.from).banner, coming);
  assert.deepEqual([at(look!.from).speaker, at(look!.from).mood], ['none', { carl: 'dry' }], 'A look has no bubble');
  assert.equal(at(plan.length).mood, undefined, 'Then they wait as usual');
  assert.ok(!at(plan.length - 1).done && at(plan.length).done);
  assert.equal(at(plan.length + 9000).banner, coming, 'It stays while the next one loads');
  assert.ok(plan.length - plan.banner > 2000, 'However little they say, there is time to read the banner');
  const turn = { who: 'carl' as const, says: 'I was resting my ears.' };
  assert.equal(turnTime({ ...turn, extra: .5 }) - turnTime(turn), 500);
  assert.ok(turnTime(turn, .8) > turnTime(turn) && turnTime(turn) > turnTime({ ...turn, says: 'He has not.' }));
});

test('a character that blinks at any moment does not change what the app draws by chance', () => {
  const play = (blink: boolean) => {
    const timers: [() => void, number][] = [], heard: Record<string, () => void> = {}, page: Record<string, unknown> = {
      Math: Object.create(Math), requestAnimationFrame: (draw: () => void) => draw(), addEventListener: (type: string, act: () => void) => { heard[type] = act; },
      setTimeout: (act: () => void, ms: number) => { timers.push([act, ms]); },
    };
    page.window = page;
    const press = runInNewContext(`(${seedChance})(7)`, page) as () => void, { random } = page.Math as Math;
    const wait = page.setTimeout as (act: () => void, ms: number) => void;
    wait(() => { random(); }, 3400);
    let drawn = 0;
    wait(() => { drawn = random(); }, 900);
    press(); heard.click!();
    if (blink) timers[0]![0]();
    timers[1]![0]();
    return [drawn, random()];
  };
  assert.deepEqual(play(true), play(false));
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
  const rhythm = await readActivityLink(new URL(links['count-then-play']!, 'https://tuno.cc').href, rhythmAdapter);
  assert.equal(rhythm.kind, 'loaded');
  const { longNotes, includeRests, showDurationLine, vocabulary, offbeat } = rhythm.value.preferences.counting;
  assert.deepEqual([longNotes, includeRests, showDurationLine, vocabulary, offbeat], [true, true, true, 'numbers', '+'], 'Your turn keeps 1 +');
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
