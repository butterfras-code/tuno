import assert from 'node:assert/strict';
import test from 'node:test';
import { linkedSentence, withSentence } from '../src/apps/tunotes/sharing.ts';
import { commentator, lessonCommentary, planBreak, problems, script, talking } from '../src/official/watch/booth/commentary.ts';
import { pausing, speech } from '../src/official/watch/booth/speech.ts';
import { catalog, rotation } from '../src/watch/catalog.ts';
import { lessonById, lessons } from '../src/watch/lessons/catalog.ts';
import { demonstrationAddress, lessonAddress, libraryAddress, nextLeadLesson, readVisit, tour, tourAddress, tutorialReturn, wayBack } from '../src/watch/library.ts';
import { modes, playlist, readAddress, writeAddress } from '../src/watch/program.ts';

test('the library plays the demonstrations of the Tour, and lessons never play by themselves', () => {
  assert.deepEqual(playlist('library').map(journey => journey.id), [...rotation]);
  for (const { id, title, about, steps, otherwise } of lessons) {
    assert.match(id, /^[a-z][a-z-]+$/);
    assert.ok(title && about.endsWith('.'), id);
    assert.ok(steps.length > 0, id + ' lists its steps');
    assert.match(otherwise, /^\/[\w-]+\/$/, id + ' has an app fallback');
    for (const mode of modes) assert.ok(!playlist(mode).some(journey => journey.id === id), `${id} is not in ${mode}`);
    assert.ok(!catalog.some(journey => journey.id === id), 'One card for each id');
  }
  assert.equal(lessonById('__proto__'), undefined);
});

test('an address in the library names the one that plays and the way back', () => {
  const visit = { from: 'arcade', cutscenes: false } as const, on = { from: 'home', cutscenes: true } as const;
  assert.equal(demonstrationAddress('mutt-merge', visit), '/watch/?mode=library&journey=mutt-merge&from=arcade&cutscenes=off');
  assert.equal(lessonAddress('start-practice', on), '/watch/lesson/?lesson=start-practice');
  assert.equal(lessonAddress('tune-one-note', visit), '/watch/lesson/?lesson=tune-one-note&from=arcade&cutscenes=off');
  assert.equal(lessonAddress('set-your-beat', visit), '/watch/lesson/?lesson=set-your-beat&from=arcade&cutscenes=off');
  assert.equal(libraryAddress(visit, 'mutt-merge'), '/learn/?from=arcade&cutscenes=off#mutt-merge');
  const read = readAddress('?mode=library&journey=mutt-merge&from=arcade&cutscenes=off');
  assert.equal(read.mode, 'library');
  assert.equal(read.journey?.id, 'mutt-merge');
  assert.deepEqual(readAddress(new URL(writeAddress(read), 'https://tuno.test').search), read);
  assert.equal(readAddress('?mode=library&journey=mutt-merge&lock=1').locked, false);
});

test('a visit goes back only to a place it knows', () => {
  const yes = () => true, no = () => false;
  assert.deepEqual(readVisit('?from=resources', yes), { from: 'resources', cutscenes: true });
  assert.equal(wayBack(readVisit('?from=resources', yes)).href, '/resources/');
  for (const search of ['', '?from=', '?from=//elsewhere.example', '?from=__proto__', '?from=constructor']) assert.equal(wayBack(readVisit(search, yes)).href, '/', search);
  assert.equal(readVisit('?cutscenes=off', yes).cutscenes, false, 'The address decides');
  assert.equal(readVisit('?cutscenes=on', no).cutscenes, true);
  assert.equal(readVisit('', no).cutscenes, false, 'and otherwise this device');
});

test('the squirrels say exactly what they were given for a lesson', () => {
  const scripted = Object.keys(lessonCommentary);
  for (const id of scripted) assert.ok(lessonById(id), `${id} is a known lesson`);
  assert.deepEqual(problems({ ...script, ...lessonCommentary }, [...catalog, ...lessons].map(item => item.id)), []);
  for (const lesson of lessons) {
    assert.equal(lessonCommentary[lesson.id]?.about, lesson.about, lesson.id);
    assert.equal(commentator().knows(lesson.id), true, lesson.id);
    assert.equal(commentator().knowsOutro(lesson.id), false, lesson.id);
  }
  const { takes } = lessonCommentary['start-practice']!;
  assert.deepEqual(takes, [{ before: { turns: [{ who: 'steph', says: "This sentence tells tUno what you'll do." }, { who: 'carl', says: "Does it have one for 'I nap'?" }] } }]);
  for (const id of ['tune-one-note', 'set-your-beat'] as const) {
    const turns = lessonCommentary[id]!.takes[0]!.before.turns;
    assert.deepEqual(turns.map(turn => turn.who), ['steph', 'carl'], id);
    assert.ok(turns.every(turn => turn.says), id);
  }
  assert.doesNotMatch(lessonCommentary['tune-one-note']!.takes[0]!.before.turns.map(turn => turn.says).join(' '), /higher|lower/i);
  const cues = Object.values(lessonCommentary)
    .flatMap(({ takes }) => takes.flatMap(({ before, after }) => [before, ...after ? [after] : []]))
    .flatMap(talk => planBreak(undefined, talk, { title: '', about: '' }).cues)
    .filter(cue => cue.turn.says);
  for (const cue of cues) {
    const { spoken, from, to, turn: { who, says } } = cue, room = talking(cue), end = spoken.at(-1)!;
    assert.ok(room <= to - from - 400 && end.at + end.length <= room, `“${says}” ends in time`);
    assert.ok(room >= 350 + 45 * says!.length + pausing(says!) || cue.turn.extra! < 0, `“${says}” is not rushed`);
    assert.ok(spoken.filter(item => item.begins).length === says!.split(/\s+/).filter(word => /[a-z0-9]/i.test(word)).length, `“${says}” has all its words`);
    spoken.forEach((item, i) => assert.ok(item.length > 60 && item.length < 520 && (!i || item.at + 1e-6 >= spoken[i - 1]!.at + spoken[i - 1]!.length), `“${says}” is one syllable after another`));
    assert.notDeepEqual(speech(who, says!, room), spoken, 'and never the same twice');
  }
  const custom = commentator({
    'sample-lesson': {
      about: 'Try the thing.',
      takes: [{
        before: { turns: [{ who: 'steph', says: 'Ready?' }] },
        after: { turns: [{ who: 'carl', says: 'Nice work.' }] },
      }],
    },
  });
  assert.equal(custom.knowsOutro('sample-lesson'), true);
  const closing = custom.outro({ id: 'sample-lesson', title: 'Sample' });
  assert.ok(closing && closing.cues.map(cue => cue.turn.says).join('|') === 'Nice work.');
  assert.equal(closing.coming.title, 'Sample');
});

test('a link carries how the learner answers, and nothing it does not know', () => {
  const link = 'https://tuno.test/notes/?activity=x';
  for (const method of ['names', 'fixed-do', 'movable-do', 'piano']) assert.equal(linkedSentence(withSentence(link, method)), method);
  for (const search of ['', '&sentence=', '&sentence=telepathy', '&sentence=names&sentence=piano']) assert.equal(linkedSentence(link + search), undefined, search);
});

test('the Tour from the library plays on as ever and knows the way back', () => {
  const visit = { from: 'arcade', cutscenes: false } as const, href = tourAddress(visit);
  assert.equal(href, '/watch/?via=learn&from=arcade&cutscenes=off');
  const read = readAddress(href.slice('/watch/'.length));
  assert.deepEqual([read.mode, read.journey, read.visit], ['tour', undefined, visit]);
  assert.deepEqual(readAddress(writeAddress(read)), read);
  assert.equal(readAddress('').visit, undefined);
  assert.equal(readAddress('?from=arcade&cutscenes=off').visit, undefined, 'An ordinary visit leaves by the front door');
  assert.ok(!catalog.some(journey => journey.id === tour.id));
});

test('an app goes back to the tutorial that opened it, and only to that', () => {
  const site = 'https://tuno.test', from = (path: string) => tutorialReturn(site + path, site);
  assert.equal(from('/watch/lesson/?lesson=start-practice&from=arcade&cutscenes=off'), '/learn/?from=arcade&cutscenes=off#start-practice');
  assert.equal(from('/watch/lesson/?lesson=tune-one-note&from=arcade&cutscenes=off'), '/learn/?from=arcade&cutscenes=off#tune-one-note');
  assert.equal(from('/watch/lesson/?lesson=set-your-beat&from=arcade&cutscenes=off'), '/learn/?from=arcade&cutscenes=off#set-your-beat');
  assert.equal(from('/watch/?mode=library&journey=mutt-merge&from=resources&cutscenes=on'), '/learn/?from=resources#mutt-merge');
  assert.equal(from('/watch/?mode=explore&journey=mutt-merge&via=learn&cutscenes=on'), '/learn/#grand-tour');
  for (const path of ['/watch/', '/watch/?journey=mutt-merge', '/watch/lesson/', '/learn/', '/arcade/', '/notes/?lesson=x']) assert.equal(from(path), undefined, path);
  assert.equal(tutorialReturn('', site), undefined);
  assert.equal(tutorialReturn('https://elsewhere.example/watch/lesson/?lesson=start-practice', site), undefined);
});

test('the hero lesson rotates cleanly across available lessons', () => {
  assert.equal(nextLeadLesson([]), undefined);
  assert.equal(nextLeadLesson(lessons, null)?.id, 'start-practice');
  assert.equal(nextLeadLesson(lessons, 'start-practice')?.id, 'tune-one-note');
  assert.equal(nextLeadLesson(lessons, 'tune-one-note')?.id, 'set-your-beat');
  assert.equal(nextLeadLesson(lessons, 'set-your-beat')?.id, 'start-practice');
  assert.equal(nextLeadLesson(lessons, 'removed-lesson')?.id, 'start-practice');
});
