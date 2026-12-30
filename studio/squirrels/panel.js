import './panel.css';
import { setTheme } from '../../src/shared/theme/state.ts';
import { chooseBuddy } from '../../src/shared/theme/buddy.ts';
import { LIMITS } from '../../src/music/tool-options.ts';
import { actor } from '../../src/official/shared/ui/uno/story/actor.js';
import { durations, squirrels } from '../../src/official/shared/ui/squirrels/index.js';
import { pulseOptions, superDuration, superPose } from '../../src/official/shared/ui/squirrel-performer.ts';
import { cueAt, introductions, cueTimes } from '../../src/official/watch/booth/cues.ts';
import { makeBooth } from '../../src/official/watch/booth/scene.ts';
import { motion } from '../characters/clock.js';
import { mountFeedback } from '../feedback/index.js';
import { celebrate, onDuty, practiceDrawing, sustained, sustainedDuration, withNeedle } from './practice.js';
import { drawGallery, galleryNames, svgImage } from './gallery.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const pressed = (node, value) => node.setAttribute('aria-pressed', String(value));
const isOn = id => $(id).getAttribute('aria-pressed') === 'true';
const toggle = id => pressed($(id), !isOn(id));
const selected = (key, value) => {
  for (const node of all('button[data-' + key + ']')) pressed(node, node.dataset[key] === value);
};
const qs = new URLSearchParams(location.search);
const read = (key, choices, fallback) => choices.includes(qs.get(key)) ? qs.get(key) : fallback;
const labels = {
  idle: 'Idle', expectant: 'Expectant', skeptical: 'Side-eye',
  concern: 'Concern', delight: 'Surprise', agree: 'In tune',
  rest: 'Dozing', sleep: 'Asleep', mischief: 'Mischief',
  startle: 'Freeze!', guard: 'On guard', throw: 'Toss',
  front: 'Front', threeQuarter: '¾ view', profile: 'Profile',
  listen: 'Listen', pitch: 'Pitch', beat: 'Keep time', tap: 'Tap',
  highFive: 'High five', chestBump: 'Chest bump', sustain: 'Hold in tune', broadcast: 'On air',
  drum: 'Uno234', crew: 'Rhythm Craft', superReplay: 'Super replay',
};
const hints = {
  idle: 'Watch Steph’s tail. Give Carl a moment to catch on.',
  highFive: 'Standard celebration · Use the arrows to check the paws.',
  chestBump: 'Slow down the landing or try the full Super replay under Practice.',
  superReplay: 'Pause to mark a frame with Notes. Their chests meet at 2.3 seconds.',
  sustain: 'A steady note earns a high five after 2.5 seconds.',
  pitch: 'Move the needle. Watch their eyes when they find the center.',
  beat: 'Sway together or pat knees on beats two, three and four. High five on one.',
  drum: 'One stick each. Adjust the tempo to change their stroke rate.',
  crew: 'Four tools, one for each building project.',
  lineup: 'The six practice buddies in the selected style.',
  styles: 'Compare the same pose in Storybook and Classic.',
  model: 'Try each performer from three angles.',
  studies: 'Two independently drawn proposals, before animation.',
  sizes: 'Shown in CSS pixels. Set browser zoom to 100% for comparison.',
  portraits: 'The same crops as the Appearance picker.',
};
for (const node of all('[data-icon]')) icon(node, node.dataset.icon);
function addButton(group, key, value, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset[key] = value;
  $(group).append(button);
}
for (const [key, label] of Object.entries(labels).slice(0, 15)) {
  addButton(['front', 'profile', 'threeQuarter'].includes(key) ? 'angles' : 'moods', 'act', key, label);
}
for (const [id, item] of Object.entries(introductions)) addButton('programs', 'intro', id, item.title);
document.querySelector('[data-gallery="studies"]').hidden = !LOCAL_STUDIES;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
motion.matches = reduced.matches || qs.get('calm') === '1';
pressed($('calm'), motion.matches);
pressed($('dark'), qs.get('light') === 'dark');
pressed($('joints'), qs.get('joints') === '1');
pressed($('ink'), qs.get('ink') === '1');
pressed($('phones'), qs.get('headsets') !== 'off');
$('tempo').min = LIMITS.tempo.min;
$('tempo').max = LIMITS.tempo.max;
if (qs.has('cents')) $('pitch').value = qs.get('cents');
if (qs.has('bpm')) $('tempo').value = qs.get('bpm');
let family = read('family', ['classic', 'storybook'], 'storybook');
let who = read('who', ['steph', 'carl', 'pair'], 'pair');
let crop = read('crop', ['icon', 'portrait', 'full'], 'full');
let act = read('act', Object.keys(labels), qs.has('intro') ? 'broadcast' : 'idle');
let intro = read('intro', Object.keys(introductions), 'guard');
let pattern = read('pattern', ['bounce', 'sides'], 'bounce');
const practice = ['pitch', 'listen', 'beat', 'tap', 'sustain', 'drum', 'crew', 'superReplay'];
let page = read('page', ['acts', 'practice', 'radio', 'cast'], practice.includes(act) ? 'practice' : 'acts');
let gallery = read('gallery', Object.keys(galleryNames), '');
if (gallery === 'studies' && !LOCAL_STUDIES) gallery = '';
if (gallery) page = 'cast';
if (page === 'radio') act = 'broadcast';
if (act === 'broadcast') page = 'radio';
const working = () => act === 'drum' || act === 'crew';
if (working()) who = 'pair';
let age = 0, previous = 0, raf = 0, playing = false, leaving = false;
let closeToast, reviewRate;
const frozen = () => isOn('calm') && !['broadcast', 'beat'].includes(act);
const savesBuddy = () => ['tune', 'tempo', 'notes'].includes(intro);
function destination() {
  const url = new URL(introductions[intro].href, location.origin);
  url.searchParams.set('theme', document.documentElement.dataset.theme);
  return url;
}
const board = $('frame'), stage = $('stage'), time = $('time');
const art = actor(squirrels({ prefix: 'uno-stage-' }));
$('performers').append(art.root);
let booth, pinnedView;

// Only the Workshop scrubs time. The live metronome follows its own scheduled beats.
const beatMs = () => 60000 / Number($('tempo').value);
function length() {
  if (act === 'broadcast') return cueTimes.duration;
  if (act === 'beat' || act === 'drum') return Math.round(8 * beatMs());
  if (act === 'crew') return 6000;
  if (act === 'sustain') return sustainedDuration;
  if (act === 'superReplay') return superDuration;
  return durations[act];
}
function pose() {
  const beat = age / beatMs();
  const index = Math.floor(beat);
  const still = isOn('calm');
  return {
    family, who, crop, act, time: age, prefix: 'uno-stage-',
    construction: isOn('joints') && !working(), still, ink: isOn('ink') && !working(),
    cents: Number($('pitch').value), index,
    ...act === 'sustain' && sustained(age, still),
    ...act === 'superReplay' && superPose(age, still),
    ...act === 'beat' && pulseOptions({ playing: true, mode: pattern, still, index, fraction: beat - index,
      barEdge: index % 4 === 0 ? 'first' : index % 4 === 3 ? 'last' : undefined, accent: index % 4 ? 0 : 1 }),
  };
}
function picture(options) {
  if (working()) return onDuty(options, beatMs());
  if (act === 'sustain' && !options.construction && !options.ink && who === 'pair')
    return practiceDrawing(family, options);
  const svg = squirrels(options);
  return options.act === 'pitch' && who === 'pair' && crop === 'full'
    ? withNeedle(svg, options.cents, options.ink) : svg;
}
function draw() {
  const options = pose();
  if (gallery) {
    drawGallery($('gallery'), gallery, options);
    return;
  }
  if (act === 'broadcast') {
    booth.draw(cueAt(intro, age), age, { family, still: options.still, headphones: isOn('phones'), construction: options.construction });
  } else {
    art.draw(picture(options));
  }
  if (act === 'beat') $('meter').dataset.beat = String(options.index % 4);
  time.value = String(Math.round(age));
  time.setAttribute('aria-valuetext', Math.round(age) + ' milliseconds');
  time.style.setProperty('--elapsed', (100 * age / length()) + '%');
  $('timecode').textContent = (age / 1000).toFixed(2) + ' s';
}
function play(on) {
  const wasPlaying = playing;
  playing = on && !gallery && !frozen();
  previous = 0;
  cancelAnimationFrame(raf);
  icon($('play'), playing ? 'pause' : 'play');
  $('play').ariaLabel = playing ? 'Pause' : 'Play';
  if (playing !== wasPlaying) updateUrl();
  if (playing && !document.hidden) raf = requestAnimationFrame(advance);
}
function advance(now) {
  if (!playing || document.hidden) return;
  if (!previous) previous = now;
  const dt = now - previous;
  // Skip duplicate poses on high-refresh-rate displays.
  if (dt >= 32) {
    previous = now;
    age += dt * Number($('rate').value);
    const end = length();
    const loop = ['idle','listen','beat','sleep','pitch','drum','crew'].includes(act);
    if (age >= end && !loop) {
      age = end;
      play(false);
      draw();
      if (leaving) {
        if (savesBuddy()) chooseBuddy('Squirrels');
        location.assign(destination());
      }
      return;
    }
    if (loop) age %= end;
    draw();
  }
  raf = requestAnimationFrame(advance);
}
function seek(t) {
  age = Math.min(length(), Math.max(0, t));
  play(false);
  draw();
}
function rewind() { age = 0; draw(); play(true); }
function switchPlay() {
  if (age >= length()) rewind();
  else play(!playing);
}
function cancelHandoff() {
  if (leaving) $('rate').value = reviewRate;
  leaving = false;
  $('exit').hidden = true;
  document.body.classList.remove('handoff');
}
function hidePin() {
  pinnedView = undefined;
  pressed($('pin'), false);
  $('pinned').hidden = true;
  $('pinned').replaceChildren();
}
function viewRoute(paused) {
  const params = new URLSearchParams();
  if (family === 'classic') params.set('family', family);
  if (isOn('dark')) params.set('light', 'dark');
  if (isOn('joints')) params.set('joints', '1');
  if (stage.classList.contains('ink')) params.set('ink', '1');
  if (act === 'broadcast' && !isOn('phones')) params.set('headsets', 'off');
  if (isOn('calm')) params.set('calm', '1');
  if (pattern !== 'bounce') params.set('pattern', pattern);
  if (act === 'pitch' && $('pitch').value !== '0') params.set('cents', $('pitch').value);
  if (['beat', 'drum'].includes(act) && $('tempo').value !== '96') params.set('bpm', $('tempo').value);
  if (page !== 'acts') params.set('page', page);
  if (act === 'broadcast') params.set('intro', intro);
  else {
    if (act !== 'idle') params.set('act', act);
    if (who !== 'pair') params.set('who', who);
    if (crop !== 'full') params.set('crop', crop);
    if (gallery) params.set('gallery', gallery);
  }
  if (paused && !gallery) params.set('ms', String(Math.round(age)));
  return location.pathname + (params.size ? '?' + params : '');
}
function updateUrl() {
  const next = viewRoute(!playing && !leaving);
  if (next !== location.pathname + location.search) history.replaceState(null, '', next);
}
function paint() {
  const air = act === 'broadcast', still = frozen();
  stage.dataset.family = family;
  stage.classList.toggle('drumming', !gallery && act === 'drum');
  stage.classList.toggle('ink', !air && !working() && !gallery && isOn('ink'));
  stage.classList.toggle('bones', !working() && !gallery && isOn('joints'));
  stage.classList.toggle('dark', isOn('dark'));
  stage.classList.toggle('displaying', !!gallery || !air && crop !== 'full');
  icon($('dark'), isOn('dark') ? 'sun' : 'moon');
  setTheme(family === 'classic' ? 'classic' : isOn('dark') ? 'under' : 'sunny', false);
  const dest = '?theme=' + document.documentElement.dataset.theme;
  for (const id of ['toTune','try']) $(id).href = '/tune/' + dest;
  $('toTempo').href = '/tempo/' + dest;
  for (const id of ['acts','practice','radio','cast']) $(id).hidden = page !== id;
  $('players').hidden = air || working();
  selected('page', page);
  selected('act', gallery ? '' : act);
  selected('family', family);
  selected('pattern', pattern);
  selected('who', who);
  selected('intro', intro);
  selected('gallery', gallery);
  selected('crop', gallery ? '' : crop);
  selected('cents', act === 'pitch' ? $('pitch').value : '');
  $('destination-note').textContent = savesBuddy()
    ? 'Opening the activity saves Squirrels as your buddy. Press Escape to stay here.'
    : 'Press Escape during the introduction to stay here.';
  $('handoff').textContent = 'Play intro & open ' + introductions[intro].title + ' ↗';
  const pitch = Number($('pitch').value);
  $('offset').textContent = pitch === 0 ? 'In tune' : Math.abs(pitch) + ' ¢ ' + (pitch < 0 ? 'flat' : 'sharp');
  $('bpm').textContent = $('tempo').value + ' BPM';
  board.hidden = !!gallery || air;
  if (air && !booth) {
    booth = makeBooth();
    stage.append(booth.node);
  }
  if (booth) booth.node.hidden = !air;
  $('gallery').hidden = !gallery;
  $('meter').hidden = act !== 'beat' || !!gallery;
  if (air || gallery) hidePin();
  $('pin').disabled = air || !!gallery;
  $('ink').disabled = air || !!gallery || working();
  $('joints').disabled = !!gallery || working();
  $('save').hidden = !!gallery || air;
  $('performers').ariaLabel = (who === 'pair' ? 'Steph and Carl' : who === 'steph' ? 'Steph' : 'Carl') + ' · ' + labels[act];
  $('caption').textContent = gallery ? galleryNames[gallery] : air ? 'Up next · ' + introductions[intro].title : labels[act];
  $('note').textContent = air ? 'Steph and Carl present Down with Dogs.' :
    still && !gallery ? 'Holding the reduced-motion pose.' : hints[gallery || act] || 'Pause, then step one frame at a time.';
  $('gallery-note').textContent = gallery ? hints[gallery] : '';
  $('gallery-note').hidden = !gallery;
  $('transport').hidden = !!gallery;
  for (const node of all('.transport button, .transport select, .transport input')) node.disabled = !!gallery || still;
  time.max = String(length());
  age = Math.min(age, length());
  updateUrl();
  draw();
}
function choose(next, tab = page) {
  cancelHandoff();
  act = next; page = tab; age = 0; gallery = ''; crop = 'full';
  if (working() || ['chestBump', 'highFive', 'sustain', 'superReplay', 'broadcast'].includes(act)) who = 'pair';
  paint();
  play(true);
}
function tab(next) {
  if (next === page) return;
  if (next === 'radio') return choose('broadcast', next);
  if (next === 'practice') return choose('listen', next);
  if (next === 'acts') return choose('idle', next);
  showGallery('lineup');
}
function showGallery(kind) {
  play(false);
  page = 'cast'; gallery = kind; act = 'idle'; age = 0; crop = 'full';
  paint();
  if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start' });
}
for (const node of all('[data-page]')) node.onclick = () => tab(node.dataset.page);
for (const node of all('[data-act]')) node.onclick = () => choose(node.dataset.act);
for (const node of all('[data-who]')) node.onclick = () => {
  who = node.dataset.who;
  if (gallery && !['styles', 'sizes', 'model'].includes(gallery)) gallery = 'model';
  paint();
};
for (const node of all('[data-family]')) node.onclick = () => { family = node.dataset.family; paint(); };
for (const node of all('[data-pattern]')) node.onclick = () => { pattern = node.dataset.pattern; choose('beat'); };
for (const node of all('[data-gallery]')) node.onclick = () => showGallery(node.dataset.gallery);
for (const node of all('[data-crop]')) node.onclick = () => {
  gallery = ''; crop = node.dataset.crop; act = 'idle'; age = 0;
  paint(); play(crop === 'full');
};
for (const node of all('[data-intro]')) node.onclick = () => { intro = node.dataset.intro; choose('broadcast'); };
for (const node of all('[data-cents]')) node.onclick = () => {
  $('pitch').value = node.dataset.cents;
  choose('pitch');
};
for (const id of ['try', 'toTune', 'toTempo']) $(id).onclick = () => chooseBuddy('Squirrels');
for (const id of ['dark', 'joints', 'ink', 'phones']) $(id).onclick = () => { toggle(id); paint(); };
function calm(value) {
  pressed($('calm'), value);
  motion.matches = value;
  motion.dispatchEvent(new Event('change'));
  paint();
  play(!closeToast && (playing || !value));
}
$('calm').onclick = () => calm(!isOn('calm'));
reduced.onchange = event => calm(event.matches);
$('pitch').oninput = () => {
  if (act !== 'pitch') return choose('pitch');
  const cents = Number($('pitch').value);
  selected('cents', $('pitch').value);
  $('offset').textContent = cents === 0 ? 'In tune' : Math.abs(cents) + ' ¢ ' + (cents < 0 ? 'flat' : 'sharp');
  draw();
};
$('tempo').oninput = () => {
  if (act !== 'beat' && act !== 'drum') return choose('beat');
  age = age / Number(time.max) * length();
  time.max = String(length());
  $('bpm').textContent = $('tempo').value + ' BPM';
  draw();
};
$('pitch').onchange = $('tempo').onchange = updateUrl;
$('down').onclick = () => choose('beat');
for (const id of ['standard', 'super']) $(id).onclick = () => {
  if (closeToast) return;
  const resume = playing;
  play(false);
  closeToast = celebrate(id === 'super', () => {
    closeToast = undefined;
    play(resume);
  });
};
function reviewView() {
  const title = $('caption').textContent;
  const detail = [
    gallery === 'styles' ? '' : family === 'classic' ? 'Classic' : 'Storybook',
    (!gallery || ['styles','model','sizes'].includes(gallery)) && who !== 'pair' && (who === 'steph' ? 'Steph' : 'Carl'),
    !gallery && Math.round(age) + ' ms',
    !gallery && crop !== 'full' && crop,
    act === 'pitch' && $('offset').textContent,
    ['beat','drum'].includes(act) && $('bpm').textContent,
    act === 'beat' && (pattern === 'sides' ? 'Patty-cake' : 'Sway'),
    act === 'broadcast' && !isOn('phones') && 'Headsets off',
    stage.classList.contains('bones') && 'Anatomy',
    stage.classList.contains('ink') && 'Line art',
    isOn('calm') && 'Less motion',
    isOn('dark') && 'Dark',
  ].filter(Boolean).join(' · ');
  return {
    page: document.querySelector('button[data-page][aria-pressed=true]').textContent,
    title, detail, route: viewRoute(true),
    state: {
      family, who, crop, act, gallery, timeMs: age, rate: Number($('rate').value),
      dark: isOn('dark'), anatomy: stage.classList.contains('bones'),
      lineArt: stage.classList.contains('ink'), lessMotion: isOn('calm'),
      ...act === 'pitch' && { cents: Number($('pitch').value) },
      ...['beat','drum'].includes(act) && { bpm: Number($('tempo').value), pattern },
      ...act === 'broadcast' && { intro, headphones: isOn('phones') },
    },
  };
}
mountFeedback({
  project: 'squirrels', trigger: $('feedback'),
  view() {
    play(false);
    const view = reviewView();
    if (pinnedView) {
      view.pinnedLeft = pinnedView;
      view.detail = 'Right · ' + view.detail + '\nLeft · ' + pinnedView.title + ' · ' + pinnedView.detail;
    }
    return { target: stage, ...view };
  },
});
$('pin').onclick = () => {
  if (isOn('pin')) return hidePin();
  pinnedView = reviewView();
  const image = new Image();
  image.alt = 'Pinned · ' + labels[act] + ' · ' + Math.round(age) + ' ms';
  image.src = svgImage(picture(pose()));
  $('pinned').dataset.label = labels[act] + ' · ' + (age / 1000).toFixed(2) + ' s';
  $('pinned').replaceChildren(image);
  $('pinned').hidden = false;
  pressed($('pin'), true);
};
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = svgImage(picture(pose()));
  link.download = [who, family, crop, act, Math.round(age) + 'ms', isOn('ink') && !working() ? 'line' : 'color'].join('-') + '.svg';
  link.click();
};
$('handoff').onclick = () => {
  reviewRate = $('rate').value;
  $('rate').value = '1';
  leaving = true;
  document.body.classList.add('handoff');
  $('exit').hidden = false;
  $('exit').focus();
  rewind();
};
$('exit').onclick = () => { cancelHandoff(); play(false); $('handoff').focus(); };
$('listen-again').onclick = $('replay').onclick = rewind;
$('play').onclick = switchPlay;
time.oninput = () => seek(Number(time.value));
// Write once at the end of a drag, never on every animation frame.
time.onchange = updateUrl;
$('prev').onclick = () => { seek(age - 1000 / 60); updateUrl(); };
$('next').onclick = () => { seek(age + 1000 / 60); updateUrl(); };
document.addEventListener('keydown', event => {
  if (closeToast) return;
  if (event.key === 'Escape' && leaving) return $('exit').click();
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,select,textarea,a') || gallery || $('play').disabled) return;
  if (event.key === ' ' && !event.target.closest('button')) switchPlay();
  else if (event.key === 'ArrowLeft') $('prev').click();
  else if (event.key === 'ArrowRight') $('next').click();
  else if (event.key.toLowerCase() === 'r') rewind();
  else return;
  event.preventDefault();
});
document.addEventListener('visibilitychange', () => play(playing));
window.addEventListener('pagehide', () => { closeToast?.(); cancelAnimationFrame(raf); cancelHandoff(); });
window.addEventListener('pageshow', event => { if (event.persisted) { paint(); play(playing); } });
const frame = qs.get('ms');
const paused = frame?.trim() && Number.isFinite(Number(frame));
if (paused) age = Math.max(0, Number(frame));
paint();
// A Workshop-only launch link is interruptible. updateUrl removes the launch
// flag before leaving, so Back returns to the booth without starting it again.
if (act === 'broadcast' && qs.get('launch') === '1') $('handoff').click();
else play(!paused && !gallery && crop === 'full');
