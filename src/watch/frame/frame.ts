import { areas, journeyById } from '../catalog.ts';
import { scripts } from '../journeys/index.ts';
import { whistle } from '../journeys/trail.ts';
import { seedChance } from '../journeys/stage.ts';
import type { FromFrame, ToFrame } from '../messages.ts';
import { stoppableClock } from './clock.ts';
import { isolate } from './isolate.ts';
import { teach } from './lesson.ts';
import { musician } from './musician.ts';
import { SilentClock, speakers } from './sound.ts';
import { watchStage } from './stage.ts';

const say = (message: FromFrame) => parent.postMessage(message, '*');
const steps: string[] = [];

async function play() {
  const asked = new URLSearchParams(location.search), journey = journeyById(asked.get('journey'));
  const variant = journey?.variants.find(item => item.id === asked.get('variant'));
  if (!journey || !variant || location.pathname !== areas[journey.area].frame) throw Error('Unknown journey');
  const output = asked.get('sound') === 'on' ? await speakers() : undefined;
  const Context = output?.Context ?? SilentClock, player = journey.musician ? musician(Context, output ? whistle.peak : 0) : undefined;
  isolate(Context, { ...(output ? { 'tunotes:note-sounds': 'true' } : {}) }, player?.devices);
  // Offered where an ordinary visit would offer it, so that the tabs beside it have their usual width.
  if (asked.get('full')) Object.defineProperty(document, 'fullscreenEnabled', { value: true });
  const clock = stoppableClock();
  const press = seedChance(variant.seed);

  let begin = () => {}, heard = false, wanted = true;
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
    if (watch === 'sound') { wanted = Boolean(on); if (heard) output?.volume(wanted); }
  });
  const stage = watchStage(variant.settings, { pace: asked.get('pace') === 'slow' ? 1.8 : 1, still: Boolean(journey.interstitial) }, {
    // Time stands still until the curtain rises, so a game waits exactly where it was left. Its setup is never heard.
    async ready() {
      clock.stop(); clock.speed(1);
      output?.speed(1); output?.stop();
      say({ watch: 'ready', sound: Boolean(output) });
      await begun;
      await output?.go();
      heard = true;
      output?.volume(wanted);
      clock.go();
    },
    rush(times) {
      if (times > 1) say({ watch: 'preparing' });
      clock.speed(times, true);
      output?.speed(times);
    },
    tone(hz, ms) { if (hz === null) player?.rest(); else player?.glide(hz, ms); },
    reached: milestone => say({ watch: 'reached', milestone }),
    step: words => { steps.push(words); },
    press,
  });
  // Nothing is kept here on purpose, so the board has nothing to warn about. Its warning would also stop its controls from fading.
  if (journey.area === 'board') new MutationObserver(() => {
    const warning = document.querySelector('.storage-warning');
    if (warning?.textContent) warning.textContent = '';
  }).observe(document.body, { childList: true, subtree: true });
  document.documentElement.dataset.journey = journey.id;
  const app = document.createElement('script');
  app.src = `../${journey.area}-app.js`;
  app.onerror = () => say({ watch: 'failed', reason: 'The app did not load', steps: [] });
  document.body.append(app);
  await scripts[journey.id]!(stage);
  document.querySelector('#watch-cursor')?.remove();
}

// The apps have a `lesson` of their own, which is a class activity that a teacher prepares.
const lesson = new URLSearchParams(location.search).get('learn');
if (self !== parent && lesson !== null) teach(lesson);
else if (self !== parent) void play().then(() => say({ watch: 'done' }),
  error => say({ watch: 'failed', reason: String(error instanceof Error ? error.message : error), steps: steps.slice(-8) }));
