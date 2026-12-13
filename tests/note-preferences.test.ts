import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePreset, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { NotesStore } from '../src/apps/tunotes/persistence/store.ts';
import { personalChoice, restoredPreset } from '../src/apps/tunotes/persistence/class-range.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const first: PresetSource = {id:'custom-first',name:'First',clef:'treble',content:'lines-and-spaces',range:['C4','G4']};
const second = {...first,id:'custom-second',name:'Second'};
const range = captureRange(normalizePreset(second),false,false);

test('custom identity requires a matching local ID and definition, or one unambiguous legacy match', () => {
  const store = new NotesStore();
  const restore = (localId?: string) => restoredPreset(store,{range,localId,explicit:true});
  store.data.customPresets = [first,second];
  assert.equal(restore(second.id).name,second.name);
  assert.equal(restore().id,'custom-current');
  store.data.customPresets = [first];
  assert.equal(restore().id,first.id);
  assert.equal(restore(second.id).id,'custom-current', 'deleted ID must not redirect to the remaining copy');
  store.data.customPresets.push({...second,range:['D4','E4']});
  assert.equal(restore(second.id).id,'custom-current');
  assert.deepEqual(restore(second.id).range,second.range);
  assert.equal(range.source.id,'custom-shared');
});

test('an active profile resolves its exact default even when the setup and another copy disagree', () => {
  const store = new NotesStore();
  store.data.customPresets = [first,second];
  store.data.profiles = [{id:'reader',name:'Reader',defaultPresetId:second.id,contexts:[],results:[]}];
  Object.assign(store.data.configuration,{remember:true,profileId:'reader',presetId:first.id});
  const choice = personalChoice(store)!;
  assert.equal(choice.explicit,false);
  assert.equal(restoredPreset(store,choice).id,second.id);
  assert.equal(choice.range.source.id,'custom-shared');
});
