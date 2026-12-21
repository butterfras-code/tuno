// Serializable Durable Object state. Commands receive the authenticated actor
// and server time. Client clocks are for presentation only.
import { validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { selectedPitches } from '../src/apps/tunotes/domain/presets.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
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
function alive(r, t) {
  return t.members.some((n) => r.players[n].status !== 'out');
}
function side(r, t) {
  const next =
    t.queue[t.active ? 1 : 0] ??
    (t.live[0] !== t.active ? t.live[0] : t.live[1]) ??
    (!t.live.length ? t.pending[0] : undefined);
  return {
    id: t.id,
    size: t.size,
    points: t.points,
    eligible: t.live.length + t.pending.length,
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
function bell(r) {
  const order = r.teams.map((t) => side(r, t)).sort(ranking);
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
function open(r, at) {
  r.opens = at;
  r.turn++;
  r.wake = at + 240000 / r.bpm;
  for (const t of r.teams) {
    t.active = t.queue[0];
    if (!t.active) continue;
    const p = r.players[t.active];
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
function handoff(r, at) {
  for (const t of r.teams) {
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
    while (t.pending.length) {
      const name = t.pending[0],
        p = r.players[name];
      if (!t.queue.length && at - p.qualified < 60000 / r.bpm) break;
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
  const moving = r.teams.filter((t) => t.live.length);
  if (moving.length && moving.every((t) => t.lap)) {
    r.bpm = Math.min(180, r.bpm + 5);
    r.cycle++;
    for (const t of moving) t.lap = false;
  }
  if (at >= r.stop - 1e-6) return bell(r);
  if (at + 240000 / r.bpm > r.stop + 1e-6) {
    r.wake = r.stop;
    r.opens = 0;
    return;
  }
  open(r, at);
}
export function relayTimeout(s, online, now) {
  const r = s.relay;
  if (s.paused || !r?.teams || !r.wake || r.wake > now) return false;
  while (r.wake && r.wake <= now) handoff(r, r.wake);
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
export function relayCommand(s, actor, cmd, online, now = Date.now(), random = Math.random) {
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
    open(r, now + 1000);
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
    if (a.kind === 'solfege') check(['C', range.key.tonic.letter].includes(a.doLetter));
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
export function relayView(r, actor) {
  if (!r.teams)
    return { ...newRelay(), phase: 'over', ready: [], leaders: [], sides: [], reason: 'Start a new round' };
  const sides = r.teams.map((t) => side(r, t)),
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
