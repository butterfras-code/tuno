import { community, names } from '../shared/brand/names.ts';
import { getTheme, initTheme } from '../shared/theme/state.ts';
import { areas, catalog, type Area, type Journey, type Variant } from './catalog.ts';
import { interlude } from './interlude.ts';
import { backLink, goBack } from '../shared/ui/go-back.ts';
import { libraryAddress, tour } from './library.ts';
import type { FromFrame, ToFrame } from './messages.ts';
import { neighbor, nextSpeed, playlist, readAddress, shuffled, variantFor, writeAddress, type Address, type Mode } from './program.ts';

/** Where “Your turn” goes. The build works these out from turns.ts. */
declare const WATCH_TURNS: Record<string, string>;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage'), dock = $('dock'), bar = $('bar'), controls = $('controls'), tab = $('tab'), film = $('film'), caption = $('caption'), locked = $('locked');
const browse = $<HTMLDialogElement>('browse'), unlock = $<HTMLDialogElement>('unlock');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const LOAD = 12_000, RESULTS = 3000, SIGN_OFF = 1900, IDLE = 30_000, LOOK = 3600, AGAIN = 60_000;

initTheme();
const asked = readAddress(location.search);
let mode: Mode = asked.mode, isLocked = asked.locked, speed = asked.speed;
/** The Tour and the Showcase have a new order every round. Explore keeps the shelves' own. */
let round = shuffled(playlist('tour'), { first: asked.journey });
const list = () => mode === 'tour' || mode === 'showcase' ? round : playlist(mode);
/** The one after this. The last one of a round begins the next. */
function following(journey: Journey) {
  if (list() !== round || round.at(-1) !== journey) return neighbor(list(), journey, 1);
  round = shuffled(round, { after: journey });
  fillFilm();
  show(shownJourney);
  return round[0]!;
}
/** Somebody came from the library, and the way out leads back there. */
const visit = asked.visit;
/** They chose one demonstration, so this page plays that one and goes back by itself. */
const single = asked.mode === 'library';
let paused = false, sound = false, failures = 0, away = false;
/** Put away by the viewer. The controls then stay away until someone asks for them. */
let dismissed = false;
/** The address follows what the viewer chose, so it can be kept or sent. */
const address = (more: Partial<Address> = {}) => history.replaceState(null, '', location.pathname + writeAddress({ mode, speed, locked: isLocked, ...(visit ? { visit } : {}), ...more }));

/** One frame and the journey in it. A frame that is replaced is removed, and nothing it says is heard again. */
interface Slot { frame: HTMLIFrameElement; journey: Journey; variant: Variant; state: 'loading' | 'ready' | 'playing' | 'finished' | 'failed'; sound: boolean; chosen: boolean; seen: number; /** The hosts have yet to come on for it. */ introduce?: boolean }
let live: Slot | undefined, coming: Slot | undefined;
/** What the filmstrip points at: the next one as soon as it is on its way. */
let shownJourney = asked.journey ?? list()[0]!;
let resultsUntil = 0;
const plays = new Map<string, number>();

// ── Time ──
const timers = new Map<string, number>();
function after(name: string, ms: number, act: () => void) { stopTimer(name); timers.set(name, window.setTimeout(() => { timers.delete(name); act(); }, ms)); }
function stopTimer(name: string) { clearTimeout(timers.get(name)); timers.delete(name); }

// ── Playing ──
/** Announcers introduce every demonstration that starts. Some editions have none, and neither has a slow lesson. The library
 * can turn them off, and it has said its own welcome. */
const hosts = interlude(stage, { rate: () => speed, said: () => raise() });
const introduces = (journey: Journey) => mode !== 'howto' && visit?.cutscenes !== false && hosts.knows(journey.id);
let opened = single;
function tell(slot: Slot | undefined, message: ToFrame) { slot?.frame.contentWindow?.postMessage(message, '*'); }
function drop(slot: Slot | undefined) { slot?.frame.remove(); }

function cue(journey: Journey, { variant, chosen = false }: { variant?: Variant; chosen?: boolean } = {}) {
  drop(coming);
  coming = undefined;
  $('fallback').hidden = true;
  if (document.hidden) { waiting = { journey, ...(variant ? { variant } : {}), begun: false }; return; }
  const count = plays.get(journey.id) ?? 0;
  const pick = variant ?? variantFor(journey, count);
  if (!variant) plays.set(journey.id, count + 1);
  const theme = getTheme(), frame = document.createElement('iframe');
  frame.sandbox.add('allow-scripts');
  frame.allow = sound ? "autoplay *; microphone 'none'" : "microphone 'none'; autoplay 'none'";
  frame.inert = true;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.src = areas[journey.area].frame + '?' + (journey.opens ? journey.opens + '&' : '') + new URLSearchParams({
    journey: journey.id, variant: pick.id, theme: journey.storybook && theme === 'classic' ? 'sunny' : theme,
    ...(sound ? { sound: 'on' } : {}), ...(document.fullscreenEnabled ? { full: '1' } : {}), ...(mode === 'howto' ? { pace: 'slow' } : {}),
  });
  coming = { frame, journey, variant: pick, state: 'loading', sound: false, chosen, seen: 0 };
  stage.prepend(frame);
  loading(coming);
}
/** A game may need many opening moves. Only a stall costs it its turn. */
function loading(slot: Slot) {
  after('load', LOAD, () => fail(slot, 'the frame did not get ready', []));
}
/** The next one waits behind the results until they have had their time. */
function raise() {
  if (coming?.state !== 'ready' || paused && live && live.state !== 'failed' && !coming.chosen) return;
  if (live?.state === 'finished' && performance.now() < resultsUntil) return;
  // A busy computer runs timers late. The hosts still go first.
  if (hosts.talking || coming.introduce) return;
  // The controls leave with the hosts and come back with the demonstration, as they do without hosts.
  if (hosts.on) between = !coming.journey.interstitial;
  hosts.close({ gently: true });
  drop(live);
  live = coming;
  coming = undefined;
  live.frame.classList.add('ready');
  show(live.journey);
  say();
  if (!paused) begin(live);
  sync();
}
function begin(slot: Slot) {
  slot.state = 'playing';
  tell(slot, { watch: 'speed', rate: speed });
  // It may have been changed since this one began to load.
  tell(slot, { watch: 'sound', on: sound });
  tell(slot, { watch: 'begin' });
  // Its first action waits this long too, so the controls never cover it.
  after('settle', slot.journey.interstitial ? 0 : 1100 / speed, () => { between = false; sync(); });
  watchdog(slot);
}
function watchdog(slot: Slot) { after('patience', slot.journey.patience / Math.min(1, speed), () => fail(slot, 'the frame stopped answering', [])); }

function fail(slot: Slot, reason: string, steps: readonly string[]) {
  if (slot !== live && slot !== coming) return;
  slot.state = 'failed';
  stopTimer(slot === coming ? 'load' : 'patience');
  console.error(`Watch: ${slot.journey.id} (${slot.variant.id}) stopped: ${reason}${steps.length ? `. Steps: ${steps.join(' → ')}` : ''}`);
  if (slot === coming) { drop(slot); coming = undefined; hosts.close(); }
  // Everyone gets one chance in a row. After that the page says so instead of trying forever.
  if (single || ++failures >= list().length) return giveUp();
  if (slot.chosen) say(`${slot.journey.title} couldn’t play. Here’s the next one.`);
  if (!coming) cue(following(slot.journey));
  if (coming) arrive(coming);
}
function giveUp() {
  clear();
  $('fallback').hidden = false;
  if (mode === 'showcase') after('again', AGAIN, restart);
  sync();
}
function restart() { failures = 0; between = true; cue(single ? shownJourney : list()[0]!); start(); }
function clear() {
  for (const name of ['load', 'patience', 'settle', 'results', 'again', 'said']) stopTimer(name);
  hosts.close();
  drop(live); drop(coming);
  live = coming = undefined;
  between = false;
  say();
}

/** Chosen by the viewer, so it plays even if the last one was paused. With a variant it is the same one again, which needs no introduction. */
function select(journey: Journey, variant?: Variant) {
  failures = 0;
  for (const name of ['again', 'results', 'settle']) stopTimer(name);
  if (mode !== 'showcase' && !playlist(mode).includes(journey)) mode = 'explore';
  hosts.close();
  tell(live, { watch: 'pause' });
  stopTimer('patience');
  setPaused(false, false);
  between = true;
  resultsUntil = 0;
  cue(journey, { ...(variant ? { variant } : {}), chosen: true });
  show(journey);
  address({ journey, ...(variant ? { variant } : {}) });
  if (!variant) start();
}
function step(by: 1 | -1) {
  // They are talking about the next one, so going on means going there.
  if (hosts.talking && by === 1) { if (paused) setPaused(false); hosts.skip(); }
  else select(by === 1 ? following(shownJourney) : neighbor(list(), shownJourney, -1));
}

/** Out of Watch. The finished demonstration does not stay behind in the history. */
const exit = backLink($<HTMLAnchorElement>('exit'));
function leave() { if (!goBack(exit.href)) location.replace(exit.href); }

function setPaused(value: boolean, inform = true) {
  paused = value;
  $('play').ariaLabel = paused ? 'Play' : 'Pause';
  draw('play', paused ? 'play' : 'pause');
  hosts.hold(paused);
  if (inform) {
    if (paused) { tell(live, { watch: 'pause' }); stopTimer('patience'); if (single) stopTimer('results'); }
    else if (single && live?.state === 'finished') leave();
    else if (sound && live && !live.sound && !coming && live.state !== 'finished') cue(live.journey, { variant: live.variant, chosen: true });
    else if (live?.state === 'ready') begin(live);
    else if (live) { tell(live, { watch: 'resume' }); if (live.state === 'playing') watchdog(live); raise(); }
  }
  sync();
}

addEventListener('message', (event: MessageEvent<FromFrame>) => {
  const slot = [live, coming].find(item => item && item.frame.contentWindow === event.source);
  if (!slot || event.origin !== 'null' || slot.state === 'failed') return;
  const message = event.data;
  if (message.watch === 'preparing' && slot === coming && slot.state === 'loading') loading(slot);
  if (message.watch === 'failed') fail(slot, message.reason, message.steps);
  if (message.watch === 'ready' && slot === coming) {
    stopTimer('load');
    slot.state = 'ready';
    slot.sound = message.sound;
    if (sound && !message.sound) {
      // The browser can allow the hosts but refuse the sandboxed app.
      stopSound();
      say('This browser is keeping the sound off');
    }
    raise();
  }
  if (message.watch === 'reached' && slot === live) {
    const at = slot.journey.milestones.findIndex(item => item.id === message.milestone);
    if (at < 0) return;
    slot.seen = (at + 1) / slot.journey.milestones.length;
    if (slot.journey === shownJourney) progress(slot.seen);
    const words = slot.journey.milestones[at]!.caption;
    if (words) say(words);
  }
  if (message.watch === 'done' && slot === live) {
    stopTimer('patience');
    failures = 0;
    slot.state = 'finished';
    // Its results have their time, and then the library is there again.
    if (single) { between = true; sync(); after('results', RESULTS / speed, leave); return; }
    const next = following(slot.journey), introduced = !coming && introduces(next);
    const rest = slot.journey.interstitial ? 0 : (introduced ? SIGN_OFF : RESULTS) / speed;
    resultsUntil = performance.now() + rest;
    if (!coming) cue(next);
    if (introduced && coming) coming.introduce = true;
    if (introduced) { after('settle', rest, () => { if (coming && !coming.chosen) introduce(coming); }); return; }
    // Leave the results alone for a moment, then bring in the filmstrip with the next one marked.
    after('settle', Math.min(rest, 1700), () => { if (coming) arrive(coming); });
    after('results', rest + 20, raise);
  }
});
/** The announcers have the screen alone as well, while the demonstration they talk about gets ready behind them. */
function introduce(slot: Slot) {
  slot.introduce = false;
  between = false;
  say();
  show(slot.journey);
  const last = live;
  if (slot.chosen) {
    // Nobody goes back to the one that was left, so it goes as soon as they cover it.
    live = undefined;
    setTimeout(() => drop(last), 260);
    // The controls that it was chosen with would lie over the banner.
    until = 0;
  }
  hosts.open(slot.journey, { ...(live?.state === 'finished' ? { last: live.journey.id } : {}), ...(opened ? {} : { opening: isLocked ? 'locked' : 'free' }) });
  opened = true;
  sync();
}
/** The one on its way is a new one, so it gets its introduction. */
function start() {
  if (!coming) return;
  if (introduces(coming.journey)) introduce(coming); else arrive(coming);
}
/** The filmstrip moves on ahead of the demonstration. A character has the screen alone. */
function arrive(slot: Slot) {
  between = !slot.journey.interstitial;
  show(slot.journey);
  sync();
}

// ── Leaving and coming back ──
let waiting: { journey: Journey; variant?: Variant; begun: boolean } | undefined;
document.addEventListener('visibilitychange', () => {
  // It is over, and the library comes whether anyone looks or not.
  if (single && live?.state === 'finished') return;
  if (document.hidden) {
    // A hidden page is throttled and may be thrown away, so start this one fresh on return.
    const slot = coming?.chosen || !live || live.state === 'finished' ? coming ?? live : live;
    if (slot) waiting = { journey: slot.journey, variant: slot.variant, begun: slot === live };
    if (waiting) clear();
  } else if (waiting) {
    const { journey, variant, begun } = waiting;
    waiting = undefined;
    between = true;
    cue(journey, variant ? { variant } : {});
    show(journey);
    if (!begun) start();
  }
});
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (live?.journey.replayOnTurn && live.state === 'playing') select(live.journey, live.variant);
});

// ── Captions, title and filmstrip ──
function say(words = '') {
  stopTimer('said');
  caption.hidden = true;
  if (!words) return;
  caption.textContent = words;
  caption.getBoundingClientRect(); // Start its entrance again.
  caption.hidden = false;
  after('said', 3400, () => { caption.hidden = true; });
}
const shots = (journey: Journey) => document.querySelectorAll<HTMLElement>(`[data-journey="${journey.id}"]`);
function progress(value: number) { for (const node of shots(shownJourney)) node.style.setProperty('--seen', String(value)); }
function show(journey: Journey) {
  for (const node of document.querySelectorAll('.shot')) { node.removeAttribute('aria-current'); (node as HTMLElement).tabIndex = node.closest('#film') ? -1 : 0; }
  shownJourney = journey;
  for (const node of shots(journey)) { node.setAttribute('aria-current', 'true'); node.tabIndex = 0; }
  // The strip stays one Tab away while something outside it plays.
  if (!film.querySelector('[aria-current]')) film.querySelector<HTMLElement>('.shot')!.tabIndex = 0;
  progress(live?.journey === journey ? live.seen : 0);
  document.title = `Watch ${journey.title} — ${names.tuno}`;
  $('title').firstElementChild!.textContent = journey.title;
  $('title').lastElementChild!.textContent = areas[journey.area].name;
  const turn = $<HTMLAnchorElement>('turn');
  turn.href = WATCH_TURNS[journey.id]!;
  if (visit) exit.href = libraryAddress(visit, single ? journey.id : tour.id);
  turn.ariaLabel = `Your turn: ${journey.title} in ${areas[journey.area].name}`;
  if (performance.now() - browsed > 5000) center();
}
/** Someone looking along the strip keeps their place. */
let browsed = -Infinity;
function center() {
  const shot = film.querySelector<HTMLElement>('[aria-current]');
  if (!shot) return;
  const strip = film.getBoundingClientRect(), box = shot.getBoundingClientRect();
  film.scrollBy({ left: box.x + box.width / 2 - strip.x - strip.width / 2, behavior: calm.matches || away ? 'auto' : 'smooth' });
}
addEventListener('resize', () => { if (performance.now() - browsed > 5000) center(); });
for (const type of ['wheel', 'pointerdown', 'touchmove'] as const) film.addEventListener(type, () => { browsed = performance.now(); }, { passive: true });

// Stop a smooth move to the current picture before it carries a different one under the finger.
film.addEventListener('pointerdown', () => film.scrollTo({ left: film.scrollLeft, behavior: 'instant' }));

function shot(journey: Journey, large: boolean) {
  const node = document.createElement('button'), still = document.createElement('span'), picture = document.createElement('img');
  node.type = 'button';
  node.className = 'shot';
  node.dataset.journey = journey.id;
  still.className = 'still';
  if (!community) picture.src = `./thumbnails/${journey.id}.webp`;
  picture.width = 320; picture.height = 200;
  picture.alt = '';
  picture.draggable = false;
  // Pictures of the app belong to the official edition. A plain tile does the same job.
  if (community) still.classList.add('plain'); else still.append(picture);
  still.append(document.createElement('i'));
  const title = document.createElement('b');
  title.textContent = journey.title;
  node.append(still, title);
  if (large) { const about = document.createElement('span'); about.textContent = journey.about; node.append(about); }
  node.onclick = () => { browse.close(); select(journey); };
  return node;
}
function shelves(list: readonly Journey[], large: boolean) {
  // One heading for each run of the same app.
  const runs: { area: Area; journeys: Journey[] }[] = [];
  for (const journey of list) {
    const last = large ? runs.find(run => run.area === journey.area) : runs.at(-1);
    if (last?.area === journey.area) last.journeys.push(journey);
    else runs.push({ area: journey.area, journeys: [journey] });
  }
  return runs.map(({ area, journeys }) => {
    const shelf = document.createElement(large ? 'section' : 'div'), heading = document.createElement('h2'), row = document.createElement('div');
    if (!large) shelf.className = 'reel';
    heading.textContent = areas[area].name;
    row.append(...journeys.map(journey => shot(journey, large)));
    shelf.append(heading, row);
    return shelf;
  });
}
function fillFilm() { film.replaceChildren(...shelves(list(), false)); }

// ── Controls that come and go ──
// Keep the app’s real viewport and aspect ratio, even on a short phone. Leave the
// bottom row its own space so it cannot cover a note, the pad or a caption.
function fitStage() {
  stage.style.transform = isLocked ? '' : `scale(${1 - bar.offsetHeight / innerHeight})`;
}
const layout = new ResizeObserver(fitStage);
layout.observe(bar, { box: 'border-box' });
layout.observe(document.body);

/** Between two demonstrations the controls belong on screen. */
let between = true, until = 0;
function sync() {
  const now = performance.now();
  const working = between || paused || browse.open || unlock.open || !$('fallback').hidden;
  const wanted = isLocked ? now < until || unlock.open : working && !dismissed || now < until;
  dock.hidden = isLocked;
  controls.hidden = dismissed;
  const expanded = wanted && !dismissed;
  tab.ariaExpanded = String(expanded);
  tab.ariaLabel = expanded ? 'Hide the controls' : 'Show the controls';
  if (!expanded && controls.contains(document.activeElement)) tab.focus({ preventScroll: true });
  locked.hidden = !isLocked;
  if (away === wanted) {
    away = !wanted;
    document.body.classList.toggle('away', away);
    stage.classList.toggle('quiet', away);
  }
  stopTimer('away');
  if (wanted && now < until) after('away', until - now + 20, sync);
}
function reveal(ms = LOOK) { until = performance.now() + ms; sync(); }
/** In a Showcase, anything left open or paused gives way after half a minute. */
function awake() {
  stopTimer('idle');
  if (mode !== 'showcase') return;
  after('idle', isLocked && unlock.open ? 12_000 : IDLE, () => {
    browse.close(); unlock.close();
    until = 0;
    if (paused) setPaused(false);
    sync();
  });
}
let mouse = '';
addEventListener('pointermove', event => {
  // Browsers also report a still mouse when the page moves beneath it.
  const at = event.clientX + ',' + event.clientY, moved = mouse && at !== mouse;
  mouse = at;
  if (!moved || bar.contains(event.target as Node)) return;
  awake();
  // Reading the titles takes longer than looking for the controls. A mouse left lying on them does not hold them open.
  // The announcers' banner is under the controls, so a hand that only leaves the mouse does not cover it for long.
  const over = controls.matches(':hover');
  if (event.pointerType === 'mouse') reveal(hosts.on ? over ? LOOK : 1600 : over ? 10_000 : LOOK);
});
document.body.addEventListener('click', event => {
  if (event.target !== document.body && !stage.contains(event.target as Node)) return;
  if ((event.target as Element).closest('#fallback')) return;
  // A tap brings the controls or sends them away. It never leaves Watch.
  if (dismissed && !isLocked) { dismissed = false; reveal(); return; }
  if (tappedOpen && !paused && !between) { until = 0; sync(); } else reveal();
});
let tappedOpen = false;
addEventListener('pointerdown', event => { tappedOpen = !away && event.pointerType !== 'mouse'; awake(); }, true);
controls.addEventListener('pointerdown', () => reveal(10_000));
// Tab can still enter during the fade. Keep the next button focusable for the arrow keys.
controls.addEventListener('focusin', () => { if (away) reveal(); });
film.addEventListener('scroll', () => { if (performance.now() - browsed < 5000) reveal(); }, { passive: true });
addEventListener('keydown', event => {
  awake();
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  // Tab can land on the handle without making it change under the visitor.
  if (!isLocked && (event.key === 'Tab' || bar.contains(event.target as Node) && ['Enter', ' '].includes(event.key))) return;
  reveal();
  if (browse.open || unlock.open || isLocked) return;
  const focus = event.target instanceof Element ? event.target : document.body;
  const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (by && focus.closest('#film')) {
    event.preventDefault();
    const all = [...film.querySelectorAll<HTMLElement>('.shot')], next = all[all.indexOf(focus as HTMLElement) + by];
    browsed = performance.now();
    next?.focus();
  } else if (by && !event.repeat) step(by);
  else if (event.key === ' ' && !focus.closest('button, a')) { event.preventDefault(); if (!event.repeat) setPaused(!paused); }
  else if (event.key === 'Escape') exit.click();
});

// A dialog that opens in the app takes the focus into its frame, whatever the frame does about it. The keys belong here.
let focused: HTMLElement | undefined;
addEventListener('focusin', event => { if (!(event.target instanceof HTMLIFrameElement)) focused = event.target as HTMLElement; });
addEventListener('focusout', () => queueMicrotask(() => { if (document.activeElement === document.body) focused = undefined; }));
addEventListener('blur', () => setTimeout(() => {
  const frame = document.activeElement;
  if (!(frame instanceof HTMLIFrameElement)) return;
  const back = focused;
  frame.blur();
  window.focus();
  back?.focus({ preventScroll: true });
}));

function expand() {
  dismissed = false;
  reveal(10_000);
  if (performance.now() - browsed > 5000) center();
}
let swipeFrom = 0, swiped = false;
tab.onpointerdown = event => {
  swipeFrom = event.clientY;
  swiped = false;
  tab.setPointerCapture(event.pointerId);
};
tab.onpointerup = event => {
  if (tab.ariaExpanded === 'false' && swipeFrom - event.clientY >= 24) {
    swiped = true;
    startSound();
    expand();
  }
};
tab.onclick = event => {
  if (swiped && event.detail) return;
  if (tab.ariaExpanded === 'false') return expand();
  dismissed = true;
  until = 0;
  sync();
};
$('previous').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('play').onclick = () => setPaused(!paused);
$('replay').onclick = () => { const slot = live ?? coming; if (slot) select(slot.journey, slot.variant); };
$('again').onclick = restart;

// Only a viewer’s own choice survives a visit. A locked projector can autoplay,
// but passers-by cannot give it the gesture a browser might require.
const speaker = $('sound'), muteKey = 'tuno.watch.muted';
let muted = false, audio: AudioContext | undefined;
try { muted = localStorage.getItem(muteKey) === '1'; } catch { /* Private visit. */ }

function drawSound() {
  draw('sound', sound ? 'sound' : 'silent');
  speaker.append(sound ? 'Mute' : muted ? 'Unmute' : 'Enable sound');
}
function updateSound() {
  const on = audio?.state === 'running';
  if (sound === on) return;
  sound = on;
  hosts.sound(on ? audio : undefined);
  drawSound();
  tell(live, { watch: 'sound', on });
  if (!on) return;
  // A silent frame has no speakers. Keep the same variant and pause state
  // when replacing it, even if permission arrives during an introduction.
  if (coming && !coming.frame.src.includes('sound=on')) {
    const { journey, variant, chosen, introduce } = coming;
    cue(journey, { variant, chosen });
    if (coming && introduce) coming.introduce = true;
  } else if (!paused && !coming && live && !live.sound && live.state !== 'finished') {
    tell(live, { watch: 'pause' });
    stopTimer('patience');
    cue(live.journey, { variant: live.variant, chosen: true });
  }
}
function stopSound() {
  const last = audio;
  audio = undefined;
  updateSound();
  // Give the hosts their short fade before closing the speakers.
  if (last) setTimeout(() => void last.close().catch(() => {}), 100);
}
function startSound() {
  if (muted || sound || !window.AudioContext) return;
  if (!audio) {
    try { audio = new AudioContext(); } catch { return; }
    audio.onstatechange = updateSound;
  }
  // resume can stay pending indefinitely under an autoplay policy.
  if (audio.state !== 'running') void audio.resume().then(updateSound, () => {});
  updateSound();
}
function firstPress(event: Event) {
  if (!isLocked && event.isTrusted && !speaker.contains(event.target as Node)) startSound();
}
// Let playback keys and Pause take effect before deciding whether to restart a silent frame.
addEventListener('click', firstPress);
addEventListener('keydown', firstPress);
speaker.onclick = () => {
  muted = sound;
  try {
    if (muted) localStorage.setItem(muteKey, '1');
    else localStorage.removeItem(muteKey);
  } catch { /* Still applies to this visit. */ }
  if (muted) stopSound(); else startSound();
  drawSound();
};

function drawSpeed() {
  $('speed').textContent = speed + '×';
  $('speed').ariaLabel = `Speed ${speed}×. Change to ${nextSpeed(speed)}×`;
}
$('speed').onclick = () => {
  speed = nextSpeed(speed);
  drawSpeed();
  address({ ...readAddress(location.search), mode, speed, locked: isLocked });
  if (!live || live.state === 'ready') return;
  if (live.sound && live.journey.beat && live.state === 'playing') { select(live.journey, live.variant); return; }
  tell(live, { watch: 'speed', rate: speed });
  if (live.state === 'playing' && !paused) watchdog(live);
};

let wasPlaying = false;
function openBrowse() {
  wasPlaying = !paused;
  if (wasPlaying) setPaused(true);
  for (const button of browse.querySelectorAll<HTMLElement>('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  $('lock').hidden = mode !== 'showcase';
  browse.showModal();
  sync();
}
$('all').onclick = openBrowse;
$('close').onclick = () => browse.close();
browse.onclick = event => { if (event.target === browse) browse.close(); };
browse.onclose = () => { if (wasPlaying && paused) setPaused(false); wasPlaying = false; if (hosts.on) sync(); else reveal(); };
for (const button of browse.querySelectorAll<HTMLElement>('[data-mode]')) button.onclick = () => {
  mode = button.dataset.mode as Mode;
  round = shuffled(round, { after: shownJourney });
  fillFilm();
  browse.close();
  select(list()[0]!);
  address();
  awake();
};
function setLocked(value: boolean) {
  isLocked = value;
  if (!isLocked) startSound();
  address();
  reveal();
}
$('lock').onclick = () => { setLocked(true); browse.close(); say('The controls are locked'); };
locked.onclick = () => { unlock.showModal(); awake(); sync(); };
$('keep').onclick = () => unlock.close();
$('open').onclick = () => { setLocked(false); unlock.close(); $('play').focus(); };
unlock.onclose = () => reveal();

// ── Icons ──
const icons = {
  previous: 'M18 5v14L8 12zM6 5v14', next: 'M6 5v14l10-7zM18 5v14', play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14',
  replay: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', exit: 'M6 6l12 12M18 6L6 18',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11', silent: 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5',
};
function draw(id: string, icon: keyof typeof icons) {
  $(id).innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${['previous', 'next', 'play'].includes(icon) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${icon === 'pause' ? 4 : 2}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[icon]}"/></svg>`;
}
for (const id of ['previous', 'next', 'replay', 'all', 'exit'] as const) draw(id, id);
draw('play', 'pause');
drawSound();
startSound();
drawSpeed();
tab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg>Controls';

if (visit) exit.ariaLabel = `Back to ${names.tutorials}`;
// The library is the place to choose.
if (single) $('all').hidden = true;
$('shelves').append(...shelves(catalog, true));
fillFilm();
cue(shownJourney, asked.variant ? { variant: asked.variant } : {});
show(shownJourney);
start();
sync();
awake();
// Explore without a destination starts with the shelves.
if (asked.mode === 'explore' && !asked.journey) openBrowse();
