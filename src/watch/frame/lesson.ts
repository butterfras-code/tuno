import { areas } from '../catalog.ts';
import type { LessonHost } from '../../shared/lesson.ts';
import { whistle } from '../journeys/trail.ts';
import { lessonById } from '../lessons/catalog.ts';
import { guides } from '../lessons/guides.ts';
import type { FromLesson, ToLesson } from '../messages.ts';
import { seal } from './isolate.ts';
import { musician } from './musician.ts';

const here = 'data-lesson-here';

/** The app in a lesson. It has the same walls as a demonstration, and real fingers, keys and a screen reader inside them. */
export function teach(id: string) {
  const say = (message: FromLesson) => parent.postMessage(message, '*');
  try {
    const lesson = lessonById(id);
    if (!lesson || location.pathname !== areas[lesson.area].frame) throw Error('Unknown lesson');
    // Route every AudioContext inside the frame (app clicks, note sounds, simulated player) through one master gain so Mute works without touching the mic or pitch analyser.
    const outputs = new Set<GainNode>();
    let level = new URLSearchParams(location.search).get('muted') === '1' ? 0 : 1;
    const RealAudio = window.AudioContext;
    if (RealAudio) {
      class LessonAudio extends RealAudio {
        private closed: () => void;
        constructor(options?: AudioContextOptions) {
          super(options);
          const out = this.createGain();
          out.gain.value = level;
          out.connect(super.destination);
          Object.defineProperty(this, 'destination', { value: out });
          outputs.add(out);
          this.closed = () => outputs.delete(out);
          const report = () => { if (this.state === 'running') say({ lesson: 'sounding' }); };
          this.addEventListener('statechange', report);
          queueMicrotask(report);
        }
        override close() { this.closed(); return super.close(); }
      }
      Object.defineProperty(window, 'AudioContext', { value: LessonAudio, configurable: true });
    }
    const player = lesson.musician ? musician(window.AudioContext, whistle.peak) : undefined;
    const guide = guides[id]?.(player);
    if (!guide) throw Error('Unknown lesson');
    seal(guide.remembered, player?.devices);
    const host: LessonHost = {};
    window.tunoLesson = host;
    document.documentElement.dataset.lesson = id;

    let ready = false, done = false, said = '', wantsFocus = false, poll = 0;
    function look() {
      if (done) return;
      clearTimeout(poll);
      const place = guide!.find();
      if (!place) return;
      if (!ready) { ready = true; say({ lesson: 'ready' }); }
      const show = typeof place === 'string' ? [] : place.show;
      for (const node of document.querySelectorAll(`[${here}]`)) if (!show.includes(node as HTMLElement)) node.removeAttribute(here);
      for (const node of show) if (!node.hasAttribute(here)) node.setAttribute(here, '');
      if (place === 'done') { done = true; player?.rest(); void finish(); return; }
      if (place !== 'away' && wantsFocus) { wantsFocus = false; (place.focus ?? place.show[0])?.focus(); }
      if (place !== 'away' && place.poll) poll = window.setTimeout(look, place.poll);
      const message: FromLesson = place === 'away' ? { lesson: 'at', step: '', words: guide!.words.away, away: true }
        : { lesson: 'at', step: place.step, words: place.words, ...(place.next ? { next: true } : {}), ...(place.pitch !== undefined ? { pitch: place.pitch } : {}) };
      const key = JSON.stringify(message);
      if (key !== said) { said = key; say(message); }
    }
    async function finish() {
      // Without a setup to carry along, the page opens the app plainly.
      const setup = guide!.keepSetup === false ? undefined : await host.setup?.().catch(error => { console.error(error); return undefined; });
      guide!.finish?.();
      say({ lesson: 'done', words: guide!.words.done, ...(setup ? { setup } : {}) });
    }
    addEventListener('message', event => {
      // An opaque frame has no origin of its own. Its address still names the site that holds it.
      if (event.source !== parent || event.origin !== new URL(location.href).origin) return;
      const data = event.data as ToLesson;
      if (data.lesson === 'sound') {
        level = data.on ? 1 : 0;
        for (const out of outputs) {
          if (out.context.state === 'running') out.gain.setTargetAtTime(level, out.context.currentTime, 0.015);
          else out.gain.value = level;
        }
        return;
      }
      if (done) return;
      if (data.lesson === 'pitch') { guide.pitch?.(data.cents); look(); return; }
      if (data.lesson === 'next') guide.next?.();
      if (data.lesson === 'back') guide.back(host);
      wantsFocus = true;
      look();
    });
    // After the app has taken the change itself.
    addEventListener('change', event => { if (event.target instanceof Element) guide.changed?.(event.target); look(); });
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => say({ lesson: 'touched' }), true);
    for (const type of ['click', 'pointerup', 'keydown'] as const) addEventListener(type, () => queueMicrotask(look));
    addEventListener('resize', look);
    // A link would replace the app in here with a whole page. The ways out are beside the lesson.
    addEventListener('click', event => { if ((event.target as Element).closest?.('a[href]')) event.preventDefault(); }, true);
    // The app says everything that a guide needs through its page.
    new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['hidden', 'disabled', 'open', 'data-screen', 'data-activity', 'data-input-method', 'aria-pressed', 'data-tuned', 'data-live', 'aria-current', 'data-beat'] });
    const app = document.createElement('script');
    app.src = `../${lesson.area}-app.js`;
    app.onerror = () => say({ lesson: 'failed', reason: 'The app did not load' });
    document.body.append(app);
  } catch (error) {
    say({ lesson: 'failed', reason: String(error instanceof Error ? error.message : error) });
  }
}
