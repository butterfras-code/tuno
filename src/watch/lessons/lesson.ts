import { names } from '../../shared/brand/names.ts';
import { getTheme, initTheme } from '../../shared/theme/state.ts';
import { backLink } from '../../shared/ui/go-back.ts';
import { areas } from '../areas.ts';
import { interlude } from '../interlude.ts';
import { libraryAddress, readVisit } from '../library.ts';
import type { FromLesson, ToLesson } from '../messages.ts';
import { lessonById } from './catalog.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage'), words = $('words'), next = $<HTMLButtonElement>('next'), back = $<HTMLButtonElement>('back'), again = $<HTMLButtonElement>('again'),
  keep = $<HTMLAnchorElement>('keep'), exit = $<HTMLAnchorElement>('exit'), library = $<HTMLAnchorElement>('library'), skip = $<HTMLButtonElement>('skip'),
  pitchBox = $('pitch'), pitchSlider = $<HTMLInputElement>('pitch-slider'), pitchDown = $<HTMLButtonElement>('pitch-down'), pitchUp = $<HTMLButtonElement>('pitch-up');
/** Only for the app to open. Once somebody is learning, nothing here has a clock. */
const LOAD = 20_000;

initTheme();
const visit = readVisit(location.search), lesson = lessonById(new URLSearchParams(location.search).get('lesson'));
const home = libraryAddress(visit, lesson?.id);
if (lesson) open(lesson); else location.replace(home);

function open(lesson: NonNullable<ReturnType<typeof lessonById>>) {
  /** The steps with a place of their own in the lower third. */
  const { steps } = lesson;
  const area = areas[lesson.area];
  let frame: HTMLIFrameElement, phase: 'opening' | 'learning' | 'outro' | 'learned' | 'failed', ready: boolean, load = 0, hasPitch = false;
  let doneMessage: Extract<FromLesson, { lesson: 'done' }> | undefined;
  document.title = `${lesson.title} · ${names.tutorials}`;
  $('title').textContent = lesson.title;
  exit.href = library.href = home;
  backLink(exit); backLink(library);
  exit.ariaLabel = library.textContent = `Back to ${names.tutorials}`;
  const tell = (message: ToLesson) => frame.contentWindow?.postMessage(message, '*');
  const hosts = interlude(stage, { rate: () => 1, said: () => { if (phase === 'outro') finishDone(); else begin(); } });

  function finishDone() {
    if (!doneMessage) return;
    hosts.close({ gently: true });
    skip.hidden = true;
    skip.textContent = 'Skip to the lesson';
    document.body.classList.remove('introduced');
    show('learned', doneMessage.words, keep, library);
    keep.textContent = 'Keep practicing';
    keep.href = own(doneMessage.setup) ?? lesson.otherwise;
    // What was answered stays in sight. The keyboard goes on from here.
    frame.inert = true;
    keep.focus();
  }

  function show(now: typeof phase, says: string, ...buttons: HTMLElement[]) {
    phase = document.body.dataset.phase = now;
    // Said again only when it is something else.
    if (words.textContent !== says) words.textContent = says;
    for (const button of [next, back, again, keep, library]) button.hidden = !buttons.includes(button);
    if (now !== 'learning') { $('count').textContent = ''; pitchBox.hidden = true; hasPitch = false; }
  }
  function start(introduced: boolean) {
    clearTimeout(load);
    frame?.remove();
    ready = false;
    pitchBox.hidden = true;
    hasPitch = false;
    frame = document.createElement('iframe');
    // The same walls as a demonstration. Inside them, everything is the learner's to use.
    frame.sandbox.add('allow-scripts');
    frame.allow = "microphone 'none'";
    frame.title = `${area.name}, for this lesson`;
    frame.inert = true;
    frame.src = `${area.frame}?${new URLSearchParams({ learn: lesson.id, theme: getTheme() })}`;
    stage.prepend(frame);
    show('opening', introduced ? '' : 'Opening the lesson…');
    if (introduced) { hosts.open(lesson, {}); skip.hidden = false; }
    document.body.classList.toggle('introduced', introduced);
    load = window.setTimeout(() => fail('the app did not get ready'), LOAD);
  }
  /** Both the app and the hosts are done getting ready. */
  function begin() {
    if (phase !== 'opening' || !ready || hosts.talking) return;
    hosts.close({ gently: true });
    skip.hidden = true;
    document.body.classList.remove('introduced');
    frame.inert = false;
    frame.classList.add('ready');
    phase = document.body.dataset.phase = 'learning';
    if (place) arrive(place);
    frame.focus();
    tell({ lesson: 'focus' });
  }
  let place: Extract<FromLesson, { lesson: 'at' }> | undefined;
  function arrive(at: NonNullable<typeof place>) {
    place = at;
    if (phase !== 'learning') return;
    show('learning', at.words, ...(at.away ? [back] : at.next ? [next] : []));
    document.body.classList.toggle('elsewhere', Boolean(at.away));
    const wantsPitch = !at.away && at.pitch !== undefined;
    const enteredPitch = wantsPitch && !hasPitch;
    hasPitch = wantsPitch;
    pitchBox.hidden = !wantsPitch;
    if (wantsPitch && Number(pitchSlider.value) !== at.pitch) pitchSlider.value = String(at.pitch);
    if (enteredPitch) { window.focus(); pitchSlider.focus(); }
    $('count').textContent = steps.includes(at.step) ? `Step ${steps.indexOf(at.step) + 1} of ${steps.length}` : '';
  }
  function fail(reason: string) {
    if (phase === 'learned') return;
    console.error(`Lesson: ${lesson.id} stopped: ${reason}`);
    clearTimeout(load);
    hosts.close();
    skip.hidden = true;
    document.body.classList.remove('introduced');
    frame.remove();
    keep.textContent = `Open ${area.name}`;
    keep.href = lesson.otherwise;
    show('failed', 'This lesson isn’t opening right now.', again, keep, library);
    again.focus();
  }

  addEventListener('message', (event: MessageEvent<FromLesson>) => {
    if (event.source !== frame.contentWindow || event.origin !== 'null' || phase === 'outro' || phase === 'learned' || phase === 'failed') return;
    const message = event.data;
    if (message.lesson === 'failed') fail(message.reason);
    if (message.lesson === 'ready') { clearTimeout(load); ready = true; begin(); }
    if (message.lesson === 'at') arrive(message);
    if (message.lesson === 'done') {
      doneMessage = message;
      frame.inert = true;
      if (visit.cutscenes && hosts.knowsOutro(lesson.id)) {
        phase = document.body.dataset.phase = 'outro';
        pitchBox.hidden = true;
        hasPitch = false;
        skip.textContent = 'Skip';
        skip.hidden = false;
        document.body.classList.add('introduced');
        if (!hosts.openOutro(lesson)) finishDone();
        else skip.focus({ preventScroll: true });
      } else finishDone();
    }
  });
  /** The learner's setup may only open the lesson's own app, on this site. */
  function own(setup: string | undefined) {
    const url = setup && URL.canParse(setup) ? new URL(setup) : undefined;
    return url?.origin === location.origin && url.pathname === lesson.otherwise ? url.pathname + url.search : undefined;
  }
  const setPitch = (cents: number) => {
    const next = Math.max(-45, Math.min(45, Math.round(cents)));
    pitchSlider.value = String(next);
    tell({ lesson: 'pitch', cents: next });
  };
  pitchSlider.oninput = () => setPitch(Number(pitchSlider.value));
  pitchDown.onclick = () => setPitch(Number(pitchSlider.value) - 6);
  pitchUp.onclick = () => setPitch(Number(pitchSlider.value) + 6);
  const go = (wish: Exclude<ToLesson['lesson'], 'pitch'>) => () => { frame.focus(); tell({ lesson: wish }); };
  next.onclick = go('next');
  back.onclick = go('back');
  again.onclick = () => start(false);
  skip.onclick = () => {
    if (phase === 'outro') { hosts.skip(); return; }
    hosts.skip();
    if (!ready) { hosts.close(); skip.hidden = true; document.body.classList.remove('introduced'); words.textContent = 'Opening the lesson…'; }
  };
  addEventListener('keydown', event => { if (event.key === 'Escape' && !skip.hidden) skip.click(); });

  start(visit.cutscenes && hosts.knows(lesson.id));
  if (!skip.hidden) skip.focus({ preventScroll: true });
}
