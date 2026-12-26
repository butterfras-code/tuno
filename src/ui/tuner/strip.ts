import { home, print } from '../../official/ui/tuner-art.ts';
import { TUNER_ACCURACIES, pitchReading, type PracticeStore } from '../../practice/state.ts';
import { tunerAnimation } from '../../practice/tuner-animation.ts';
import { noteName } from '../../music/pitch.ts';
import { el } from '../components.ts';
import { clamp, marker, n, place, signed } from './room.ts';

/** The bar's height, the marker's radius, and how far down the lane the bar's middle is. The house stands above it. */
const BAR = 13, COIN = 9.5, MIDDLE = 22;

/** Dial's scale laid flat, for the small tuner beside the reference tone. Its house never moves. */
export function createStrip(store: PracticeStore, note: HTMLElement, words: HTMLElement) {
  const node = el('div', 'tuner-strip');
  node.setAttribute('aria-hidden', 'true');
  const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  art.classList.add('tuner-art');
  node.append(el('span', 'strip-flat', '♭'), art, el('span', 'strip-sharp', '♯'));
  let drawn = '', x = (_cents: number) => 0;

  function draw() {
    const width = node.clientWidth, accuracy = TUNER_ACCURACIES.find(option => option.value === store.get().tunerAccuracy)!;
    const key = `${width}:${accuracy.value}`;
    if (!width || key === drawn) return;
    drawn = key;
    const top = MIDDLE - BAR / 2, reach = width / 2 - BAR / 2;
    x = cents => width / 2 + clamp(cents) / 50 * reach;
    const bar = (name: string) => `<rect class="${name}" y="${top}" width="${n(width)}" height="${BAR}" rx="${BAR / 2}"/>`;
    const band = (name: string, cents: number) => `<rect class="${name}" x="${n(x(-cents))}" y="${top}" width="${n(x(cents) - x(-cents))}" height="${BAR}"/>`;
    let ticks = '';
    for (let cents = -50; cents <= 50; cents += width < 150 ? 25 : 12.5) {
      const reach = cents % 25 ? 2.4 : 4;
      if (cents) ticks += `<path class="strip-tick${Math.abs(cents) < accuracy.enterCents ? ' strip-tick--lit' : ''}" data-cents="${cents}" d="M${n(x(cents))} ${MIDDLE - reach}V${MIDDLE + reach}"/>`;
    }
    art.innerHTML = bar('strip-face') + band('strip-stay', accuracy.leaveCents) + band('strip-enter', accuracy.enterCents) + ticks + bar('strip-rim') +
      `<path class="strip-center" d="M${n(width / 2)} ${top}V${top + BAR}"/>` + place(width / 2, top, .165, home()) + marker('strip-marker', COIN, print());
  }

  // In tune comes from the shared clock, so the strip, the Tuner and the classroom always agree.
  const animation = tunerAnimation(store, ({ inTune }) => {
    const state = store.get(), reading = pitchReading(state), tuned = inTune && reading !== null;
    const cents = reading ? Math.round(reading.cents) || 0 : 0;
    const say = (target: HTMLElement, text: string) => { if (target.textContent !== text) target.textContent = text; };
    say(note, reading ? noteName(reading.writtenNote) : '—');
    say(words, !reading ? '' : tuned ? `${signed(cents)} cents · in tune` : `${Math.abs(cents)} ${Math.abs(cents) === 1 ? 'cent' : 'cents'}${cents > 0 ? ' sharp' : cents < 0 ? ' flat' : ''}`);
    if (state.focus !== 'tone') return;
    draw();
    node.dataset.tuned = String(tuned);
    const coin = art.querySelector<SVGGElement>('.strip-marker');
    if (!coin) return;
    coin.style.display = reading ? '' : 'none';
    if (reading) coin.setAttribute('transform', `translate(${x(reading.cents).toFixed(2)} ${MIDDLE})`);
  });
  const observer = new ResizeObserver(animation.wake);
  observer.observe(node);
  return { node, wake: animation.wake, dispose() { observer.disconnect(); animation.dispose(); } };
}
