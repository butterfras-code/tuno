import assert from 'node:assert/strict';
import test from 'node:test';
import { explorerStaff } from '../src/apps/tunotes/ui/explorer-staff.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { installTinyDom } from './tiny-dom.ts';

installTinyDom();

test('Explorer keeps the empty and played staff aligned across string ranges', () => {
  for (const [clef, low, high] of [['treble','G3','C6'], ['alto','C3','F5'], ['bass','C2','D#4']] as const) {
    const empty = explorerStaff(clef);
    assert.equal(empty.querySelectorAll('line').length, 5);
    assert.equal(empty.querySelector('.notehead'), null);
    for (const note of [low,high]) {
      const played = explorerStaff(clef, parsePitch(note));
      assert.equal(played.getAttribute('viewBox'), empty.getAttribute('viewBox'));
      assert.equal(played.querySelectorAll('.notehead').length, 1);
      assert.ok(played.querySelector('.ledger'));
    }
  }
});

test('Explorer displays each written accidental independently and keeps bass E2 in bass clef', () => {
  const bass = explorerStaff('bass', parsePitch('E2'));
  assert.match(bass.getAttribute('aria-label')!, /Written E 2, bass clef/);
  assert.equal(bass.querySelectorAll('.ledger').length, 1);
  for (const [source, sign] of [['F#4','sharp'], ['Bb4','flat'], ['F4','']] as const) {
    const svg = explorerStaff('treble', parsePitch(source));
    assert.equal(svg.querySelectorAll('.note-accidental').length, sign ? 1 : 0);
    if (sign) assert.ok(svg.getAttribute('aria-label')!.includes(sign));
  }
});
