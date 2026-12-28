// Performs a Rhythm Craft puzzle in real time, reading the music only from the drawn blueprint.

/** Runs before the page: the same seed makes the same puzzle, and the first click of a take marks its clock. */
export function prepare([preset, listen, melody, range, seed]) {
  let next = seed;
  Math.random = () => (next = (next * 1103515245 + 12345) % 2147483648) / 2147483648;
  const create = AudioContext.prototype.createOscillator;
  window.sounds = [];
  AudioContext.prototype.createOscillator = function (...args) {
    const node = create.apply(this, args), start = node.start.bind(node), stop = node.stop.bind(node), entry = { context: this };
    node.start = time => {
      // Scheduling reaches an audio node only once. A tone sets its pitch before it starts.
      Object.assign(entry, { start: time, frequency: node.frequency.value, type: node.type });
      window.sounds.push(entry);
      window.take ??= { first: time, context: this };
      return start(time);
    };
    node.stop = time => { entry.stop = time; return stop(time); };
    return node;
  };
  if (localStorage.getItem('tuno:rhythm-craft:entry')) return;
  localStorage.setItem('tuno:rhythm-craft:entry', JSON.stringify({ presetId: preset, buildGoal: 'house', walkthroughDismissed: true }));
  if (range) localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
  if (melody) localStorage.setItem('tuno:rhythm-craft:melody', JSON.stringify({ enabled: true }));
  if (listen) localStorage.setItem('tuno:rhythm-craft:listen', JSON.stringify({ enabled: true }));
}

const TYPES = { 16: ['whole', 0], 12: ['half', 1], 8: ['half', 0], 6: ['quarter', 1], 4: ['quarter', 0], 3: ['eighth', 1], 2: ['eighth', 0], 1: ['16th', 0] };
/** Every written event of a rhythm blueprint, in sixteenths, and the sounds they make, in beats of the click. */
export async function readMusic(page) {
  const drawn = await page.evaluate(() => {
    const svg = document.querySelector('.rc-stage .rc-blueprint-svg');
    return {
      meter: document.querySelector('.rc-stage-meta').textContent.split(' ')[0].split('/').map(Number),
      ties: [...svg.querySelectorAll('.rc-bp-tie-plate')].map(plate => +plate.getAttribute('x') + 11),
      blocks: [...svg.querySelectorAll('[data-bp-kind]')].map(g => ({ kind: g.dataset.bpKind, measure: +g.dataset.bpMeasure, x: +g.dataset.bpX, w: +g.dataset.bpW })),
    };
  });
  const [count, value] = drawn.meter, bar = count * 16 / value, pulse = value === 8 ? 6 : 4;
  const events = drawn.blocks.map(block => {
    const from = (block.x - 64 - block.measure * 436) / 420 * bar, start = Math.round(from), length = Math.round(from + block.w / 420 * bar) - start;
    const end = block.x + block.w;
    return { ...block, bar, start, length, type: TYPES[length][0], dots: TYPES[length][1],
      // A fastener across the barline sits in the gap between the measures.
      tied: block.kind === 'note' && drawn.ties.some(x => Math.abs(x - end) < 4 || start + length === bar && Math.abs(x - end - 8) < 9) };
  });
  const sounds = [], rests = [];
  events.forEach((event, i) => {
    const at = (event.measure * bar + event.start) / pulse, until = at + event.length / pulse;
    if (event.kind === 'rest') rests.push({ at, until });
    else if (events[i - 1]?.tied) sounds.at(-1).until = until;
    else sounds.push({ at, until });
  });
  const beats = bar / pulse;
  return { events, sounds, rests, beats, countIn: Math.ceil(4 / beats) * beats, meter: drawn.meter };
}

/** Start a take with a real press and play in real time. Each press is [down, up] in beats from the first downbeat. */
export async function perform(page, music, presses, { bpm = 80, delay = 0, start = 'pad', wait = true } = {}) {
  await page.evaluate(() => { window.take = undefined; window.sounds = []; });
  if (start === 'pad') await page.locator('.rc-pad').click();
  else if (start === 'space') await page.keyboard.press('Space');
  else await page.getByRole('button', { name: start, exact: true }).click();
  await page.waitForFunction(() => window.take);
  await page.evaluate(async ({ presses, beat, countIn, delay }) => {
    const pad = document.querySelector('.rc-pad'), { first, context } = window.take;
    pad.setPointerCapture = () => {}; // Synthetic pointers cannot be captured.
    const until = time => new Promise(resolve => { const poll = setInterval(() => { if (context.currentTime >= time || context.state === 'closed') { clearInterval(poll); resolve(); } }, 4); });
    const send = type => pad.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', button: 0, bubbles: true, cancelable: true }));
    for (const [down, up] of presses) {
      await until(first + (countIn + down) * beat + delay); send('pointerdown');
      await until(first + (countIn + up) * beat + delay); send('pointerup');
    }
  }, { presses, beat: 60 / bpm, countIn: music.countIn, delay });
  if (wait) await page.locator('.rc-results:visible').waitFor();
}
/** The whole rhythm, held for its full lengths with a small lift. */
export const held = music => music.sounds.map(({ at, until }) => [at, Math.max(at + 0.08, until - 0.12)]);
/** The whole rhythm as short taps. */
export const tapped = music => music.sounds.map(({ at }) => [at, at + 0.1]);
