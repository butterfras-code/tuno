// Serializable Durable Object state. Commands receive the authenticated actor
// and server time. Client clocks are for presentation only.
import { validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { selectedPitches } from '../src/apps/tunotes/domain/presets.ts';
import { keyAccidental, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { degrees, movableReady, syllables } from '../src/apps/tunotes/domain/solfege.ts';
import { acceptsNote } from '../src/apps/tunotes/domain/fingering.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { placeReturn, ranking, teamCount } from '../src/shared/classroom/survival.ts';

function check(ok) {
  if (!ok) throw Error('Invalid relay command');
}
export function newRelay() {
  return {
    phase: 'ready',
    ranges: {},
    players: {},
    teams: [],
    turn: 0,
    bpm: 60,
    cycle: 1,
    cap: 3,
    opens: 0,
    stop: 0,
    wake: null,
  };
}
function material(range) {
  const preset = resolveSharedPreset(range.source, true);
  return { ...preset, pool: selectedPitches(preset, range.notes) };
}
function draw(r, name, review = false) {
  const p = r.players[name],
    pool = material(r.ranges[name]).pool;
  const i = review ? p.reviews.findIndex((x) => x.due <= p.progress) : -1;
  p.note = i < 0 ? pool[Math.floor(Math.random() * pool.length)] : p.reviews.splice(i, 1)[0].note;
  p.prompt++;
}
// `held` names students whose page cannot show the relay yet, for example while it updates. It comes with each
// call and is never stored. Their turn passes to a teammate. It costs no miss, no return and no point for the team.
const playable = (held) => (name) => !held?.has(name);
function alive(r, t) {
  return t.members.some((n) => r.players[n].status !== 'out');
}
function side(r, t, held) {
  const free = (n) => n !== t.active && playable(held)(n);
  const next =
    t.queue.slice(t.active ? 1 : 0).find(free) ??
    t.live.find(free) ??
    (!t.live.length ? t.pending.find(free) : undefined);
  // A recovering student who cannot practice right now is not counted as missing.
  const excused = held?.size ? t.members.filter((n) => held.has(n) && r.players[n].status === 'recovering').length : 0;
  return {
    id: t.id,
    size: t.size,
    points: t.points,
    eligible: t.live.length + t.pending.length + excused,
    alive: !!alive(r, t),
    active: t.active,
    next: r.phase === 'playing' && r.wake + 240000 / Math.min(180, r.bpm + 5) <= r.stop ? next : undefined,
  };
}
function finish(r, reason, winners) {
  r.phase = 'over';
  r.reason = reason;
  r.winners = winners;
  r.wake = null;
  for (const t of r.teams) t.active = undefined;
}
function decide(r) {
  const left = r.teams.filter((t) => alive(r, t));
  if (left.length > 1) return false;
  finish(
    r,
    left.length ? 'Last team standing' : 'Shared final exit',
    (left.length ? left : r.teams.filter((t) => t.last === r.turn)).map((t) => t.id),
  );
  return true;
}
function bell(r, held) {
  const order = r.teams.map((t) => side(r, t, held)).sort(ranking);
  const winners = order.filter((t) => ranking(t, order[0]) === 0);
  finish(
    r,
    winners.length > 1
      ? 'Tied on missing players and points'
      : order[0].size - order[0].eligible === order[1].size - order[1].eligible
        ? 'Points broke the tie'
        : 'Fewest players missing',
    winners.map((t) => t.id),
  );
}
/** Held students keep their place in line. The next one who can play goes first, as `side` announced: a teammate of
 * the student who just played, if there is one. */
function forward(t, held, played) {
  if (held?.size && t.queue.length && !t.queue.some(playable(held))) {
    // Only held students are left in this lap, so the team starts its next one without them.
    t.lap = true;
    t.queue = [...t.live];
  }
  const can = playable(held),
    other = held?.size ? t.queue.findIndex((n) => can(n) && n !== played) : 0,
    turn = other < 0 ? t.queue.findIndex(can) : other;
  if (turn > 0) t.queue.unshift(...t.queue.splice(turn, 1));
  return turn >= 0;
}
function open(r, at, held) {
  r.opens = at;
  r.turn++;
  r.wake = at + 240000 / r.bpm;
  for (const t of r.teams) {
    t.active = forward(t, held) ? t.queue[0] : undefined;
    if (!t.active) continue;
    const p = r.players[t.active];
    p.before = p.status;
    if (p.status === 'returning') p.returns++;
    p.status = 'playing';
    p.feedback = '';
    p.qualified = undefined;
    draw(r, t.active);
  }
}
function miss(r, name, reason, now) {
  const p = r.players[name],
    t = r.teams[p.team];
  t.live = t.live.filter((n) => n !== name);
  p.feedback = reason + ' · ' + spelling(p.note);
  p.last = now;
  p.note = undefined;
  p.progress = 0;
  p.errors = 0;
  p.reviews = [];
  p.missed = false;
  p.status = p.returns < r.cap ? 'recovering' : 'out';
  if (p.status === 'recovering') draw(r, name, true);
}
/** The page went away in the middle of its turn. Put the student back as if the turn had not begun. */
function excuse(r, t) {
  const p = r.players[t.active];
  if (p.before === 'returning') p.returns--;
  p.status = p.before;
  p.note = undefined;
  t.active = undefined;
}
function handoff(r, at, held) {
  for (const t of r.teams) {
    const played = t.active;
    if (t.active && held?.has(t.active) && r.players[t.active].status === 'playing') excuse(r, t);
    if (t.active) {
      const p = r.players[t.active];
      if (p.status === 'playing') miss(r, t.active, 'Time expired', at);
      t.queue.shift();
      t.active = undefined;
      if (!t.queue.length) {
        t.lap = true;
        t.queue = [...t.live];
      }
    }
    forward(t, held, played);
    while (t.pending.length) {
      const name = t.pending[0],
        p = r.players[name];
      if (!t.queue.some(playable(held)) && at - p.qualified < 60000 / r.bpm) break;
      t.pending.shift();
      t.live.push(name);
      p.status = 'returning';
      placeReturn(
        t.queue,
        name,
        'Alternate',
        Math.floor(((r.stop - at + 1e-6) * r.bpm) / 240000),
        (n) => r.players[n].status === 'returning',
      );
    }
    if (!alive(r, t)) t.last ??= r.turn;
  }
  if (decide(r)) return;
  const moving = r.teams.filter((t) => t.live.some(playable(held)));
  if (moving.length && moving.every((t) => t.lap)) {
    r.bpm = Math.min(180, r.bpm + 5);
    r.cycle++;
    for (const t of moving) t.lap = false;
  }
  if (at >= r.stop - 1e-6) return bell(r, held);
  if (at + 240000 / r.bpm > r.stop + 1e-6) {
    r.wake = r.stop;
    r.opens = 0;
    return;
  }
  open(r, at, held);
}
export function relayTimeout(s, held, now) {
  const r = s.relay;
  if (s.paused || !r?.teams || !r.wake || r.wake > now) return false;
  while (r.wake && r.wake <= now) handoff(r, r.wake, held);
  return true;
}
export function resumeRelay(r, now, pausedAt) {
  if (!r?.teams || !r.wake) return;
  const delta = now - pausedAt;
  for (const k of ['opens', 'wake', 'stop']) if (r[k]) r[k] += delta;
  for (const p of Object.values(r.players)) {
    p.last += delta;
    if (p.qualified) p.qualified += delta;
  }
}
export function leaveRelay(s, name, online, now = Date.now()) {
  const r = s.relay;
  if (!r?.teams) return;
  delete r.ranges[name];
  const p = r.players[name];
  if (!p) return;
  const t = r.teams[p.team];
  for (const k of ['members', 'queue', 'live', 'pending']) t[k] = t[k].filter((n) => n !== name);
  delete r.players[name];
  if (r.phase !== 'playing') return;
  if (t.active === name) {
    t.active = undefined;
    if (!t.queue.length) {
      t.lap = true;
      t.queue = [...t.live];
    }
  }
  // A departure can never claim a shared final exit at the next boundary.
  if (!alive(r, t)) t.last = -1;
  decide(r);
}
export function relayCommand(s, actor, cmd, online, now = Date.now(), random = Math.random, held = undefined) {
  const r = s.relay,
    name = actor.name;
  check(r?.teams && !s.paused);
  if (cmd.action === 'relayReady') {
    check(actor.role === 'student' && r.phase === 'ready' && !r.ranges[name]);
    r.ranges[name] = s.rangePolicy === 'personal' ? validateGameNotes(cmd.range) : s.settings.seats[0];
    return;
  }
  if (cmd.action === 'relayStart') {
    check(actor.role === 'teacher' && r.phase === 'ready' && [0, 1, 2, 3].includes(cmd.cap));
    const names = Object.keys(r.ranges).filter((n) => online.has(n));
    check(names.length >= 2);
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    r.cap = cmd.cap;
    r.phase = 'playing';
    r.stop = now + 300000;
    r.teams = Array.from({ length: teamCount(names.length) }, (_, id) => ({
      id,
      points: 0,
      size: 0,
      members: [],
      queue: [],
      live: [],
      pending: [],
    }));
    names.forEach((n, i) => {
      const t = r.teams[i % r.teams.length];
      t.members.push(n);
      t.queue.push(n);
      t.live.push(n);
      t.size++;
      r.players[n] = {
        team: t.id,
        status: 'waiting',
        points: 0,
        returns: 0,
        progress: 0,
        errors: 0,
        prompt: 0,
        last: now,
      };
    });
    open(r, now + 1000, held);
    return;
  }
  const p = r.players[name];
  check(actor.role === 'student' && p && r.phase === 'playing' && now < r.stop && now < r.wake);
  const t = r.teams[p.team];
  if (cmd.action === 'relayAnswer') {
    check(
      cmd.turn === r.turn &&
        p.status === 'playing' &&
        name === t.active &&
        now >= r.opens &&
        typeof cmd.answer === 'string' &&
        /^[A-G][♯♭]?$/.test(cmd.answer),
    );
    if (cmd.answer === spelling(p.note)) {
      p.status = 'waiting';
      p.note = undefined;
      p.last = now;
      p.points++;
      t.points++;
      p.feedback = 'Correct! +1 point';
    } else miss(r, name, 'Wrong note', now);
  } else {
    check(cmd.action === 'relayPractice' && p.status === 'recovering' && cmd.prompt === p.prompt);
    const a = cmd.answer,
      range = material(r.ranges[name]);
    check(a && typeof a === 'object' && JSON.stringify(a).length < 512);
    if (a.kind === 'solfege') {
      const tonic = range.key.tonic;
      if (a.doAccidental === undefined)
        check(degrees.includes(a.syllable) && (a.doLetter === 'C' || a.doLetter === tonic.letter && range.pool.every(p => p.accidental === keyAccidental(p.letter,range.key))));
      else check(movableReady(range) && a.doLetter === tonic.letter && a.doAccidental === tonic.accidental && syllables.includes(a.syllable));
    }
    else if (a.kind === 'fingering') {
      const input = inputInstruments.find(
        (x) =>
          x.instrument &&
          x.instrument === (a.instrument ?? range.instrument) &&
          !instrumentAvailability(x, range).disabled,
      );
      check(input && typeof a.code === 'string');
    } else if (a.kind === 'keyboard') check(Number.isInteger(a.note));
    else
      check(
        !('kind' in a) &&
          typeof a.letter === 'string' &&
          /^[A-G]$/.test(a.letter) &&
          [-1, 0, 1].includes(a.accidental),
      );
    p.last = now;
    if (!acceptsNote(p.note, a, range.instrument)) {
      p.errors++;
      p.missed = true;
      p.feedback = 'Try ' + spelling(p.note) + ' again';
      p.prompt++;
    } else {
      p.progress++;
      p.feedback = 'Correct!';
      if (p.missed) p.reviews.push({ note: p.note, due: p.progress + 3 });
      p.missed = false;
      if (p.progress === 5) {
        p.status = 'earned';
        p.qualified = now;
        p.note = undefined;
        t.pending.push(name);
      } else draw(r, name, true);
    }
  }
}
export function relayView(r, actor, held) {
  if (!r.teams)
    return { ...newRelay(), phase: 'over', ready: [], leaders: [], sides: [], reason: 'Start a new round' };
  const sides = r.teams.map((t) => side(r, t, held)),
    first = sides.filter((t) => t.alive).sort(ranking)[0];
  const view = {
    phase: r.phase,
    turn: r.turn,
    opens: r.opens,
    stop: r.stop,
    bpm: r.bpm,
    cycle: r.cycle,
    cap: r.cap,
    sides,
    leaders: r.winners ?? sides.filter((t) => t.alive && ranking(t, first) === 0).map((t) => t.id),
    reason: r.reason,
    ready: [],
  };
  const summary = (p) => ({
    team: p.team,
    status: p.status,
    points: p.points,
    returns: p.returns,
    progress: p.progress,
    errors: p.errors,
    last: p.last,
    prompt: p.prompt,
    qualified: p.qualified,
    feedback: p.feedback,
  });
  if (actor.role === 'teacher') {
    view.ready = Object.keys(r.ranges);
    view.roster = Object.fromEntries(Object.entries(r.players).map(([n, p]) => [n, summary(p)]));
  } else if (actor.role === 'student') {
    const n = actor.name,
      p = r.players[n];
    view.range = r.ranges[n];
    if (p) {
      view.self = summary(p);
      const t = r.teams[p.team];
      view.self.distance = t.queue.indexOf(n);
      if (r.phase === 'playing') view.note = p.note;
    }
  }
  return view;
}
