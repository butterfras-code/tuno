import assert from 'node:assert/strict';
import test from 'node:test';
import { copyName, titleLimit } from '../src/board/library.ts';
import { covered, nextCopy, scrolledTo } from '../src/board/layers.ts';
import { mixedOutput, muteMix } from '../src/shared/audio/mix.ts';

const boards = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }));

test('a copy says so, and copies of copies count up', () => {
  assert.equal(copyName('Period 3', boards('Period 3')), 'Period 3 copy');
  assert.equal(copyName('Period 3', boards('Period 3', 'period 3 COPY')), 'Period 3 copy (2)');
  assert.equal(copyName('Period 3 copy', boards('Period 3', 'Period 3 copy')), 'Period 3 copy (2)');
  assert.equal(copyName('Period 3 copy (2)', boards('Period 3 copy', 'Period 3 copy (2)')), 'Period 3 copy (3)');
  const long = copyName('x'.repeat(titleLimit), []);
  assert.equal(long.length, titleLimit);
  assert.match(long, / copy$/);
});

test('a corner under another tool is still in view, and several tools can cover one together', () => {
  const box = { x: 0, y: 0, w: 400, h: 300 };
  assert.equal(covered(box, []), false);
  assert.equal(covered(box, [{ x: 360, y: 270, w: 400, h: 300 }]), false);
  assert.equal(covered(box, [{ x: 200, y: 0, w: 400, h: 300 }]), true);
  const strips = [0, 1, 2].map((i) => ({ x: i * 130, y: 0, w: 25, h: 300 }));
  assert.equal(covered(box, strips.slice(0, 1)), false);
  assert.equal(covered(box, strips), true);
});

test('a tool counts as reached once the page shows most of it, or as much as fits', () => {
  assert.equal(scrolledTo({ x: 0, y: 0, w: 300, h: 260 }, 0, 600), true);
  assert.equal(scrolledTo({ x: 0, y: 560, w: 300, h: 260 }, 0, 600), false);
  assert.equal(scrolledTo({ x: 0, y: 100, w: 300, h: 900 }, 100, 400), true);
});

test('copies that cover each other each get a turn, and then the press can hide them', () => {
  const seen = new Set<string>();
  // Two copies in one place: whichever is on top hides the other.
  let top = 'b';
  const press = () => {
    const next = nextCopy(['a', 'b'].map((item) => ({ item, inView: item === top })), seen);
    if (next) top = next;
    return next;
  };
  assert.deepEqual([press(), press()], ['a', undefined]);
});

test('mute reaches every output, including one opened while muted, and gives it back', () => {
  const context = () => {
    const gains: { value: number }[] = [];
    const node = (more = {}) => ({ connect() {}, ...more });
    const made = {
      currentTime: 0, destination: {}, gains,
      createWaveShaper: () => node({ curve: null }),
      createGain: () => {
        const gain = { value: 1, cancelScheduledValues() {}, setTargetAtTime(v: number) { gain.value = v; } };
        gains.push(gain);
        return node({ gain, context: made });
      },
    };
    return made;
  };
  const before = context(), during = context();
  mixedOutput(before as unknown as BaseAudioContext);
  assert.equal(before.gains[0]!.value, 0.5);
  muteMix(true);
  mixedOutput(during as unknown as BaseAudioContext);
  assert.deepEqual([before.gains[0]!.value, during.gains[0]!.value], [0, 0]);
  muteMix(false);
  assert.deepEqual([before.gains[0]!.value, during.gains[0]!.value], [0.5, 0.5]);
});
