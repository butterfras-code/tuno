import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { createPracticeStore } from '../src/practice/state.ts';
import { captureTools } from '../src/practice/sharing.ts';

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
