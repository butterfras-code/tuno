import { community, names } from '../../shared/brand/names.ts';
import { getTheme, initTheme } from '../../shared/theme/state.ts';
import { backLink } from '../../shared/ui/go-back.ts';
import { areas } from '../areas.ts';
import { interlude } from '../interlude.ts';
import { demonstrationAddress, lessonAddress, libraryAddress, readVisit } from '../library.ts';
import type { FromLesson, ToLesson } from '../messages.ts';
import { playlist } from '../program.ts';
import { lessonById, lessons } from './catalog.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage'), words = $('words'), next = $<HTMLButtonElement>('next'), back = $<HTMLButtonElement>('back'), again = $<HTMLButtonElement>('again'),
  keep = $<HTMLAnchorElement>('keep'), exit = $<HTMLAnchorElement>('exit'), library = $<HTMLAnchorElement>('library'), skip = $<HTMLButtonElement>('skip'),
  pitchBox = $('pitch'), pitchSlider = $<HTMLInputElement>('pitch-slider'), pitchDown = $<HTMLButtonElement>('pitch-down'), pitchUp = $<HTMLButtonElement>('pitch-up'),
  dock = $('dock'), controls = $('controls'), tab = $<HTMLButtonElement>('tab'), speaker = $<HTMLButtonElement>('sound'), film = $('film'),
  previous = $<HTMLButtonElement>('previous'), replay = $<HTMLButtonElement>('replay'), nextLesson = $<HTMLButtonElement>('next-lesson'),
  turn = $<HTMLAnchorElement>('turn'), menuExit = $<HTMLAnchorElement>('menu-exit');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Only for the app to open. Once somebody is learning, nothing here has a clock. */
const LOAD = 20_000;

const icons = {
  previous: 'M18 5v14L8 12zM6 5v14', next: 'M6 5v14l10-7zM18 5v14',
  replay: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5', exit: 'M6 6l12 12M18 6L6 18',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  silent: 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5',
};
function draw(id: string, icon: keyof typeof icons) {
  $(id).innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${['previous', 'next'].includes(icon) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[icon]}"/></svg>`;
}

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
  let menuOpen = false;
  document.title = `${lesson.title} — ${names.tutorials}`;
  $('title').textContent = lesson.title;
  $('menu-title').firstElementChild!.textContent = lesson.title;
  $('menu-title').lastElementChild!.textContent = area.name;
  exit.href = library.href = menuExit.href = home;
  backLink(exit); backLink(library); backLink(menuExit);
  exit.ariaLabel = menuExit.ariaLabel = library.textContent = `Back to ${names.tutorials}`;
  turn.textContent = `Open ${area.name}`;
  turn.href = lesson.otherwise;
  const tell = (message: ToLesson) => frame?.contentWindow?.postMessage(message, '*');
  const hosts = interlude(stage, { rate: () => 1, said: () => { if (phase === 'outro') finishDone(); else begin(); } });

  // Share the Watch mute choice so sound is on by default across /watch/ and /watch/lesson/.
  const muteKey = 'tuno.watch.muted';
  let muted = false, hostSound = false, frameSound = false, audio: AudioContext | undefined;
  try { muted = localStorage.getItem(muteKey) === '1'; } catch { /* Private visit. */ }
  const soundOn = () => !muted && (hostSound || frameSound);
  function drawSound() {
    draw('sound', soundOn() ? 'sound' : 'silent');
    speaker.append(soundOn() ? 'Mute' : muted ? 'Unmute' : 'Enable sound');
  }
  function updateSound() {
    const on = audio?.state === 'running';
    if (hostSound === on) return;
    hostSound = on;
    hosts.sound(on ? audio : undefined);
    drawSound();
  }
  function stopSound() {
    const last = audio;
    audio = undefined;
    updateSound();
    drawSound();
    // Give the hosts their short fade before closing the speakers.
    if (last) setTimeout(() => void last.close().catch(() => {}), 100);
  }
  function startSound() {
    if (muted || hostSound || !window.AudioContext) return;
    if (!audio) {
      try { audio = new AudioContext(); } catch { return; }
      audio.onstatechange = updateSound;
    }
    // resume can stay pending indefinitely under an autoplay policy.
    if (audio.state !== 'running') void audio.resume().then(updateSound, () => {});
    updateSound();
  }
  function firstPress(event: Event) {
    if (event.isTrusted && !speaker.contains(event.target as Node)) startSound();
  }
  addEventListener('click', firstPress);
  addEventListener('keydown', firstPress);
  speaker.onclick = () => {
    muted = soundOn();
    try {
      if (muted) localStorage.setItem(muteKey, '1');
      else localStorage.removeItem(muteKey);
    } catch { /* Still applies to this visit. */ }
    if (muted) stopSound(); else startSound();
    tell({ lesson: 'sound', on: !muted });
    drawSound();
  };

  function center() {
    const shot = film.querySelector<HTMLElement>('[aria-current]');
    if (!shot) return;
    const strip = film.getBoundingClientRect(), box = shot.getBoundingClientRect();
    film.scrollBy({ left: box.x + box.width / 2 - strip.x - strip.width / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  function setMenu(open: boolean, focus: 'auto' | 'tab' | 'keep' = 'auto') {
    menuOpen = open;
    controls.hidden = !open;
    tab.ariaExpanded = String(open);
    tab.ariaLabel = open ? 'Hide the controls' : 'Show the controls';
    hosts.hold(open && hosts.on);
    if (open) center();
    else if (focus === 'tab' || (focus === 'auto' && controls.contains(document.activeElement))) tab.focus({ preventScroll: true });
  }

  function buildShot(item: { id: string; title: string }, current: boolean, choose: () => void) {
    const node = document.createElement('button'), still = document.createElement('span');
    node.type = 'button';
    node.className = 'shot';
    node.dataset.entry = item.id;
    node.tabIndex = current ? 0 : -1;
    if (current) node.setAttribute('aria-current', 'true');
    still.className = 'still';
    if (community) still.classList.add('plain');
    else {
      const picture = document.createElement('img');
      picture.src = `../thumbnails/${item.id}.webp`;
      picture.width = 320; picture.height = 200;
      picture.alt = '';
      picture.draggable = false;
      still.append(picture);
    }
    const label = document.createElement('b');
    label.textContent = item.title;
    node.append(still, label);
    node.onclick = choose;
    return node;
  }
  function reel(title: string, items: HTMLElement[]) {
    const box = document.createElement('div'), heading = document.createElement('h2'), row = document.createElement('div');
    box.className = 'reel';
    heading.textContent = title;
    row.append(...items);
    box.append(heading, row);
    return box;
  }

  const available = lessons.filter(item => CHROMATIC_TUG_OPEN || !item.needsTug);
  const at = available.findIndex(item => item.id === lesson.id);
  const goLesson = (step: 1 | -1) => location.replace(lessonAddress(available[(at + step + available.length) % available.length]!.id, visit));
  if (available.length <= 1) previous.hidden = nextLesson.hidden = true;
  previous.onclick = () => goLesson(-1);
  nextLesson.onclick = () => {
    if (hosts.talking) { setMenu(false); skip.click(); }
    else goLesson(1);
  };
  replay.onclick = () => { setMenu(false); start(false); };

  const demos = playlist('library');
  film.replaceChildren(
    ...(available.length ? [reel('Try it yourself', available.map(item => buildShot(item, item.id === lesson.id,
      () => { if (item.id === lesson.id) setMenu(false); else location.replace(lessonAddress(item.id, visit)); })))] : []),
    reel('Watch how it goes', demos.map(journey => buildShot(journey, false,
      () => location.replace(demonstrationAddress(journey.id, visit))))),
  );
  film.addEventListener('pointerdown', () => film.scrollTo({ left: film.scrollLeft, behavior: 'instant' }));

  draw('previous', 'previous');
  draw('replay', 'replay');
  draw('next-lesson', 'next');
  draw('menu-exit', 'exit');
  tab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg>Controls';
  drawSound();
  startSound();

  function finishDone() {
    if (!doneMessage) return;
    hosts.close({ gently: true });
    skip.hidden = true;
    skip.textContent = 'Skip to the lesson';
    document.body.classList.remove('introduced');
    show('learned', doneMessage.words, keep, library);
    keep.textContent = 'Keep practicing';
    keep.href = turn.href = own(doneMessage.setup) ?? lesson.otherwise;
    if (menuOpen) setMenu(false, 'keep');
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
    frameSound = false;
    drawSound();
    pitchBox.hidden = true;
    hasPitch = false;
    frame = document.createElement('iframe');
    // The same walls as a demonstration. Inside them, everything is the learner's to use.
    frame.sandbox.add('allow-scripts');
    frame.allow = "autoplay *; microphone 'none'";
    frame.title = `${area.name}, for this lesson`;
    frame.inert = true;
    frame.src = `${area.frame}?${new URLSearchParams({ learn: lesson.id, theme: getTheme(), ...(muted ? { muted: '1' } : {}) })}`;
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
    if (enteredPitch) {
      if (menuOpen) setMenu(false, 'keep');
      window.focus();
      pitchSlider.focus();
    }
    $('count').textContent = steps.includes(at.step) ? `Step ${steps.indexOf(at.step) + 1} of ${steps.length}` : '';
  }
  function fail(reason: string) {
    if (phase === 'learned') return;
    console.error(`Lesson: ${lesson.id} stopped: ${reason}`);
    clearTimeout(load);
    hosts.hold(false);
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
    if (event.source !== frame.contentWindow || event.origin !== 'null') return;
    const message = event.data;
    if (message.lesson === 'sounding') { frameSound = true; drawSound(); return; }
    if (message.lesson === 'touched') { if (menuOpen) setMenu(false, 'keep'); return; }
    if (phase === 'outro' || phase === 'learned' || phase === 'failed') return;
    if (message.lesson === 'failed') fail(message.reason);
    if (message.lesson === 'ready') {
      clearTimeout(load);
      ready = true;
      tell({ lesson: 'sound', on: !muted });
      begin();
    }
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
  const go = (wish: 'next' | 'back') => () => { frame.focus(); tell({ lesson: wish }); };
  next.onclick = go('next');
  back.onclick = go('back');
  again.onclick = () => start(false);
  skip.onclick = () => {
    if (menuOpen) setMenu(false);
    if (phase === 'outro') { hosts.skip(); return; }
    hosts.skip();
    if (!ready) { hosts.close(); skip.hidden = true; document.body.classList.remove('introduced'); words.textContent = 'Opening the lesson…'; }
  };

  let swipeFrom = 0, swiped = false;
  tab.onpointerdown = event => {
    swipeFrom = event.clientY;
    swiped = false;
    tab.setPointerCapture(event.pointerId);
  };
  tab.onpointerup = event => {
    if (!menuOpen && swipeFrom - event.clientY >= 24) {
      swiped = true;
      startSound();
      setMenu(true);
    }
  };
  tab.onclick = event => {
    if (swiped && event.detail) { swiped = false; return; }
    setMenu(!menuOpen);
  };
  addEventListener('click', event => {
    if (!menuOpen || event.target === skip || (event.target instanceof Node && dock.contains(event.target))) return;
    setMenu(false);
  });
  addEventListener('blur', () => setTimeout(() => {
    if (menuOpen && document.activeElement === frame) setMenu(false, 'keep');
  }));
  addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      if (menuOpen) { event.preventDefault(); setMenu(false, 'tab'); }
      else if (!skip.hidden) skip.click();
      return;
    }
    if (!menuOpen) return;
    const focus = event.target instanceof Element ? event.target : document.body;
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by && focus.closest('#film')) {
      event.preventDefault();
      const all = [...film.querySelectorAll<HTMLElement>('.shot')];
      all[all.indexOf(focus as HTMLElement) + by]?.focus();
    }
  });

  start(visit.cutscenes && hosts.knows(lesson.id));
  if (!skip.hidden) skip.focus({ preventScroll: true });
}
