import { names } from '../shared/brand/names.ts';
import { button, pointer, until, wait } from './controls.ts';

// Uno234 times its transport with AudioContext.currentTime. No audio graph,
// device, or speakers exist here. Scheduled metronome clicks are discarded.
export class SilentClock extends EventTarget {
  state = 'running';
  get currentTime() { return performance.now() / 1000; }
  async resume() {}
  createGain() {
    return { connect() {}, disconnect() {}, gain: {
      setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    } };
  }
  createWaveShaper() { return { connect() {} }; }
  createOscillator() { return { frequency: {}, connect() {}, disconnect() {}, start() {}, stop() {} }; }
}

export async function rhythm() {
  // Focus stays on the outer link. The player discards the frame when hidden.
  document.hasFocus = () => !document.hidden;
  // The page opens at the dig. Uno hops up to the first layer before Start.
  const first = names.character + '1';
  (await button('Dig to ' + first)).click();
  await until('the first layer', () => document.querySelector('.dig-sentence strong')?.textContent === first);
  (await button('Start Practice')).click();
  document.body.classList.add('watch-passage');
  const { cursor, press } = pointer();
  const bars = document.querySelectorAll('.notation');
  if (bars.length !== 2) throw Error('Expected two bars');
  const attacks: number[] = [];
  parent.postMessage('playing', '*');
  await wait(420);
  for (const [bar, svg] of bars.entries()) {
    let beat = 0;
    for (const event of svg.querySelectorAll('[data-event]')) {
      const rest = event.getAttribute('data-kind') === 'rest';
      const length = event.getAttribute('data-value') === 'half' ? 2 : 1;
      if (!rest) attacks.push(bar * 4 + beat);
      const at = ' for entire unit at Measure ' + (bar + 1) + ', beat ' + (beat + 1);
      if (rest) await press('Rest' + at);
      if (length === 2) await press('Connect' + at);
      for (let i = 0; i < length; i++) await press('Enter ' + ++beat);
    }
    if (beat !== 4) throw Error('Unexpected rhythm');
  }
  await press('Check');
  await until('counting results', () => document.querySelector('.counting-totals')?.textContent.includes('100%'));
  await wait(1500);
  await press('Perform');
  parent.postMessage('perform', '*');
  const pad = await button('Performance pad');
  const tempo = document.querySelector<HTMLInputElement>('.score-tempo input')!;
  const ms = 60000 / tempo.valueAsNumber;
  await press('Performance pad');
  await until('count-in', () => pad.querySelector('.count-in-display:not([hidden])'));
  await until('downbeat', () => pad.textContent.includes('Performing'), 5500);
  const start = performance.now();
  for (const beat of attacks) {
    await wait(Math.max(0, start + beat * ms - performance.now()));
    cursor.classList.add('down');
    pad.dispatchEvent(new KeyboardEvent('keydown', { code:'Space', key:' ', bubbles:true }));
    await wait(145);
    pad.dispatchEvent(new KeyboardEvent('keyup', { code:'Space', key:' ', bubbles:true }));
    cursor.classList.remove('down');
  }
  await until('performance results', () => pad.textContent.includes('Reviewing'), 8000);
  cursor.remove();
}
