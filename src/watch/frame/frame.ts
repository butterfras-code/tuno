import { areas, journeyById } from '../catalog.ts';
import { scripts } from '../journeys/index.ts';
import { seedChance } from '../journeys/stage.ts';
import type { FromFrame, ToFrame } from '../messages.ts';
import { stoppableClock } from './clock.ts';
import { isolate } from './isolate.ts';
import { SilentClock, speakers } from './sound.ts';
import { watchStage } from './stage.ts';

const say = (message: FromFrame) => parent.postMessage(message, '*');
const steps: string[] = [];

async function play() {
  const asked = new URLSearchParams(location.search), journey = journeyById(asked.get('journey'));
  const variant = journey?.variants.find(item => item.id === asked.get('variant'));
  if (!journey || !variant || location.pathname !== areas[journey.area].frame) throw Error('Unknown journey');
  const output = asked.get('sound') === 'on' ? await speakers() : undefined;
  isolate(output?.Context ?? SilentClock, output ? { 'tunotes:note-sounds': 'true' } : {});
  // Offered where an ordinary visit would offer it, so that the tabs beside it have their usual width.
  if (asked.get('full')) Object.defineProperty(document, 'fullscreenEnabled', { value: true });
  const clock = stoppableClock();
  seedChance(variant.seed);

  let begin = () => {};
  const begun = new Promise<void>(done => { begin = done; });
  addEventListener('message', event => {
    // An opaque frame has no origin of its own. Its address still names the site that holds it.
    if (event.source !== parent || event.origin !== new URL(location.href).origin) return;
    const { watch, on, rate } = event.data as ToFrame;
    if (watch === 'begin') begin();
    if (watch === 'pause') { clock.stop(); output?.stop(); }
    // Audio restarts first, so the beat and the picture leave together.
    if (watch === 'resume') void Promise.resolve(output?.go()).then(() => clock.go());
    if (watch === 'speed' && rate) { clock.speed(rate); output?.speed(rate); }
    if (watch === 'sound') output?.volume(Boolean(on));
  });
  const stage = watchStage(variant.settings, { pace: asked.get('pace') === 'slow' ? 1.8 : 1, still: Boolean(journey.interstitial) }, {
    ready: () => { say({ watch: 'ready', sound: Boolean(output) }); return begun; },
    reached: milestone => say({ watch: 'reached', milestone }),
    step: words => { steps.push(words); },
  });
  document.documentElement.dataset.journey = journey.id;
  const app = document.createElement('script');
  app.src = `../${journey.area}-app.js`;
  app.onerror = () => say({ watch: 'failed', reason: 'The app did not load', steps: [] });
  document.body.append(app);
  await scripts[journey.id]!(stage);
  document.querySelector('#watch-cursor')?.remove();
}

if (self !== parent) void play().then(() => say({ watch: 'done' }),
  error => say({ watch: 'failed', reason: String(error instanceof Error ? error.message : error), steps: steps.slice(-8) }));
