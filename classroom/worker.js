import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { leaveRelay, newRelay, relayCommand, relayTimeout, relayView, resumeRelay } from './hot-dog.js';
import { classActivities } from '../src/shared/classroom/activities.ts';
import { classFormats, formatsParam, readDeclaration } from '../src/shared/classroom/formats.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
// One named object per room. SQLite mutations are synchronous and serialized.
import { arcadeAdapters } from '../src/apps/tunotes/arcade-sharing.ts';
import { nextClassPrompt } from '../src/apps/tunotes/class-prompt.ts';
import { degrees, syllables } from '../src/apps/tunotes/domain/solfege.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { toolAdapter } from '../src/shared/sharing/tools.ts';
import { yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { craftPuzzleTotal, rhythmCraftAdapter } from '../src/apps/rhythm-craft/sharing.ts';
import { evaluateAnswer } from '../src/music/counting/answer.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { requireClassSendable, sentFormats } from '../src/shared/classroom/class-sending.ts';
import { record } from '../src/shared/sharing/activity-link.ts';
import { measurePalette } from '../src/apps/count-writing/palette.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const limit = 32768;
const lifetime = 8 * 3600_000;
// How long a relay passes over a student whose page left in order to update.
const updateGrace = 30_000;
// Every release reads this range, with or without expansion and movable Do.
const ordinaryRange = normalizePreset({ id: 'custom-shared', name: 'C major', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'key-only' });
const names = [
  'Acoustic Akita', 'Alto Akita', 'Amplifido', 'Aretha Barklin',
  'B.B. Bark', 'Banjo Boxer', 'Barkarolle', 'Barkitone', 'Barkpeggio', 'Barkthoven',
  'Barkturne', 'Bass-et Hound', 'Bebop Beagle', 'Bela Barktok', 'Blues Hound',
  'Bongo Beagle', 'Boogie Basset', 'Boombox Boxer', 'Bossa Pawva', 'Brahms Beagle',
  'Calypso Collie', 'Canine Cadence', 'Cello Collie', 'Chopin Corgi', 'Coda Corgi',
  'Conga Corgi', 'Copland Collie', 'Cornet Corgi', 'Count Basset', 'Crescendog',
  'Decibark', 'Disco Doodle', 'Djembe Doodle', 'Duke Barkington', 'Dvor-bark',
  'Ella Fetchgerald', 'Elvis Pawsley', 'Encore Hound',
  'Fiddle Foxhound', 'Frenchie Horn', 'Funky Fido', 'Fur Elise', 'Furmata',
  'Glissandog', 'Glockenspaniel', 'Grace Hound', 'Groove Hound',
  'Handel Hound', 'Harp Husky', 'Haydn Hound', 'Hi-Fi Hound', 'Hip-Hop Hound', 'Howl Note',
  'J.S. Bark', 'Jazz Hound',
  'Kazoo Kelpie', 'Keytar Corgi',
  'Labrachord', 'Legato Lab', 'Liszt Lab', 'Lo-Fi Lab', 'Louis Barkstrong',
  'Mahler Malamute', 'Major Paws', 'Mambo Mastiff', 'Marimba Malamute',
  'Nina Sim-bone',
  'Octave Hound',
  'Paw-varotti', 'Pawcussion', 'Paws & Rests', 'Pawstinato', 'Pawverture',
  'Perfect Fetch', 'Piccolo Pug', 'Pizzicato Pug', 'Polka Poodle', 'Poochini',
  'Pug Rock', 'Puganini', 'Pup Rock',
  'Quarter Paws',
  'Ragtime Rover', 'Ravel Retriever', 'Reggae Rover', 'Reverb Rover', 'Rhythm Rover',
  'Riff Retriever', 'Ruff Rhythm', 'Ruff Riff', 'Ruffsody', 'Rumba Retriever',
  'Salsa Samoyed', 'Samba Shiba', 'Saxobone', 'Setter-nade', 'Sforzandog', 'Sharp Pup',
  'Sitar Shiba', 'Ska Spaniel', 'Snare Spaniel', 'Sonata Setter', 'Soprano Spaniel',
  'Sousahound', 'Staccato Pug', 'Stevie Woofer', 'Subwoofer', 'Swing Setter',
  'Symphound', 'Syncopaw',
  'Tango Terrier', 'Tchaikwoofsky', 'Tempo Tail', 'Tenor Terrier', 'Treble Tail',
  'Trill Terrier', 'Trom-bone', 'Tuba Terrier',
  'Ukulele Lab', 'Unplugged Pug', 'Upbeat Pup',
  'Vibrato Vizsla', 'Vinyl Vizsla', 'Viola Vizsla', 'Vivaldi Vizsla',
  'Wagtime', 'Waltz Whippet', 'Wolf Tone', 'Wolfgang Pup', 'Woofstock',
  'Xylobone',
  'Yo-Yo Paw',
];
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
function requireValue(condition) {
  if (!condition) throw new Error('Invalid request.');
}
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/class-api/revision' && env.CLASSROOM_REVISION)
      return json(env.CLASSROOM_REVISION);
    const match = /^\/class-api\/([A-Z2-9]{6})\/(create|join|projector|resume|live)$/.exec(url.pathname);
    if (!match) return new Response(null, { status: 404 });
    if (request.headers.get('Origin') !== url.origin) return json('Forbidden', 403);
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};
function newRound(exercise, mode = 'rhythm') {
  return {
    mode, projectorDemo: null, challengeProgress: null, relay: null, collective: false, prompt: null, revealed: false, startedAt: Date.now(), pausedAt: null, pauseTotal: 0, paused: false, remainingMs: null, settings: null, yard: null, rangePolicy: null,
    exercise: mode === 'rhythm' ? rhythmAdapter.validate(exercise) : null,
    round: crypto.randomUUID(),
    open: mode === 'rhythm',
    deadline: null,
    preview: null,
    projected: { kind: 'rhythm' },
    projectedName: null,
    drawn: [],
  };
}
function validateAnswer(plan, answer) {
  record(answer, ['counts', 'units']);
  record(
    answer.counts,
    plan.counts.map((c) => c.id),
  );
  record(
    answer.units,
    plan.units.map((u) => u.id),
  );
  const palettes = plan.source.measures.map((m) => measurePalette(m, plan));
  for (const c of plan.counts)
    requireValue(answer.counts[c.id] === '' || palettes[c.measure].includes(answer.counts[c.id]));
  for (const u of plan.units) {
    const flags = record(answer.units[u.id], ['restMarked', 'durationIndicated']);
    for (const key of ['restMarked', 'durationIndicated']) {
      requireValue(typeof flags[key] === 'boolean');
    }
  }
}
export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
  }
  query(sql, ...params) {
    return this.sql.exec(sql, ...params).toArray();
  }
  load() {
    if (!this.query("SELECT name FROM sqlite_master WHERE type='table' AND name='room'").length) return null;
    const row = this.query('SELECT data FROM room')[0];
    return row && JSON.parse(row.data);
  }
  save(state) {
    this.query('INSERT OR REPLACE INTO room VALUES (1, ?)', JSON.stringify(state));
  }
  identity(state, token) {
    if (token === state.teacher) return { role: 'teacher' };
    if (token === state.projector) return { role: 'projector' };
    const seat = this.query('SELECT name FROM seats WHERE token=?', token)[0];
    return seat && { role: 'student', name: seat.name };
  }
  registerStudent(token) {
    const used = new Set(this.query('SELECT name FROM seats').map(row => row.name));
    if (used.size >= 64) return;
    const available = names.filter(name => !used.has(name));
    const name = available[Math.floor(Math.random() * available.length)];
    // Names can be reused. Give each registration a distinct, non-secret handle,
    // including when the last row was deleted. Return it as text to preserve all 64 bits.
    this.query('INSERT INTO seats (rowid,name,token) VALUES (random(),?,?)', name, token);
    return { role: 'student', name };
  }
  countingPlan(s) {
    if (this.planRound !== s.round) {
      this.plan = buildCountingPlan(s.exercise.score, s.exercise.preferences.counting);
      this.planRound = s.round;
      this.grades = new Map();
    }
    return this.plan;
  }
  /** Formats in the current round. A round's settings never change, so they are read once. */
  needs(s) {
    if (this.needsRound !== s.round) {
      this.needsRound = s.round;
      this.needed = [...requiredFormats(s.settings, s.yard, s.exercise), ...(s.relay ? ['team-survival-1'] : [])];
    }
    return this.needed;
  }
  /** What this connection would get of the round's settings. In Practice and Challenge with each student's own range, every
   * release takes only the expansion and the key signature from the teacher's range. A student page that cannot read that
   * range gets an ordinary one in its place, so nobody waits for notes that they would not play. */
  settings(s, actor) {
    if (actor.role !== 'student' || s.rangePolicy !== 'personal' || !s.settings || classActivities[s.mode]?.kind !== 'notes' || canRead(actor.reads, this.needs(s))) return s.settings;
    return { ...s.settings, ranges: s.settings.ranges.map(range => captureRange(ordinaryRange, range.adaptive, range.showKeySignature)) };
  }
  /** Whether this connection can show everything its next message would contain. */
  reads(s, actor) {
    const settings = this.settings(s, actor);
    return canRead(actor.reads, settings === s.settings ? this.needs(s) : requiredFormats(settings)) &&
      canRead(actor.reads, requiredFormats(actor.role === 'student' && s.relay?.ranges?.[actor.name],
        actor.role === 'projector' && s.projectorDemo?.settings));
  }
  /** Whether this page can take part in the activity: it reads the formats and did not refuse the data. */
  plays(s, actor) {
    return this.reads(s, actor) && !(actor.readiness?.round === s.round && actor.readiness.status === 'cannot-open');
  }
  /** Students the relay passes over: every open page of theirs is held or could not open it, or their held page just left to update. */
  held(s) {
    if (!s.relay) return;
    const held = new Set(), reading = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const actor = ws.deserializeAttachment();
      if (actor.role === 'student' && ws.readyState === WebSocket.OPEN) (this.plays(s, actor) ? reading : held).add(actor.name);
    }
    for (const name of reading) held.delete(name);
    for (const [name, until] of this.updating ?? []) if (until > Date.now()) held.add(name); else this.updating.delete(name);
    return held;
  }
  roster(s) {
    const online = new Map(), reading = new Set();
    const stages = ['loading', 'cannot-open', 'choosing-range', 'ready', 'working'];
    for (const ws of this.ctx.getWebSockets().filter(ws => ws.readyState === WebSocket.OPEN)) {
      const actor = ws.deserializeAttachment();
      if (actor.role !== 'student') continue;
      if (this.reads(s, actor)) reading.add(actor.name);
      const status = actor.readiness?.round === s.round ? actor.readiness.status : 'loading';
      if (!online.has(actor.name) || stages.indexOf(status) > stages.indexOf(online.get(actor.name))) online.set(actor.name, status);
    }
    return this.query('SELECT CAST(rowid AS TEXT) AS id, name, answer, revision FROM seats ORDER BY name').map(({ id, name, answer, revision }) => {
      const seat = { id, name, connected: online.has(name), readiness: online.get(name), submitted: answer === null ? 0 : 1 };
      // One open page that can show the activity is enough.
      if (seat.connected && !reading.has(name)) seat.held = true;
      if (s.challengeProgress?.round === s.round) seat.progress = s.challengeProgress.students[name];
      if (answer && s.collective) seat.response = JSON.parse(answer);
      if (answer && s.exercise) {
        const plan = this.countingPlan(s);
        let grade = this.grades.get(name);
        if (grade?.revision !== revision) {
          const feedback = evaluateAnswer(plan, JSON.parse(answer));
          grade = { revision, correct: Object.values(feedback).every(d => d.verdict !== 'incorrect') };
          this.grades.set(name, grade);
        }
        seat.correct = grade.correct;
      }
      return seat;
    });
  }
  /** Every message to a page is built here, so no path can skip the check. All or nothing: never a shortened activity. */
  view(s, actor, { launching = false, held = this.held(s) } = {}) {
    if (this.reads(s, actor)) return this.activityView(s, actor, held);
    const teacher = actor.role === 'teacher', demo = actor.role === 'projector' && s.projectorDemo;
    // Released pages know `lobby`. At the launch itself they get the activity's name, open its address and so load
    // the newest version. Neither message has music, scores or relay standings. `held` is for pages that know it.
    return {
      role: actor.role, now: Date.now(), exercise: null, round: s.round, open: teacher && s.open, deadline: null,
      classMode: {
        supportsRelay: true, supportsStudentStatus: true, reads: classFormats, ...(teacher ? { sends: sentFormats() } : {}), held: { mode: demo ? demo.activity : s.mode, ...(teacher && s.collective ? { collective: true } : {}) },
        mode: teacher || launching ? s.mode : 'lobby', collective: false, revealed: false, activeMs: 0,
        // Someone who cannot join in yet can still practice, whatever the lobby setting is.
        paused: s.paused, remainingMs: null, warmup: teacher ? s.warmup : true, showJoin: teacher ? !!s.showJoin : !launching,
      },
      // An older teacher page keeps its class and its controls. It still knows that an activity is running, so it asks before replacing it.
      ...(teacher ? { timerSeconds: s.timerSeconds ?? 0, displaying: 'rhythm', projectedName: null, preview: null, projector: s.projector, roster: this.roster(s) }
        : actor.role === 'projector' ? { projected: { kind: 'rhythm' }, connected: this.onlineStudents().size } : { name: actor.name, accepted: null, revision: 0 }),
    };
  }
  activityView(s, actor, held) {
    const common = {
      role: actor.role,
      now: Date.now(),
      exercise: s.exercise,
      round: s.round,
      open: s.open,
      deadline: s.deadline,
    };
    let prompt;
    if (s.prompt) {
      const { answer, ...notation } = s.prompt;
      prompt = actor.role === 'teacher' || s.revealed ? s.prompt : notation;
    }
    if (s.suite) common.classMode = {
      supportsRelay: true, supportsStudentStatus: true, reads: classFormats, ...(actor.role === 'teacher' ? { sends: sentFormats() } : {}), ...(s.relay ? { relay: relayView(s.relay, actor, held) } : {}),
      collective: s.collective, prompt, revealed: s.revealed,
      activeMs: s.startedAt ? (s.pausedAt ?? common.now) - s.startedAt - s.pauseTotal : 0,
      showJoin: !!s.showJoin, mode: s.mode ?? 'rhythm', paused: s.paused, remainingMs: s.remainingMs, warmup: s.warmup,
      ...(s.mode === 'yard-guard' ? { yard: s.yard, rangePolicy: s.rangePolicy } : {}),
      ...(s.settings && (actor.role !== 'projector' || !s.collective || s.mode === 'challenge' || s.mode === 'rhythm-craft') ? { [classActivities[s.mode].kind]: this.settings(s, actor), rangePolicy: s.rangePolicy } : {}),
    };
    if (actor.role !== 'student' && common.classMode) common.classMode.projectorDemo = s.projectorDemo && canRead(actor.reads, requiredFormats(s.projectorDemo.settings)) ? s.projectorDemo : null;
    if (actor.role === 'projector') return { ...common, projected: s.projected, connected: this.onlineStudents().size };
    if (actor.role === 'teacher')
      return {
        ...common,
        timerSeconds: s.timerSeconds ?? 0,
        displaying: s.projected.kind,
        projectedName: s.projectedName,
        preview: s.preview,
        projector: s.projector,
        roster: this.roster(s),
      };
    const seat = this.query('SELECT answer, revision FROM seats WHERE name=?', actor.name)[0];
    return { ...common, name: actor.name, ...(s.collective ? (seat.answer ? {response: JSON.parse(seat.answer)} : {}) : {accepted: JSON.parse(seat.answer)}), revision: seat.revision };
  }
  broadcast(state, include, launching = false) {
    const held = this.held(state);
    for (const ws of this.ctx.getWebSockets()) {
      const actor = ws.deserializeAttachment();
      if (actor.role !== 'left' && include(actor))
        try {
          this.deliver(ws, state, actor, { launching, held });
        } catch {
          ws.close();
        }
    }
  }
  deliver(ws, state, actor, options) {
    const view = this.view(state, actor, options);
    ws.send(JSON.stringify(view));
    // Pages from before declarations have no screen for this. They do show a short message from the class server.
    if (view.classMode?.held && !actor.reads && !options?.launching)
      ws.send(JSON.stringify({ error: actor.role === 'student' ? 'Your class has started. Refresh this page to join in. Your place is saved.' : 'Refresh this page to show the class activity.' }));
  }
  async fetch(req) {
    const action = new URL(req.url).pathname.split('/').pop();
    const live = action === 'live';
    const token = live
      ? (req.headers.get('Sec-WebSocket-Protocol') || '').split(',')[1]?.trim()
      : req.headers.get('Authorization')?.replace(/^Bearer /, '');
    if (!uuid.test(token)) return json('Invalid credential', 403);
    try {
      let exercise;
      if (action === 'create') {
        if (
          req.method !== 'POST' ||
          !req.headers.has('Content-Length') ||
          Number(req.headers.get('Content-Length')) > limit
        )
          return json('Invalid request', 413);
        exercise = await req.json();
      }
      let state = this.load();
      if (action === 'create' && !state) {
        if (exercise?.mode === 'lobby') {
          record(exercise, ['mode', 'warmup']);
          requireValue(typeof exercise.warmup === 'boolean');
        }
        state = {
          ...(exercise?.mode === 'lobby' ? newRound(null, 'lobby') : newRound(exercise)),
          suite: true, warmup: exercise?.warmup !== false,
          teacher: token,
          projector: crypto.randomUUID(),
          expires: Date.now() + lifetime,
        };
        await this.ctx.blockConcurrencyWhile(async () => {
          this.query('CREATE TABLE room (id INTEGER PRIMARY KEY,data TEXT)');
          this.query(
            'CREATE TABLE seats (name TEXT PRIMARY KEY,token TEXT UNIQUE,answer TEXT, revision INTEGER DEFAULT 0)',
          );
          this.save(state);
          await this.ctx.storage.setAlarm(state.expires);
        });
      }
      if (!state || Date.now() >= state.expires) return json('Room ended or expired', 410);
      if (action === 'create') return state.teacher === token ? json(true) : json('Code in use', 409);
      if (action === 'projector' && req.method === 'POST') return json(state.projector);
      let actor = this.identity(state, token);
      // Also guard direct upgrades and legacy joins. Existing rooms gain this
      // table on demand and erase it along with the room at expiry.
      if (!actor && (action === 'join' || live)) {
        this.query('CREATE TABLE IF NOT EXISTS retired (token TEXT PRIMARY KEY)');
        if (this.query('SELECT 1 FROM retired WHERE token=?', token).length) return json('Seat released', 403);
      }
      if (action === 'resume') return actor ? json(true) : json('Forbidden', 403);
      if (action === 'join' && req.method === 'POST') {
        // Older clients reserve a seat here. New clients register on the socket upgrade.
        if (!actor) {
          if (this.query('SELECT count(*) AS n FROM seats')[0].n >= 64) return json('Room is full', 409);
          if (!new URL(req.url).searchParams.has('connect')) this.registerStudent(token);
        }
        return json(true);
      }
      if (!live || req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json('Forbidden', 403);
      if (this.ctx.getWebSockets().length >= 150) return json('Connection limit reached', 429);
      if (!actor && new URL(req.url).searchParams.has('student')) actor = this.registerStudent(token);
      if (!actor) return json('Forbidden', 403);
      // Kept with this socket only, like readiness. It survives hibernation and is gone when the socket closes.
      const reads = readDeclaration(new URL(req.url).searchParams.get(formatsParam));
      if (reads.length) actor.reads = reads;
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment(actor);
      this.deliver(server, state, actor);
      if (actor.role === 'student') this.broadcast(state, a => a.role !== 'student');
      return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'room' } });
    } catch {
      return json('Invalid room request', 400);
    }
  }
  async webSocketMessage(ws, message) {
    try {
      requireValue(
        typeof message === 'string' &&
          message.length <= limit &&
          new TextEncoder().encode(message).length <= limit,
      );
      const cmd = JSON.parse(message),
        s = this.load(),
        a = ws.deserializeAttachment();
      if (a.role === 'left') return;
      requireValue(s && Date.now() < s.expires);
      const received = Date.now();
      // Drain overdue windows before accepting any action (including pause).
      if (s.relay && relayTimeout(s, this.held(s), received)) {
        this.save(s);
        this.broadcast(s, () => true);
        this.schedule(s);
      }
      const removing = cmd.action === 'removeStudent';
      if (removing || cmd.action === 'leaveClass') {
        requireValue(removing ? a.role === 'teacher' && cmd.round === s.round && typeof cmd.id === 'string' : a.role === 'student');
        const name = removing
          ? this.query('SELECT name FROM seats WHERE CAST(rowid AS TEXT)=?', cmd.id)[0]?.name
          : a.name;
        if (!name) return; // Already gone, even if the nickname has been reassigned.
        this.query('CREATE TABLE IF NOT EXISTS retired (token TEXT PRIMARY KEY)');
        this.query('INSERT INTO retired SELECT token FROM seats WHERE name=?', name);
        this.grades?.delete(name);
        this.updating?.delete(name);
        leaveRelay(s, name, this.onlineStudents());
        if (s.challengeProgress) delete s.challengeProgress.students[name];
        if (s.preview?.name === name) s.preview = null;
        if (s.projectedName === name) {
          s.projectedName = null;
          s.projected = { kind: 'rhythm' };
        }
        s.drawn = s.drawn.filter(n => n !== name);
        this.query('DELETE FROM seats WHERE name=?', name);
        this.save(s);
        // Invalidate every open tab for this seat before broadcasting the new roster.
        for (const peer of this.ctx.getWebSockets()) {
          const actor = peer.deserializeAttachment();
          if (actor.role !== 'student' || actor.name !== name) continue;
          peer.serializeAttachment({ role: 'left' });
          peer.close(removing ? 4003 : 4002, 'Seat released');
        }
        this.broadcast(s, actor => !!s.relay || actor.role !== 'student');
        if (s.relay) await this.schedule(s);
        return;
      }
      requireValue(cmd.round === s.round);
      if (a.role === 'student' && cmd.action === 'studentStatus') {
        requireValue(['loading', 'cannot-open', 'choosing-range', 'ready', 'working'].includes(cmd.status));
        // Readiness belongs to this socket and round, and survives DO hibernation.
        // It cannot change a range, exercise, response, or another student's status.
        if (a.readiness?.round !== s.round || a.readiness.status !== cmd.status) {
          a.readiness = { round: s.round, status: cmd.status };
          ws.serializeAttachment(a);
          // The updated page can play, so the relay counts on this student again.
          if (!['loading', 'cannot-open'].includes(cmd.status) && this.reads(s, a)) this.updating?.delete(a.name);
          this.broadcast(s, other => other.role === 'teacher');
        }
        return;
      }
      if (cmd.action?.startsWith('relay')) {
        const start = cmd.action === 'relayStart';
        relayCommand(s, a, cmd, start ? this.onlineStudents() : null, received, Math.random, start ? this.held(s) : undefined);
        this.save(s);
        // Private acknowledgements. Other devices see standings at handoff.
        this.broadcast(s, actor => start || actor.role === 'teacher' || actor.name === a.name);
        if (start) await this.schedule(s);
        return;
      }
      if (a.role === 'student' && ['noteAnswer','challengeResult','challengeProgress'].includes(cmd.action)) {
        requireValue(s.collective && !s.paused);
        let response = cmd.answer;
        if (cmd.action === 'noteAnswer') {
          requireValue(s.mode === 'practice' && cmd.prompt === s.prompt.id && typeof response === 'string' && (s.settings.solfege ? (s.settings.solfege === 'movable' ? syllables : degrees).includes(response) : /^[A-G][♯♭]?$/.test(response) ||
            s.settings.ranges?.[0].source.collection?.version === 2 && /^[A-G][𝄪𝄫]$/u.test(response)));
        } else {
          requireValue(s.mode === 'challenge');
          response = record(cmd.result,['range','attempts','correct','score','qualified','end','activeMs']);
          requireValue(typeof response.range === 'string' && response.range.length <= 240 &&
            Number.isSafeInteger(response.attempts) && Number.isSafeInteger(response.correct) &&
            response.correct >= 0 && response.correct <= response.attempts && Number.isFinite(response.score) &&
            Number.isFinite(response.activeMs) && response.activeMs >= 0 && response.activeMs <= lifetime && typeof response.qualified === 'boolean' &&
            (cmd.action === 'challengeProgress' ? response.end === 'working' : ['completed','timeout'].includes(response.end)));
        }
        if (cmd.action !== 'noteAnswer') {
          const accepted = this.query('SELECT answer FROM seats WHERE name=?', a.name)[0];
          if (accepted?.answer) {
            // Retry the acknowledgement if the original final-result broadcast was lost.
            if (cmd.action === 'challengeResult') this.broadcast(s, other => other.role === 'teacher' || other.name === a.name);
            return; // Final snapshots are immutable, including after reconnect.
          }
          if (s.challengeProgress?.round !== s.round) s.challengeProgress = {round: s.round, students: {}};
          const previous = s.challengeProgress.students[a.name];
          if (previous && (response.attempts < previous.attempts || response.correct < previous.correct ||
            response.attempts - response.correct < previous.attempts - previous.correct || response.activeMs < previous.activeMs)) return;
          if (cmd.action === 'challengeProgress') {
            s.challengeProgress.students[a.name] = response;
            this.save(s);
            this.broadcast(s, other => other.role === 'teacher');
            return;
          }
        }
        this.query('UPDATE seats SET answer=? WHERE name=? AND answer IS NULL', JSON.stringify(response), a.name);
        this.broadcast(s, other => other.role === 'teacher' || other.name === a.name);
        return;
      }
      if (a.role === 'student' && cmd.action === 'craftResult') {
        requireValue(s.collective && !s.paused && s.mode === 'rhythm-craft' && s.settings?.puzzle);
        const response = record(cmd.result, ['correct', 'total', 'solved', 'attempts', 'activeMs']);
        const expectedTotal = craftPuzzleTotal(s.settings.puzzle);
        requireValue(
          Number.isSafeInteger(response.correct) &&
            response.correct >= 0 &&
            response.correct <= expectedTotal &&
            response.total === expectedTotal &&
            typeof response.solved === 'boolean' &&
            (!response.solved || response.correct === expectedTotal) &&
            Number.isSafeInteger(response.attempts) &&
            response.attempts >= 1 &&
            response.attempts <= 1000 &&
            Number.isFinite(response.activeMs) &&
            response.activeMs >= 0 &&
            response.activeMs <= lifetime,
        );
        const current = this.query('SELECT answer FROM seats WHERE name=?', a.name)[0];
        const existing = current?.answer ? JSON.parse(current.answer) : null;
        if (!existing || response.attempts > existing.attempts) {
          this.query(
            'UPDATE seats SET answer=?,revision=revision+1 WHERE name=?',
            JSON.stringify(response),
            a.name,
          );
          this.broadcast(s, (other) => other.role === 'teacher' || other.name === a.name);
        }
        return;
      }
      if (a.role === 'student' && cmd.action === 'submit') {
        requireValue(!s.paused && s.open && Number.isSafeInteger(cmd.revision));
        validateAnswer(this.countingPlan(s), cmd.answer);
        const updated = this.query(
          'UPDATE seats SET answer=?,revision=revision+1 WHERE name=? AND revision=? RETURNING revision',
          JSON.stringify(cmd.answer),
          a.name,
          cmd.revision,
        );
        requireValue(updated.length);
        this.broadcast(s, (other) => other.role === 'teacher' || other.name === a.name);
        return;
      }
      requireValue(a.role === 'teacher');
      let audience = (actor) => actor.role === 'teacher';
      if ((s.mode ?? 'rhythm') !== 'rhythm') requireValue(['pause','resume','warmup','launch','end','endRound','joinInfo','nextNote','revealNote','projectorDemo','clearProjectorDemo'].includes(cmd.action));
      switch (cmd.action) {
        case 'projectorDemo':
          requireValue(s.suite && Object.hasOwn(classActivities, cmd.activity));
          try { requireClassSendable(cmd.activity, cmd.settings); }
          catch (error) { ws.send(JSON.stringify({ error: error.message })); return; }
          s.projectorDemo = { ...validateProjectorDemo(cmd.activity, cmd.settings), id: crypto.randomUUID() };
          audience = actor => actor.role !== 'student';
          break;
        case 'clearProjectorDemo':
          s.projectorDemo = null;
          audience = actor => actor.role !== 'student';
          break;
        case 'nextNote':
        case 'revealNote':
          requireValue(s.collective && !s.paused && s.mode === 'practice' && cmd.prompt === s.prompt.id);
          s.revealed = cmd.action === 'revealNote';
          if (!s.revealed) {
            s.prompt = nextClassPrompt(s.settings.ranges[0], s.settings.solfege, s.prompt);
            this.ctx.storage.transactionSync(() => {
              this.query('UPDATE seats SET answer=NULL WHERE answer IS NOT NULL');
              this.save(s);
            });
            this.broadcast(s, () => true);
            return;
          }
          audience = () => true;
          break;
        case 'pause':
        case 'resume': {
          requireValue(s.suite);
          const pause = cmd.action === 'pause';
          if (s.paused !== pause) {
            if (pause) {
              s.pausedAt = Date.now();
              s.remainingMs = s.deadline === null ? null : Math.max(0, s.deadline - Date.now());
              s.deadline = null;
            } else {
              resumeRelay(s.relay, Date.now(), s.pausedAt);
              s.pauseTotal += Date.now() - s.pausedAt;
              s.pausedAt = null;
              s.deadline = s.remainingMs === null ? null : Date.now() + s.remainingMs;
              s.remainingMs = null;
            }
            s.paused = pause;
          }
          audience = () => true;
          break;
        }
        case 'joinInfo':
          requireValue(typeof cmd.visible === 'boolean');
          s.showJoin = cmd.visible;
          audience = actor => actor.role !== 'student';
          break;
        case 'warmup':
          requireValue(s.suite && typeof cmd.enabled === 'boolean');
          s.warmup = cmd.enabled;
          audience = () => true;
          break;
        case 'random':
        case 'preview': {
          let name = cmd.name;
          if (cmd.action === 'random') {
            const all = this.query('SELECT name FROM seats WHERE answer IS NOT NULL').map((row) => row.name);
            let pool = all.filter((n) => !s.drawn.includes(n));
            if (!pool.length) {
              pool = all;
              s.drawn = [];
            }
            requireValue(pool.length);
            name = pool[Math.floor(Math.random() * pool.length)];
            s.drawn.push(name);
          }
          const row = this.query('SELECT answer FROM seats WHERE name=?', name)[0];
          requireValue(row?.answer);
          s.preview = { id: crypto.randomUUID(), name, answer: JSON.parse(row.answer) };
          break;
        }
        case 'show':
        case 'rhythm':
        case 'expected':
          if (cmd.action === 'expected') requireValue(!s.open);
          if (cmd.action === 'show') requireValue(s.preview && s.preview.id === cmd.preview);
          s.projectedName = cmd.action === 'show' ? s.preview.name : null;
          s.projected =
            cmd.action === 'show' ? { kind: 'answer', answer: s.preview.answer } : { kind: cmd.action };
          audience = (actor) => actor.role !== 'student';
          break;
        case 'setTimer':
          requireValue(!s.paused && s.open && [0,30,60,120].includes(cmd.seconds));
          s.timerSeconds = cmd.seconds;
          s.deadline = cmd.seconds ? Date.now() + cmd.seconds * 1000 : null;
          audience = () => true;
          break;
        case 'time':
          requireValue(!s.paused && s.open && Number.isInteger(cmd.seconds) && cmd.seconds >= 1 && cmd.seconds <= 3600);
          s.deadline = Math.max(Date.now(), s.deadline || 0) + cmd.seconds * 1000;
          audience = () => true;
          break;
        case 'close':
          s.open = false;
          audience = () => true;
          break;
        case 'endRound':
        case 'launch':
        case 'next':
          if (cmd.action === 'endRound') {
            requireValue(s.collective || s.mode === 'rhythm');
            Object.assign(s, newRound(null, 'lobby'));
          } else if (cmd.action === 'launch') {
            requireValue(s.suite && (!s.open || cmd.closeCurrent === true));
            requireValue(Object.hasOwn(classActivities, cmd.activity));
            try { requireClassSendable(cmd.activity, cmd.settings); }
            catch (error) { ws.send(JSON.stringify({ error: error.message })); return; }
            const activity = classActivities[cmd.activity];
            if (activity.personalRanges) requireValue(['personal','assigned'].includes(cmd.rangePolicy));
            switch (activity.kind) {
              case 'independentRhythm':
                Object.assign(s, newRound(null, cmd.activity), {settings: rhythmAdapter.validate(cmd.settings)});
                break;
              case 'live':
                Object.assign(s, newRound(cmd.exercise));
                break;
              case 'yard':
                Object.assign(s, newRound(null, cmd.activity), { yard: yardAdapter.validate(cmd.settings), rangePolicy: cmd.rangePolicy });
                break;
              case 'arcade': {
                const settings = arcadeAdapters[cmd.activity].validate(cmd.settings);
                Object.assign(s, newRound(null, cmd.activity), { settings, rangePolicy: activity.personalRanges ? cmd.rangePolicy : null });
                if (cmd.activity === 'hot-dog' && cmd.collective === true) {
                  s.collective = true;
                  s.relay = newRelay();
                }
                break;
              }
              case 'notes': {
                const settings = notesAdapter.validate(cmd.settings);
                requireValue(settings.mode === cmd.activity);
                Object.assign(s, newRound(null, cmd.activity), { settings, rangePolicy: cmd.rangePolicy });
                if (cmd.collective === true) {
                  s.collective = true;
                  if (s.mode === 'practice') {
                    s.rangePolicy = 'assigned';
                    s.prompt = nextClassPrompt(s.settings.ranges[0], s.settings.solfege, s.prompt);
                  }
                }
                break;
              }
              case 'tools': {
                const settings = toolAdapter.validate(cmd.settings);
                requireValue(settings.focus === cmd.activity);
                Object.assign(s, newRound(null, cmd.activity), { settings });
                break;
              }
              case 'rhythmCraft': {
                const settings = rhythmCraftAdapter.validate(cmd.settings);
                if (cmd.collective === true) {
                  requireValue(Boolean(settings.puzzle));
                  Object.assign(s, newRound(null, cmd.activity), { settings, collective: true });
                } else {
                  const { puzzle: _omit, ...configOnly } = settings;
                  Object.assign(s, newRound(null, cmd.activity), { settings: configOnly });
                }
                break;
              }
            }
          } else {
            requireValue(!s.open || cmd.closeCurrent === true);
            // Starting a private rhythm preview must not dismiss Eyes up.
            const next = newRound(cmd.exercise);
            if (s.paused) Object.assign(next, { paused: true, pausedAt: next.startedAt });
            Object.assign(s, next);
          }
          // An older teacher page could start this and then not run it.
          if (!canRead(a.reads, this.needs(s))) {
            ws.send(JSON.stringify({ error: 'Refresh this page, then start the activity again. Your class is still connected.' }));
            return;
          }
          if (s.open && s.timerSeconds) {
            if (s.paused) s.remainingMs = s.timerSeconds * 1000;
            else s.deadline = Date.now() + s.timerSeconds * 1000;
          }
          this.ctx.storage.transactionSync(() => {
            this.query('UPDATE seats SET answer=NULL,revision=0 WHERE answer IS NOT NULL OR revision<>0');
            this.save(s);
          });
          await this.schedule(s);
          this.broadcast(s, () => true, cmd.action === 'launch');
          return;
        case 'end':
          await this.erase();
          return;
        default:
          throw new Error();
      }
      this.save(s);
      if (s.relay || this.handoff) await this.schedule(s);
      this.broadcast(s, audience);
    } catch {
      ws.send(JSON.stringify({ error: 'Request was not accepted. Check the current round and try again.' }));
    }
  }
  async erase() {
    clearTimeout(this.handoff);
    await this.ctx.blockConcurrencyWhile(async () => {
      for (const ws of this.ctx.getWebSockets()) ws.close(4001, 'Room ended');
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
    });
  }
  onlineStudents() {
    return new Set(this.ctx.getWebSockets().filter(ws => ws.readyState === WebSocket.OPEN)
      .map(ws => ws.deserializeAttachment()).filter(actor => actor.role === 'student').map(actor => actor.name));
  }
  schedule(s) {
    clearTimeout(this.handoff);
    const due = !s.paused && s.relay?.teams && s.relay.wake;
    // Use a warm timer for low jitter, with a persisted alarm for eviction.
    if (due) this.handoff = setTimeout(() => this.alarm(), Math.max(1, Math.ceil(due-Date.now())));
    return this.ctx.storage.setAlarm(Math.min(s.expires, due ? Math.ceil(due)+500 : s.expires));
  }
  async alarm() {
    const s = this.load();
    if (!s || Date.now() >= s.expires) return this.erase();
    if (relayTimeout(s, this.held(s), Date.now())) {
      this.save(s);
      this.broadcast(s, () => true);
    }
    await this.schedule(s);
  }
  webSocketClose(ws) {
    ws.close(1000);
    const actor = ws.deserializeAttachment();
    if (actor?.role === 'student') {
      const state = this.load();
      // A relay keeps this object awake, so memory is enough and nothing is written.
      if (state?.relay?.players?.[actor.name] && !this.plays(state, actor) && !this.ctx.getWebSockets().some(peer => {
        const other = peer.deserializeAttachment();
        return peer !== ws && peer.readyState === WebSocket.OPEN && other.role === 'student' && other.name === actor.name && this.plays(state, other);
      })) (this.updating ??= new Map()).set(actor.name, Date.now() + updateGrace);
      if (state) this.broadcast(state, a => a.role !== 'student');
    }
  }
}
