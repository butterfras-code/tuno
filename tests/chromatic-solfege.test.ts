import assert from 'node:assert/strict';
import test from 'node:test';
import { classRoom } from './class-room.ts';
// @ts-expect-error The Durable Object is plain JavaScript.
import { Room } from '../classroom/worker.js';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { acceptsNote } from '../src/apps/tunotes/domain/fingering.ts';
import { chromatic, keySignature, parsePitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, vocalDrills, vocalRanges, fingerprint } from '../src/apps/tunotes/domain/presets.ts';
import { degreeAnswer, degreeOf, movableReady, pitchSyllable, syllables } from '../src/apps/tunotes/domain/solfege.ts';
import { captureRange, notesAdapter, rangePreset, validateRange } from '../src/apps/tunotes/sharing.ts';
import { gameNotes, validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { emptySnapshot, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { movableYardPlan } from '../src/apps/tunotes/engine/yard-expansion.ts';
import { nextClassPrompt } from '../src/apps/tunotes/class-prompt.ts';

test('B08: spelling, including a cancellation, decides the function even at equal pitch', () => {
  const notes = 'C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B'.split(' ');
  const names = 'Do Di Ra Re Ri Me Mi Fa Fi Se Sol Si Le La Li Te Ti'.split(' ');
  assert.deepEqual(new Set(syllables),new Set(names));
  for (const [keyName,spelled,expected] of [
    ...notes.map((n,i) => ['C',n,names[i]]),
    ['F','Bb','Fa'],['F','B','Fi'],['G','F#','Ti'],['G','F','Te'],['Bb','B','Di'],['D','G#','Fi'],['D','Ab','Se'],
  ]) {
    const key = keySignature(keyName!), pitch = parsePitch(spelled+'4');
    const answer = degreeAnswer(degreeOf(pitch,key)!,key);
    assert.equal(answer.syllable,expected);
    assert.equal(pitchSyllable(pitch,key),expected);
    for (const syllable of syllables) assert.equal(acceptsNote(pitch,{...answer,syllable}),syllable===expected);
  }
  assert.equal(pitchSyllable(parsePitch('F#4')),'Fa');
  assert.equal(degreeOf(parsePitch('Cb4'),keySignature('C')),undefined);
  assert.equal(degreeOf(parsePitch('Fb4'),keySignature('G')),undefined);
});

test('SATB pitch pools preserve sounding limits, relative major, direction and shared spellings', () => {
  const vocabulary = {
    natural:'Do Re Mi Fa Sol La Ti', descending:'Do Re Mi Fa Sol La Ti',
    harmonic:'Do Re Mi Fa Si La Ti', ascending:'Do Re Mi Fi Si La Ti',
    altered:'Do Re Mi Fa Sol La Ti Fi Si Di Te', chromatic:syllables.join(' '),
  };
  assert.equal(vocalDrills.length,64);
  for (const preset of vocalDrills) {
    const voice = vocalRanges.find(v=>preset.name.startsWith(v.name))!;
    const [low,high] = voice.ranges[2].map(s=>chromatic(parsePitch(s)));
    assert.equal(preset.clef,voice.clef);
    assert.ok(preset.pool.every(n => chromatic(n)>=low! && chromatic(n)<=high!));
    assert.deepEqual(new Set(preset.pool.map(p=>pitchSyllable(p,preset.key))),new Set(vocabulary[preset.drill!].split(' ')),preset.name);
    assert.ok(movableReady(preset));
    assert.deepEqual(movableYardPlan(preset),[]);
    const range = validateRange(structuredClone(captureRange(preset,false,true)));
    assert.deepEqual(rangePreset(range).pool,preset.pool);
    const game = gameNotes(preset,'movable-do');
    assert.deepEqual(validateGameNotes(game),game);
    assert.deepEqual(requiredFormats(game),['chromatic-solfege-1']);
  }
});

test('adaptive additions keep their function and unsupported spellings stay out of Yard Guard',()=>{
  const preset = normalizePreset({id:'test',name:'test',clef:'treble',key:keySignature('F'),content:'lines-and-spaces',range:['A4','B4'],accidentals:'sharps',exactRange:true});
  const base = {...preset,pool:[parsePitch('Bb4')]};
  assert.ok(movableReady(base,[[parsePitch('B4')]]));
  assert.ok(!movableReady(base,[[parsePitch('B#4')]]));
  const plan = movableYardPlan(base);
  assert.ok(plan.length && movableReady(base,plan));
  assert.ok(plan.flat().some(p=>pitchSyllable(p,base.key)==='Si'));
});

test('old letter-only observations and new written functions survive a backup together',()=>{
  const preset = vocalDrills.find(p=>p.id==='vocal-soprano-altered-f')!;
  const pitch = parsePitch('B4');
  const answers = [{kind:'solfege',doLetter:'C',syllable:'Ti'},degreeAnswer(degreeOf(pitch,preset.key)!,preset.key)];
  const notes = {B4:answers.map(answer=>({pitch,answer,correct:true,preset:preset.id,activity:'practice',responseMs:400}))};
  const contexts = [{version:1,updated:1,fingerprint:fingerprint(preset),notes}];
  const profiles = [{id:'test',name:'Test',defaultPresetId:preset.id,results:[],contexts}];
  assert.deepEqual(parseBackup(JSON.stringify({...emptySnapshot(),profiles})).profiles[0]!.contexts,contexts);
});

test('live Worker accepts Fi, rejects unknown tokens and withholds the answer until reveal',async()=>{
  const preset = normalizePreset({id:'custom',name:'Cancellation',clef:'treble',key:keySignature('F'),content:'lines-and-spaces',range:['B4','B4'],exactRange:true});
  const range = captureRange(preset,false,true);
  assert.deepEqual(range.pool,['B4']);
  assert.equal(nextClassPrompt(range,'movable').answer,'Fi');
  const c = await classRoom(Room), teacher = await c.connect('teacher',c.token,classFormats);
  const student = await c.connect('student',undefined,classFormats);
  const settings = {mode:'practice',solfege:'movable',ranges:[range],pace:'instant',intro:false,rules:{goal:'timed',seconds:60,scoring:'adjusted'},format:'turns'};
  assert.deepEqual(requiredFormats(settings),['chromatic-solfege-1']);
  const unsupported = normalizePreset({...preset,range:['B4','B4'],key:keySignature('Cb')});
  assert.throws(()=>notesAdapter.validate({...settings,ranges:[captureRange(unsupported,false,true)]}),/supported syllable/);
  await teacher.send('launch',{activity:'practice',rangePolicy:'assigned',collective:true,closeCurrent:true,settings});
  const prompt = student.view.classMode.prompt;
  assert.equal(pitchLabel(prompt.pitch),'B4');
  assert.equal(prompt.answer,undefined);
  await student.send('noteAnswer',{prompt:prompt.id,answer:'Foo'});
  assert.equal(student.errors.length,1);
  await student.send('noteAnswer',{prompt:prompt.id,answer:'Fi'});
  assert.equal(student.view.response,'Fi');
  await teacher.send('revealNote',{prompt:prompt.id});
  assert.equal(student.view.classMode.prompt.answer,'Fi');
});
