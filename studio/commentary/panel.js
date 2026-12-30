import './panel.css';
import { viewportProfiles } from '../../scripts/viewport-profiles.mjs';
import { bannerOf, greet, limits, momentAt, moods, planBreak, problems, turnTime } from '../../src/official/watch/booth/commentary.ts';
import { makeBooth } from '../../src/official/watch/booth/scene.ts';
import { catalog, rotation } from '../../src/watch/catalog.ts';
import { misfits } from './fit.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const press = (nodes, on) => { for (const node of nodes) node.setAttribute('aria-pressed', String(on(node))); };
const WELCOME = 'welcome', titles = { [WELCOME]: 'The welcome', ...Object.fromEntries(catalog.map(item => [item.id, item.title])) }, ids = catalog.map(item => item.id);
/** Every break as a viewer meets it, until the Tour comes round to the first demonstration again. */
const breaks = [WELCOME, ...rotation.slice(1), rotation[0]];
const others = ids.filter(id => !rotation.includes(id));
const names = { steph: 'Steph', carl: 'Carl' }, feelings = { dry: 'Dry', cheer: 'Cheer', protest: 'Protest', skeptical: 'Skeptical', sly: 'Sly', hopeful: 'Hopeful', down: 'Looks down', startled: 'Startled', asleep: 'Asleep' };
/** When a pair of reactions changes, as a share of the turn. */
const changes = [[.25, 'early'], [.5, 'halfway'], [.75, 'late']];
const seconds = ms => (ms / 1000).toFixed(1) + ' s';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ── What is being written ──
const DRAFT = 'tuno.commentary.draft';
let all, saved, version, older = false;
let id = rotation[0], take = 0, part = 'before';
/** What to try it with. A demonstration that anyone may shuffle has no fixed neighbors, so these start as the Tour's. */
let last = '', next = '';
const current = () => id === WELCOME ? { before: all[WELCOME] } : all[id].takes[take];
const beside = (from, by) => rotation.includes(from) ? rotation[(rotation.indexOf(from) + by + rotation.length) % rotation.length] : rotation[0];
const takeOf = other => all[other].takes[take % all[other].takes.length];

async function load({ draft = true } = {}) {
  const response = await fetch('/commentary.json');
  version = response.headers.get('etag');
  all = await response.json();
  saved = JSON.stringify(all);
  const kept = draft && JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
  if (kept && JSON.stringify(kept.all) !== saved) { all = kept.all; version = kept.version; }
  // A draft from before there was a welcome, or from when they shared one mood.
  all = { [WELCOME]: JSON.parse(saved)[WELCOME], ...all };
  for (const talk of Object.values(all).flatMap(({ takes, turns }) => takes ? takes.flatMap(item => [item.before, item.after ?? { turns: [] }]) : { turns })) for (const turn of talk.turns) {
    if (turn.mood) turn.steph = turn.carl = turn.then ? [turn.mood, turn.then] : turn.mood;
    delete turn.mood; delete turn.then;
  }
  older = Boolean(kept) && version !== response.headers.get('etag') && JSON.stringify(all) !== saved;
  take = Math.max(0, Math.min(take, (all[id].takes?.length ?? 1) - 1));
}
function changed({ structure = false } = {}) {
  const now = JSON.stringify(all);
  try { if (now === saved) localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, JSON.stringify({ all, version })); } catch { /* A full or closed store only costs the draft. */ }
  if (structure) drawEditor();
  drawState();
  replan();
}
function drawState(note) {
  const found = problems(all, ids), dirty = JSON.stringify(all) !== saved;
  $('save').disabled = !dirty || found.length > 0;
  $('revert').disabled = !dirty;
  $('state').textContent = note ?? (found.length ? found[0] : dirty ? older ? 'These are your unsaved changes. The file has changed since then: undo them to see it.' : 'Not saved yet. This browser keeps your changes.' : 'Saved');
  $('state').classList.toggle('bad', found.length > 0);
  for (const node of document.querySelectorAll('#list button')) node.classList.toggle('bad', found.some(item => item.startsWith(node.dataset.id + ':') || item.startsWith(node.dataset.id + ',')));
}
async function save(over = false) {
  if ($('save').disabled && !over) return;
  const sent = JSON.stringify(all);
  $('state').textContent = 'Saving…';
  try {
    const response = await fetch('/commentary.json', { method: 'PUT', body: sent, headers: { 'content-type': 'application/json', 'if-match': version } });
    if (response.status === 409) {
      const fresh = await fetch('/commentary.json');
      await fresh.text();
      if (!confirm('The file has changed since you opened it, maybe from another tab or in the code.\n\nOK replaces it with your version. Cancel keeps both: yours stays in this browser.')) return drawState('Not saved. The file has changed since you opened it.');
      version = fresh.headers.get('etag');
      return save(true);
    }
    if (!response.ok) return drawState('Not saved: ' + (await response.json()).error);
    version = response.headers.get('etag');
    // Someone may have gone on typing in the meantime.
    saved = sent;
    changed();
  } catch { drawState('Not saved: the editor’s server is not answering. This browser keeps your changes.'); }
}

// ── The lines ──
const button = (label, name, act, props = {}) => el('button', { type: 'button', textContent: label, ariaLabel: name, title: name, onclick: act, ...props });
function choice(name, options, value, act) {
  const node = el('select', { ariaLabel: name, onchange: () => act(node.value || undefined) }, ...options.map(([key, label]) => el('option', { value: key, textContent: label })));
  node.value = value ?? '';
  return node;
}
let dragged;
function row(talk, turn, index) {
  const where = talk.part, turns = talk.turns, count = el('small', { className: 'count' }), time = el('output');
  const measure = () => {
    count.textContent = turn.says === undefined ? '' : `${turn.says.length}/${limits.line}`;
    count.classList.toggle('bad', (turn.says?.length ?? 0) > limits.line);
    time.textContent = seconds(turnTime(turn, talk.pace));
    extra.textContent = `${(turn.extra ?? 0) < 0 ? '−' : '+'}${Math.abs(turn.extra ?? 0)} s`;
  };
  const extra = el('b', { title: 'Extra seconds on top of reading time' });
  const more = by => { turn.extra = Math.min(limits.extra[1], Math.max(limits.extra[0], (turn.extra ?? 0) + by)) || undefined; measure(); changed(); };
  const move = by => {
    const to = index + by;
    if (to < 0 || to >= turns.length) return;
    turns.splice(to, 0, ...turns.splice(index, 1));
    changed({ structure: true });
    $('editor').querySelector(`[data-part=${where}] li:nth-child(${to + 1}) .grip`).focus();
  };
  const text = turn.says === undefined ? el('em', { textContent: 'A look, without words' }) : el('input', {
    type: 'text', value: turn.says, ariaLabel: `${names[turn.who]}’s line`, spellcheck: true, placeholder: 'Say something',
    oninput() { turn.says = text.value; measure(); changed(); },
  });
  const grip = button('⠿', 'Drag to move, or use the arrow keys', undefined, { className: 'grip', draggable: true });
  grip.onkeydown = event => { const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (by) { event.preventDefault(); move(by); } };
  grip.ondragstart = event => { dragged = { turns, turn }; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', turn.says ?? ''); event.dataTransfer.setDragImage(node, 10, 20); };
  // Each has a reaction of their own, or two with a change on the way.
  const reaction = who => {
    const [first, second] = [turn[who] ?? []].flat(), set = (...list) => { turn[who] = list[1] ? list : list[0]; if (![turn.steph, turn.carl].some(Array.isArray)) delete turn.when; changed({ structure: true }); };
    const called = moods.map(item => [item, feelings[item]]);
    return el('span', { className: 'reaction ' + who }, el('b', { textContent: names[who] }),
      choice(`${names[who]}’s reaction`, [['', 'as usual'], ...called], first, value => set(value, value && value !== second ? second : undefined)),
      ...first ? [choice(`${names[who]}’s reaction after that`, [['', 'throughout'], ...called.filter(([item]) => item !== first).map(([item, label]) => [item, 'then ' + label.toLowerCase()])], second, value => set(first, value))] : []);
  };
  const when = turn.when ?? .5, timing = changes.some(([value]) => value === when) ? changes : [...changes, [when, `at ${Math.round(when * 100)}%`]].sort(([a], [b]) => a - b);
  const node = el('li', { className: turn.who },
    grip,
    button(names[turn.who], `${names[turn.who]} says this. Press for ${turn.who === 'steph' ? 'Carl' : 'Steph'}`, () => { Object.assign(turn, { who: turn.who === 'steph' ? 'carl' : 'steph', steph: turn.carl, carl: turn.steph }); changed({ structure: true }); }, { className: 'who' }),
    el('div', { className: 'words' }, text, count),
    el('div', { className: 'how' }, reaction('steph'), reaction('carl'),
      ...[turn.steph, turn.carl].some(Array.isArray) ? [choice('When it changes', timing.map(([value, label]) => [String(value), label]), String(when), value => { turn.when = Number(value) === .5 ? undefined : Number(value); changed(); })] : []),
    el('div', { className: 'how' },
      el('span', { className: 'stepper' }, button('−', 'A quarter second less', () => more(-.25)), extra, button('+', 'A quarter second more', () => more(.25))), time,
      button('▶', 'Play from here', () => { show(where); seek(plan.cues.find(cue => cue.turn === turn).from); play(true); }),
      button('✕', 'Remove this turn', () => { turns.splice(index, 1); changed({ structure: true }); })));
  node.addEventListener('focusin', () => show(where));
  node.ondragover = event => { if (dragged) { event.preventDefault(); node.classList.add('over'); } };
  node.ondragleave = () => node.classList.remove('over');
  node.ondrop = event => {
    event.preventDefault();
    if (!dragged || dragged.turn === turn) return node.classList.remove('over');
    dragged.turns.splice(dragged.turns.indexOf(dragged.turn), 1);
    turns.splice(index, 0, dragged.turn);
    dragged = undefined;
    changed({ structure: true });
  };
  measure();
  return node;
}
addEventListener('dragend', () => { dragged = undefined; document.querySelector('.over')?.classList.remove('over'); });
function conversation(where, heading, hint) {
  const talk = current()[where] ?? { turns: [] };
  const add = turn => { talk.turns.push(turn); current()[where] = talk; changed({ structure: true }); show(where); };
  const who = () => talk.turns.at(-1)?.who === 'steph' ? 'carl' : 'steph';
  // The rows need to know which break they belong to. That stays out of the file.
  const view = { get turns() { return talk.turns; }, get pace() { return talk.pace; }, part: where };
  const list = el('ol', {}, ...talk.turns.map((turn, index) => row(view, turn, index)));
  const percent = el('output', { textContent: Math.round((talk.pace ?? 1) * 100) + '%' });
  const pace = el('input', { type: 'range', min: limits.pace[0], max: limits.pace[1], step: .05, value: talk.pace ?? 1, ariaLabel: `Pace, ${heading.toLowerCase()}`,
    oninput() { talk.pace = Number(pace.value) === 1 ? undefined : Number(pace.value); percent.textContent = Math.round(pace.value * 100) + '%'; changed();
      [...list.children].forEach((node, index) => { node.querySelector('output').textContent = seconds(turnTime(talk.turns[index], talk.pace)); }); } });
  const section = el('section', { className: 'talk' },
    el('header', {}, el('h3', { textContent: heading }), el('label', { className: 'pace' }, 'Slower', pace, 'Faster', percent)),
    ...talk.turns.length ? [list] : [el('p', { className: 'hint', textContent: hint })],
    el('div', { className: 'row' }, button('+ Line', id === WELCOME ? 'Add a line' : `Add a line ${where} it`, () => { add({ who: who(), says: '' }); $('editor').querySelector(`[data-part=${where}] li:last-child input`).focus(); }),
      button('+ Look', id === WELCOME ? 'Add a look without words' : `Add a look without words ${where} it`, () => add({ who: 'carl', carl: 'dry' }))));
  section.dataset.part = where;
  return section;
}
/** One text of the banner, with what is left of its room. */
function banner(entry, name, heading, most, onfocus, usual) {
  const count = el('small', { className: 'count' });
  const measure = () => { const { length } = entry[name] ?? ''; count.textContent = `${length}/${most}`; count.classList.toggle('bad', length > most); };
  const text = el('textarea', { value: entry[name] ?? '', placeholder: usual ?? '', rows: most > 40 ? 2 : 1, ariaLabel: heading, spellcheck: true, onfocus,
    // What is usual stays out of the file.
    oninput() { if (usual && [usual, ''].includes(text.value.trim())) delete entry[name]; else entry[name] = text.value; measure(); changed(); } });
  measure();
  return [el('header', {}, el('h3', { textContent: heading }), count), text];
}
function drawEditor() {
  const entry = all[id];
  if (id === WELCOME) {
    const free = () => { if (isLocked) { isLocked = false; replan(true); } }, locked = () => { if (!isLocked) { isLocked = true; replan(true); } };
    $('editor').replaceChildren(
      el('h2', { textContent: titles[id] }),
      el('p', { className: 'hint', textContent: `Once, when someone opens Watch. ${limits.welcome} turns at most, and then the first demonstration’s introduction.` }),
      conversation('before', 'What they say', 'They need at least one line.'),
      el('section', { className: 'talk' }, ...banner(entry, 'title', 'Title on the banner', limits.title), ...banner(entry, 'about', 'On the banner', limits.about, free),
        ...banner(entry, 'locked', 'On the banner when the controls are locked', limits.about, locked)));
    return;
  }
  $('editor').replaceChildren(
    el('h2', { textContent: titles[id] }),
    el('div', { className: 'row' },
      el('div', { className: 'seg', role: 'group', ariaLabel: 'Take' }, ...entry.takes.map((_, index) => button(`Take ${index + 1}`, `Take ${index + 1}`, () => { take = index; drawEditor(); replan(true); }, { ariaPressed: String(index === take) }))),
      button('+ Take', 'Add a take', () => { entry.takes.push({ before: { turns: [{ who: 'steph', says: '' }] } }); take = entry.takes.length - 1; changed({ structure: true }); }),
      ...entry.takes.length > 1 ? [button('Remove take', `Remove take ${take + 1}`, () => { entry.takes.splice(take, 1); take = Math.min(take, entry.takes.length - 1); changed({ structure: true }); })] : []),
    conversation('before', 'Before it plays', 'They need at least one line to introduce it.'),
    el('section', { className: 'talk' }, ...banner(entry, 'about', 'On the banner', limits.about, () => show('before')), ...banner(entry, 'label', 'Small label, if not “Up next”', limits.label, () => show('before'), 'Up next')),
    conversation('after', 'After it plays', 'Nothing yet. The break then starts with the next introduction.'));
}
function drawList() {
  const items = list => el('ol', {}, ...list.map(item => { const node = button(titles[item], titles[item], () => choose(item)); node.dataset.id = item; return el('li', {}, node); }));
  $('list').replaceChildren(el('h2', { textContent: 'When Watch opens' }), items([WELCOME]), el('h2', { textContent: 'The Tour' }), items(rotation), el('h2', { textContent: 'Only in Explore' }), items(others));
}
function choose(item, { keep = false } = {}) {
  id = item;
  if (!keep) take = 0;
  take = Math.min(take, (all[id].takes?.length ?? 1) - 1);
  isLocked = false;
  if (id === WELCOME) part = 'before';
  last = beside(id, -1); next = beside(id, 1);
  press(document.querySelectorAll('#list button'), node => node.dataset.id === id);
  $('problems').replaceChildren();
  drawEditor();
  replan(true);
}

// ── The booth ──
const sizes = [['Projector', 1920, 1080], ['Laptop', 1366, 768], ['Chromebook', 1366, 650], ['Phone', 390, 844], ['Small phone', 320, 568]];
let size = sizes[1], family = 'storybook', plan, time = 0, isLocked = false, playing = false, frame = 0, then = 0, touring = false;
const booth = makeBooth(), probe = makeBooth(), bench = el('div', { id: 'bench', ariaHidden: 'true', inert: true }, probe.node);
$('screen').append(booth.node);
document.body.append(bench);

function show(where) { if (where !== part && id !== WELCOME) { part = where; replan(true); } }
function replan(restart = false) {
  const hello = id === WELCOME, into = part === 'before' && !hello ? id : next, from = hello ? '' : part === 'before' ? last : id, before = into === id ? current().before : takeOf(into).before;
  const after = !from ? undefined : from === id ? current().after : takeOf(from).after;
  plan = planBreak(after, before, bannerOf(titles[into], all[into]), hello ? greet(all[WELCOME], isLocked) : undefined);
  if (restart) { time = 0; if (!touring) play(false); }
  time = Math.min(time, plan.length);
  press($('parts').children, node => node.dataset.part === part);
  $('parts').hidden = hello;
  const ahead = hello || part === 'after';
  $('neighbor-label').textContent = ahead ? 'and then' : 'after';
  $('neighbor').replaceChildren(...ahead ? [] : [el('option', { value: '', textContent: 'nothing' })], ...ids.map(item => el('option', { value: item, textContent: titles[item] })));
  $('neighbor').value = ahead ? next : last;
  $('time').max = String(plan.length);
  $('track').replaceChildren(...plan.cues.map(({ turn, from: start, to }) => {
    const node = el('i', { className: turn.who + turnIn(turn) });
    node.style.left = 100 * start / plan.length + '%'; node.style.width = 100 * (to - start) / plan.length + '%';
    return node;
  }));
  draw();
  clearTimeout(checking);
  checking = setTimeout(check, 250);
}
/** Turns that belong to the neighbor are paler: they are only there to try the break. */
const turnIn = turn => current().before.turns.includes(turn) || current().after?.turns.includes(turn) ? '' : ' guest';
let checking = 0;
/** Tries this demonstration's words at every size that tUno is checked at. */
function check() {
  const lines = { steph: [], carl: [] }, found = new Map();
  const { takes = [{ before: all[id] }], ...entry } = all[id];
  const banners = id === WELCOME ? [false, true].map(value => greet(entry, value).banner) : [bannerOf(titles[id], entry)];
  for (const { before, after } of takes) for (const { who, says } of [...before.turns, ...after?.turns ?? []]) if (says) lines[who].push(says);
  for (const { id: name, viewport } of viewportProfiles) {
    bench.style.width = viewport.width + 'px'; bench.style.height = viewport.height + 'px';
    probe.draw({ speaker: 'steph', voice: 'none', line: 'x', banner: banners[0], done: false }, 0, { still: true });
    for (const { words, why } of misfits(probe.node, { ...lines, banners })) found.set(words + why, [...found.get(words + why) ?? [`“${words}” ${why} at`], `${viewport.width}×${viewport.height}`]);
    probe.draw({ speaker: 'none', voice: 'none', line: '', done: false }, 0, { still: true });
  }
  $('problems').replaceChildren(...[...found.values()].map(([what, ...where]) => el('li', { textContent: `${what} ${where.join(', ')}` })));
}
function draw() {
  booth.draw(momentAt(plan, time), time, { family, still: calm.matches });
  $('time').value = String(time);
  $('time').setAttribute('aria-valuetext', seconds(time));
  $('clock').textContent = `${seconds(time)} of ${seconds(plan.length)}`;
}
function seek(at) { time = Math.min(plan.length, Math.max(0, at)); draw(); }
function play(on) {
  if (on && time >= plan.length) time = 0;
  playing = on;
  if (!on) touring = false;
  cancelAnimationFrame(frame);
  $('play').textContent = on ? 'Pause' : 'Play';
  $('tour').setAttribute('aria-pressed', String(touring));
  if (on) { then = performance.now(); frame = requestAnimationFrame(tick); }
}
function tick(now) {
  seek(time + Math.min(250, now - then));
  then = now;
  if (time < plan.length) { frame = requestAnimationFrame(tick); return; }
  const to = breaks[breaks.indexOf(id) + 1];
  if (!touring || !to) return play(false);
  part = 'before';
  choose(to, { keep: true });
  frame = requestAnimationFrame(tick);
}
function fit() {
  const [, width, height] = size, room = $('room'), scale = Math.min(room.clientWidth / width, innerHeight * .56 / height);
  Object.assign($('screen').style, { width: width + 'px', height: height + 'px', transform: `scale(${scale})` });
  room.style.height = height * scale + 'px';
  $('screen').style.left = (room.clientWidth - width * scale) / 2 + 'px';
}

// ── Controls ──
$('sizes').append(...sizes.map(item => button(item[0], `${item[0]}, ${item[1]} by ${item[2]}`, () => { size = item; press($('sizes').children, node => node.textContent === item[0]); fit(); }, { ariaPressed: String(item === size) })));
for (const node of $('styles').children) node.onclick = () => { family = node.dataset.family; press($('styles').children, item => item === node); draw(); };
press($('styles').children, node => node.dataset.family === family);
for (const node of $('parts').children) node.onclick = () => show(node.dataset.part);
$('neighbor').onchange = () => { if (part === 'before' && id !== WELCOME) last = $('neighbor').value; else next = $('neighbor').value; replan(true); };
$('time').oninput = () => { play(false); seek(Number($('time').value)); };
$('play').onclick = () => play(!playing);
$('tour').onclick = () => { if (touring) return play(false); part = 'before'; choose(breaks[0], { keep: true }); touring = true; play(true); };
$('save').onclick = () => save();
$('revert').onclick = async () => { if (!confirm('Go back to the saved file? Your unsaved changes will be lost.')) return; localStorage.removeItem(DRAFT); await load({ draft: false }); choose(id); drawState(); };
addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 's') { event.preventDefault(); void save(); } });
new ResizeObserver(fit).observe($('room'));
addEventListener('resize', fit);

try {
  // Words are measured, so their font has to be there.
  await Promise.all(['600', '900', '1000'].map(weight => document.fonts.load(weight + ' 16px Nunito')));
  await load();
  drawList();
  choose(id);
  drawState();
  fit();
} catch { $('state').textContent = 'The commentary could not be opened. Is the editor’s server still running?'; }
