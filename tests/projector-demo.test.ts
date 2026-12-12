import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { createPracticeStore } from '../src/practice/state.ts';
import { applyTools, captureTools, toolAdapter } from '../src/practice/sharing.ts';

test('projector snapshots validate their activity and detach settings from later teacher edits', () => {
  const settings = {mode:'practice',ranges:[captureRange(defaultPreset,false,false)],pace:'correct',intro:false,rules:defaultTimed,format:'turns'};
  const demo = validateProjectorDemo('practice', settings);
  settings.ranges.length = 0;
  assert.equal((demo.settings as {ranges: unknown[]}).ranges.length, 1);
  assert.throws(() => validateProjectorDemo('challenge', demo.settings));
  assert.throws(() => validateProjectorDemo('unknown', demo.settings));
  assert.throws(() => validateProjectorDemo('__proto__', demo.settings));
  assert.throws(() => validateProjectorDemo('practice', {mode:'practice'}));
});

test('tool demo settings must match the selected tool', () => {
  const tools = captureTools(createPracticeStore());
  assert.doesNotThrow(() => validateProjectorDemo(tools.focus, tools));
  assert.throws(() => validateProjectorDemo(tools.focus === 'tone' ? 'tuner' : 'tone', tools));
});

test('tool snapshots preserve non-default settings independently of the live store', () => {
  const settings = {
    ...captureTools(createPracticeStore()), a4: 442.5, manualHz: 220.25, transposition: 9,
    meter: '7/4', numbered: false, tempo: 240, subdivision: 7, toneNote: 96,
    beatAccents: [false, true, false, false, true, false, true],
  } as const;
  for (const focus of ['tuner', 'tone', 'metronome'] as const) {
    const input = { ...settings, focus };
    const demo = toolAdapter.validate(input);
    assert.deepEqual(demo, input);
    assert.notEqual(demo.beatAccents, input.beatAccents);
    const store = createPracticeStore();
    applyTools(store, demo);
    assert.deepEqual(captureTools(store), input);
  }
});

test('tool snapshots reject missing, extra and out-of-domain settings', () => {
  const settings = captureTools(createPracticeStore());
  for (const change of [
    { tempo: 30.5 }, { subdivision: 8 }, { manualHz: 0 }, { transposition: 1 },
    { toneNote: 97 }, { a4: NaN }, { octave: 0 }, { meter: '2/4' }, { showUno: 1 },
    { tunerAccuracy: 'expert' }, { toneSound: 'piano' }, { clickSound: 'bell' },
    { beatAccents: [] }, { beatAccents: Array(7) }, { liveHz: 440 },
  ]) assert.throws(() => validateProjectorDemo(settings.focus, { ...settings, ...change }));
  assert.throws(() => validateProjectorDemo(settings.focus, { focus: settings.focus }));
});
