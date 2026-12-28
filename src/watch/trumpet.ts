import { button, until, wait } from './controls.ts';

// Written treble positions on the trumpet warm-up staff. Lifting plays open.
const valves = new Map([
  ['first space from bottom', 'j'],
  ['first line from bottom', 'jk'],
  ['2 half-space steps below staff', ''],
  ['1 half-space steps below staff', 'jl'],
]);

export async function trumpet() {
  (await button('Input method: Note Names')).click();
  (await button('Fingering')).click();
  (await button('Try fingerings')).click();
  (await button('B♭ Trumpet')).click();
  const stage = await until('hand', () => document.querySelector('.warm-up .hand-stage'));
  if (stage.getAttribute('data-phase') === 'rest') (await button('Place them for me')).click();
  const pads = await Promise.all([1,2,3].map(n => button('Valve ' + n)));
  for (const pad of pads) pad.classList.add('watch-finger');
  function align() {
    const a = pads[0]!.getBoundingClientRect(), b = pads[2]!.getBoundingClientRect();
    stage.classList.toggle('watch-side', Math.abs(a.y - b.y) > Math.abs(a.x - b.x));
  }
  new ResizeObserver(align).observe(stage);
  align();
  parent.postMessage('playing', '*');
  let held = '';
  function change(next: string) {
    for (const key of 'jkl') {
      if (held.includes(key) === next.includes(key)) continue;
      window.dispatchEvent(new KeyboardEvent(next.includes(key) ? 'keydown' : 'keyup', { key, bubbles:true }));
    }
    held = next;
  }
  for (let i = 1; i <= 4; i++) {
    await wait(1300);
    const staff = document.querySelector('.warm-up-staff')?.getAttribute('aria-label');
    const position = staff?.match(/^treble clef\. Note \d of 4, ([^.]+)\./)?.[1];
    const next = valves.get(position ?? '');
    if (next === undefined) throw Error('Trumpet staff: ' + staff);
    change(next);
    await until('valves ' + i, () => document.querySelectorAll('.warm-up-note.is-done').length === i);
  }
  await wait(650);
  change('');
}
