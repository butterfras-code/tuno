import test from 'node:test';
import assert from 'node:assert/strict';
import { bandInstruments, catalogInstrumentId, fingerprint, normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { captureRange, resolveSharedPreset, validateRange } from '../src/apps/tunotes/sharing.ts';
import { gameNotes, relayAdapter } from '../src/apps/tunotes/arcade-sharing.ts';

const mallets = presets.filter(p => p.instrument === 'keyboards');

test('Band offers one Mallet Percussion family and the original four concert-pitch ranges', () => {
  const family = bandInstruments.filter(i => /mallet|keyboards|xylophone/i.test(i.name));
  assert.deepEqual(family.map(i => [i.id,i.name,i.transpose]), [['keyboards','Mallet Percussion',0]]);
  assert.deepEqual(mallets.map(p => [p.id,...p.range]), [
    ['keyboards-starter','C4','G4'],
    ['keyboards-one-octave','C4','C5'],
    ['keyboards-one-and-half-octaves','C4','G5'],
    ['keyboards-two-octaves','C4','C6'],
  ]);
  for (const preset of mallets) {
    assert.equal(preset.clef,'treble');
    assert.equal(preset.key.fifths,0);
    assert.deepEqual(preset.expansion,['C3','C6']);
  }
});

test('old instrument hints, personal ranges, links and relay seats restore without changing progress keys', () => {
  for (const instrument of ['keyboards','Keyboards','Xylophone','xylophone']) {
    assert.equal(catalogInstrumentId(instrument),'keyboards');
    for (const preset of mallets) {
      const range = captureRange(preset,true,true);
      const name = preset.name.replace('Mallet Percussion','Keyboards');
      const source = {...range.source,instrument,name};
      assert.deepEqual(validateRange({...range,source}),range);
      assert.equal(resolveSharedPreset(source),preset);
      assert.equal(fingerprint({...preset,name,instrument},true),fingerprint(preset,true));
      const game = gameNotes(preset,'names');
      const relay = relayAdapter.validate({players:2, seats:[{...game,source,instrument}],speed:'Steady',showKeySignature:false});
      assert.deepEqual(relay.seats,[{...game,instrument:'keyboards'}]);
    }
  }
  assert.equal(catalogInstrumentId('piano'),'piano');
  const custom = normalizePreset({...mallets[0]!,id:'custom-1',instrument:'Xylophone',name:'Keyboards — My lesson',range:['D4','F4']});
  assert.equal(custom.name,'Keyboards — My lesson');
  assert.deepEqual(custom.range,['D4','F4']);
});
