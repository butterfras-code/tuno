import { validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { relayPresetRules } from '../src/apps/tunotes/engine/hot-dog.ts';
import { clefForPitch, selectedPitches } from '../src/apps/tunotes/domain/presets.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';

const allowance = 350;
const check = value => { if (!value) throw Error('Invalid relay command'); };

export function newRelay() {
  return { doghouse: false, championship: false, practicing: {}, pending: [], placements: [], phase: 'ready', ranges: {}, remaining: [], queue: [], feedback: {}, turn: 0, cycle: 1, bpm: 60 };
}

function cue(r, now) {
  r.turn++;
  r.phase = 'cue';
  r.opens = null;
  r.confirmed = false;
  r.wake = now + 6000;
}

function next(s, now, online) {
  const r = s.relay;
  if (r.remaining.length < 2) {
    Object.assign(r, { phase: 'over', active: null, wake: null, opens: null });
    return;
  }
  if (!r.queue.length) {
    if (r.doghouse && !r.championship) {
      const admitted = r.pending.filter(name => online.has(name));
      r.remaining.push(...admitted.filter(name => !r.remaining.includes(name)));
      for (const name of admitted) { delete r.practicing[name]; delete r.feedback[name];
        r.placements = r.placements.filter(placed => placed !== name); }
      r.pending = r.pending.filter(name => !admitted.includes(name));
    }
    r.queue = [...r.remaining];
    if ((r.cycle++ % r.rules.rounds) === 0)
      r.bpm = Math.min(r.rules.maximum ?? 1000, r.bpm + r.rules.increase);
  }
  r.active = r.queue.shift();
  r.lateCues = 0;
  const range = r.ranges[r.active];
  const preset = resolveSharedPreset(range.source, true);
  const pool = selectedPitches(preset, range.notes);
  const pitch = pool[Math.floor(Math.random() * pool.length)];
  r.note = { pitch, clef: clefForPitch(preset, pitch), key: preset.key, keyless: !!preset.keyless, signature: s.settings.showKeySignature };
  cue(r, now);
}

function finish(s, reason, now, online) {
  const r = s.relay;
  if (reason) {
    r.remaining = r.remaining.filter(name => name !== r.active);
    r.placements = [r.active, ...(r.placements ?? []).filter(name => name !== r.active)];
    if (r.doghouse) r.practicing[r.active] = r.turn;
    if (r.remaining.length <= 3) { r.championship = true; r.pending = []; }
    r.feedback[r.active] = reason === 'Unavailable' ? reason : 'You’re out · ' + reason + ' · Expected ' + spelling(r.note.pitch);
  }
  const finalist = r.remaining[0];
  if (r.remaining.length === 1 && !online.has(finalist)) {
    r.feedback[finalist] = 'Unavailable';
    r.remaining = [];
  }
  next(s, now, online);
}

// A voluntary departure releases the seat, unlike a temporary disconnect.
export function leaveRelay(s, name, online, now = Date.now()) {
  const r = s.relay;
  if (!r || r.phase === 'over') return;
  for (const map of [r.ranges, r.practicing, r.feedback]) delete map[name];
  for (const list of ['queue', 'pending', 'placements']) r[list] = r[list].filter(n => n !== name);
  if (!r.remaining.includes(name)) return;
  r.remaining = r.remaining.filter(n => n !== name);
  if (r.remaining.length <= 3) { r.championship = true; r.pending = []; }
  // Lock the final three before a round boundary can admit queued players.
  if (r.active === name || r.remaining.length < 2) finish(s, '', now, online);
}

export function relayCommand(s, actor, cmd, online, now = Date.now()) {
  const r = s.relay;
  check(r && !s.paused);
  if (cmd.action === 'relayReady') {
    check(actor.role === 'student' && r.phase === 'ready');
    r.ranges[actor.name] = s.rangePolicy === 'personal' ? validateGameNotes(cmd.range) : s.settings.seats[0];
  } else if (cmd.action === 'relayReenter') {
    check(actor.role === 'student' && r.doghouse && !r.championship && ['cue','playing'].includes(r.phase) &&
      Number.isSafeInteger(cmd.elimination) && r.practicing[actor.name] === cmd.elimination && !r.remaining.includes(actor.name));
    if (!r.pending.includes(actor.name)) r.pending.push(actor.name);
  } else if (cmd.action === 'relayStart') {
    check(actor.role === 'teacher' && r.phase === 'ready');
    r.remaining = Object.keys(r.ranges).filter(name => online.has(name));
    check(r.remaining.length >= 2);
    r.doghouse = s.settings.doghouse !== false;
    r.championship = r.remaining.length <= 3;
    r.queue = [...r.remaining];
    r.rules = s.settings.pace ?? relayPresetRules(s.settings.speed, r.remaining.length);
    r.bpm = r.rules.start;
    next(s, now, online);
  } else {
    check(cmd.turn === r.turn && ['cue','playing'].includes(r.phase));
    if (cmd.action === 'relaySkip') {
      check(actor.role === 'teacher');
      finish(s, 'Unavailable', now, online);
      return;
    }
    check(actor.role === 'student' && actor.name === r.active);
    if (cmd.action === 'relayCue') {
      check(r.phase === 'cue');
      r.phase = 'playing';
      const beat = 60000 / r.bpm;
      r.opens = Math.max(now + 700, r.earliest ?? 0);
      r.wake = Math.ceil(r.opens + 4 * beat + allowance);
    } else if (cmd.action === 'relayAway') {
      check(r.phase === 'playing');
      cue(r, now);
    } else if (cmd.action === 'relaySeen') {
      check(r.phase === 'playing' && !r.confirmed);
      if (now >= r.opens) cue(r, now);
      else r.confirmed = true;
    } else {
      check(cmd.action === 'relayAnswer' && r.phase === 'playing' && r.confirmed);
      const beat = 60000 / r.bpm;
      check(now >= r.opens && now <= r.wake && Number.isFinite(cmd.elapsed) && cmd.elapsed >= 0 &&
        cmd.elapsed < 4 * beat && Math.abs(now - r.opens - cmd.elapsed) <= allowance &&
        typeof cmd.answer === 'string' && /^[A-G][♯♭]?$/.test(cmd.answer));
      r.earliest = r.opens + Math.ceil((now - r.opens + 700) / beat) * beat;
      finish(s, cmd.answer === spelling(r.note.pitch) ? '' : 'Wrong note', now, online);
    }
  }
}

export function relayTimeout(s, online, now) {
  const r = s.relay;
  if (!s.paused && r?.wake && r.wake <= now)
    if (!r.confirmed && online.has(r.active)) cue(r, now);
    else finish(s, r.confirmed && online.has(r.active) ? 'Time ran out' : 'Unavailable', now, online);
}

export function resumeRelay(r, now) {
  if (r && ['cue','playing'].includes(r.phase)) cue(r, now);
}

export function relayView(r, actor) {
  const projector = actor.role === 'projector';
  const upcoming = [...new Set([...(r.queue ?? []), ...r.remaining])].filter(name => name !== r.active).slice(0, 4);
  const tempoIn = r.rules && r.rules.increase > 0 && r.bpm < (r.rules.maximum ?? 1000)
    ? r.rules.rounds - ((r.cycle - 1) % r.rules.rounds) : null;
  return { ...(projector ? { upcoming, tempoIn,
      doghouseCount: Object.keys(r.practicing ?? {}).filter(name => !r.remaining.includes(name)).length } : {}),
    doghouse: !!r.doghouse, championship: r.championship ?? r.remaining.length <= 3, practicing: projector ? {} : r.practicing ?? {}, pending: projector ? [] : r.pending ?? [],
    placements: r.phase === 'over' ? [...r.remaining, ...(r.placements ?? [])] : [], cycle: r.cycle, phase: r.phase, remaining: r.remaining, ready: Object.keys(r.ranges), turn: r.turn,
    active: r.active, next: r.queue[0] ?? r.remaining.find(name => name !== r.active),
    bpm: r.bpm, opens: r.opens, confirmed: r.confirmed ?? false,
    ...(actor.role === 'student' ? { range: r.ranges[actor.name], feedback: r.feedback[actor.name] } : {}),
    ...((projector || actor.name && actor.name === r.active) && ['cue','playing'].includes(r.phase) ? { note: r.note } : {}) };
}
