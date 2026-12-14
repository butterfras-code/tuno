import assert from 'node:assert/strict';
import test from 'node:test';
import { craftConfigForPreset, craftConfigFromGeneration, craftConfigToGeneration } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import { createEmptyWorkspace } from '../src/apps/rhythm-craft/model.ts';
import {
  captureRhythmCraft,
  craftPuzzleTotal,
  describeRhythmCraft,
  hydrateCraftPuzzle,
  rhythmCraftAdapter,
} from '../src/apps/rhythm-craft/sharing.ts';
import { validatePuzzle } from '../src/apps/rhythm-craft/validator.ts';
import { attachArticulation, attachDot, attachDynamic, attachTie, placeEvent } from '../src/apps/rhythm-craft/workspace-state.ts';
import { deriveScore } from '../src/music/score.ts';
// @ts-expect-error classroom/worker.js is plain JS without a declaration file.
import { Room } from '../classroom/worker.js';

function seededRandom(initial = 77) {
  let state = initial >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function createFakeRoom(seatsList: string[] = ['Acoustic Akita', 'Bebop Beagle']) {
  let roomData: Record<string, unknown> = {
    mode: 'lobby',
    relay: null,
    collective: false,
    prompt: null,
    revealed: false,
    startedAt: Date.now(),
    pausedAt: null,
    pauseTotal: 0,
    paused: false,
    remainingMs: null,
    settings: null,
    yard: null,
    rangePolicy: null,
    exercise: null,
    round: 'round-initial',
    open: false,
    deadline: null,
    preview: null,
    projected: { kind: 'rhythm' },
    projectedName: null,
    drawn: [],
    suite: true,
    warmup: true,
    teacher: '00000000-0000-4000-8000-000000000001',
    projector: '00000000-0000-4000-8000-000000000002',
    expires: Date.now() + 8 * 3600_000,
  };
  const seats = new Map(seatsList.map(name => [name, { name, answer: null as string | null, revision: 0 }]));
  const sockets = [
    { role: 'teacher' as const },
    { role: 'projector' as const },
    ...seatsList.map(name => ({ role: 'student' as const, name })),
  ].map(actor => {
    const sent: unknown[] = [];
    return {
      actor,
      sent,
      ws: {
        readyState: 1,
        deserializeAttachment: () => actor,
        send: (raw: string) => sent.push(JSON.parse(raw)),
        close: () => {},
      },
    };
  });

  if (typeof globalThis.WebSocket === 'undefined') {
    (globalThis as unknown as { WebSocket: { OPEN: number } }).WebSocket = { OPEN: 1 };
  }

  const room = Object.assign(Object.create(Room.prototype), {
    ctx: {
      storage: {
        transactionSync: (fn: () => void) => fn(),
        setAlarm: async () => {},
      },
      getWebSockets: () => sockets.map(s => s.ws),
    },
    load: () => roomData,
    save: (next: Record<string, unknown>) => {
      roomData = next;
    },
    query(sql: string, ...params: unknown[]) {
      if (sql.startsWith('SELECT CAST(rowid AS TEXT) AS id, name, answer, revision FROM seats')) {
        return [...seats.values()].sort((a, b) => a.name.localeCompare(b.name));
      }
      if (sql.startsWith('SELECT answer, revision FROM seats WHERE name=?')) {
        const seat = seats.get(params[0] as string);
        return seat ? [{ answer: seat.answer, revision: seat.revision }] : [];
      }
      if (sql.startsWith('SELECT answer FROM seats WHERE name=?')) {
        const seat = seats.get(params[0] as string);
        return seat ? [{ answer: seat.answer }] : [];
      }
      if (sql.startsWith('UPDATE seats SET answer=?,revision=revision+1 WHERE name=?')) {
        const seat = seats.get(params[1] as string);
        if (seat) {
          seat.answer = params[0] as string;
          seat.revision += 1;
        }
        return [];
      }
      if (sql === 'UPDATE seats SET answer=NULL,revision=0 WHERE answer IS NOT NULL OR revision<>0') {
        for (const seat of seats.values()) {
          seat.answer = null;
          seat.revision = 0;
        }
        return [];
      }
      throw new Error('Unexpected SQL in test harness: ' + sql);
    },
    onlineStudents: () => new Set(seatsList),
  }) as Room & {
    view(s: unknown, actor: unknown): Record<string, unknown>;
    webSocketMessage(ws: unknown, message: string): Promise<void>;
  };

  return {
    room,
    state: () => roomData as { round: string; mode: string; collective: boolean; paused: boolean; settings: Record<string, unknown> | null },
    sockets: Object.fromEntries(sockets.map(s => [s.actor.role === 'student' ? s.actor.name! : s.actor.role, s])),
    send: async (actorKey: string, payload: Record<string, unknown>) => {
      const target = sockets.find(s => (s.actor.role === 'student' ? s.actor.name : s.actor.role) === actorKey)!;
      await room.webSocketMessage(target.ws, JSON.stringify({ round: roomData.round, ...payload }));
      return target.sent.at(-1) as Record<string, unknown> | undefined;
    },
  };
}

test('rhythmCraftAdapter validates config-only and canonical puzzle payloads and hydrates identically', () => {
  const rand = seededRandom(101);
  const config = { ...craftConfigForPreset('uno-3'), meter: '4/4' as const };
  const puzzle = generateCraftPuzzle(config, rand);

  const configOnly = captureRhythmCraft(config, 92, 'sweet');
  assert.equal(configOnly.puzzle, undefined);
  assert.deepEqual(rhythmCraftAdapter.validate(structuredClone(configOnly)), configOnly);
  assert.match(describeRhythmCraft(configOnly), /Uno3 · 4\/4 · 92 BPM/);

  const withPuzzle = captureRhythmCraft(config, 92, 'sweet', puzzle);
  assert.ok(withPuzzle.puzzle);
  const validated = rhythmCraftAdapter.validate(structuredClone(withPuzzle));
  assert.deepEqual(validated, withPuzzle);

  const hydratedA = hydrateCraftPuzzle('round-1', validated.config, validated.puzzle!);
  const hydratedB = hydrateCraftPuzzle('round-1', validated.config, validated.puzzle!);
  assert.deepEqual(hydratedA.score, puzzle.score);
  assert.deepEqual(hydratedA.expressions, puzzle.expressions);
  assert.deepEqual(hydratedA.pieces, puzzle.pieces);
  assert.deepEqual(hydratedA.reward, puzzle.reward);
  assert.deepEqual(hydratedA.snapStep, puzzle.snapStep);
  assert.deepEqual(hydratedA, hydratedB);
  assert.equal(craftPuzzleTotal(validated.puzzle!), craftPuzzleTotal(puzzle));

  // Verify hydrated puzzle solves identically with existing validator
  const derived = deriveScore(hydratedA.score);
  let ws = createEmptyWorkspace();
  const placedIds: string[] = [];
  for (const sym of derived.symbols) {
    const res = placeEvent(ws, hydratedA, sym.source.kind, sym.source.type, sym.measure, sym.localStart);
    assert.ok(res.ok);
    ws = res.state;
    const id = ws.events.at(-1)!.id;
    placedIds.push(id);
    if (sym.source.dots === 1) ws = (attachDot(ws, hydratedA, id) as { ok: true; state: typeof ws }).state;
    const expr = hydratedA.expressions[sym.source.id];
    if (expr?.dynamic) ws = (attachDynamic(ws, hydratedA, id, expr.dynamic) as { ok: true; state: typeof ws }).state;
    if (expr?.articulation) ws = (attachArticulation(ws, hydratedA, id, expr.articulation) as { ok: true; state: typeof ws }).state;
  }
  for (let i = 0; i < derived.symbols.length - 1; i++) {
    if (derived.symbols[i]!.source.tieNext) {
      ws = (attachTie(ws, hydratedA, placedIds[i]!, placedIds[i + 1]!) as { ok: true; state: typeof ws }).state;
    }
  }
  const result = validatePuzzle(hydratedA, ws, 'exact');
  assert.equal(result.ok, true);
  assert.deepEqual(result.earned, hydratedA.reward);

  // Invalid payloads are rejected
  assert.throws(() => rhythmCraftAdapter.validate({ ...withPuzzle, bpm: 999 }));
  assert.throws(() => rhythmCraftAdapter.validate({ ...withPuzzle, sound: 'kazoo' }));
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...withPuzzle,
      config: { ...config, meter: '3/4' },
    }),
  );
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...withPuzzle,
      config: { ...config, elements: { ...config.elements, notes: false } },
    }),
  );
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...withPuzzle,
      config: { ...config, elements: { ...config.elements, ties: false } },
    }),
  );
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...withPuzzle,
      puzzle: {
        ...withPuzzle.puzzle!,
        expressions: { ...withPuzzle.puzzle!.expressions, unknownId: { dynamic: 'f' } },
      },
    }),
  );

  // Uno5, UIL percussion scope, and custom generation configs round-trip cleanly
  const uno5Cfg = craftConfigForPreset('uno-5');
  const uno5Puzzle = generateCraftPuzzle(uno5Cfg, rand);
  const uno5Wire = captureRhythmCraft(uno5Cfg, 92, 'clear', uno5Puzzle);
  assert.match(rhythmCraftAdapter.describe(uno5Wire), /^Uno5 · (?:2\/4|3\/4|4\/4|6\/8) · 92 BPM$/);

  const uilPercCfg = craftConfigForPreset('uil-1', 'percussion');
  const uilPercPuzzle = generateCraftPuzzle(uilPercCfg, rand);
  const uilPercWire = captureRhythmCraft(uilPercCfg, 80, 'triangle', uilPercPuzzle);
  assert.equal(rhythmCraftAdapter.describe(uilPercWire), 'UIL I (Percussion) · 4/4 · 80 BPM');
  assert.throws(() => rhythmCraftAdapter.validate({ ...uno5Wire, config: { ...uno5Cfg, scope: 'percussion' } }));

  const customGen = {
    ...craftConfigToGeneration(craftConfigForPreset('uno-2')),
    meters: ['3/4' as const],
    ties: true,
    teachingPreset: { id: 'uno-2', version: 2, customized: true },
  };
  const customCfg = craftConfigFromGeneration(customGen, { dynamics: true, articulations: true });
  const customPuzzle = generateCraftPuzzle(customCfg, rand);
  const customWire = captureRhythmCraft(customCfg, 88, 'triangle', customPuzzle);
  assert.equal(customWire.config.presetId, 'uno-2');
  assert.equal(customWire.config.generation?.teachingPreset?.customized, true);
  assert.equal(rhythmCraftAdapter.describe(customWire), 'Uno2 · customized · 3/4 · 88 BPM');
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...customWire,
      config: { ...customCfg, generation: { ...customCfg.generation!, measures: 4 } },
    }),
  );
  assert.throws(() =>
    rhythmCraftAdapter.validate({
      ...customWire,
      config: { ...customCfg, generation: { ...customCfg.generation!, ingredients: ['quarter', 'triplet-eighth'] } },
    }),
  );
});

test('Room handles Rhythm Craft Send to class, Start round with class, craftResult scoring, and role isolation', async () => {
  const rand = seededRandom(202);
  const config = { ...craftConfigForPreset('uno-3'), meter: '4/4' as const };
  const puzzle = generateCraftPuzzle(config, rand);
  const total = craftPuzzleTotal(puzzle);
  const fullPayload = captureRhythmCraft(config, 84, 'triangle', puzzle);

  const harness = createFakeRoom(['Acoustic Akita', 'Bebop Beagle']);

  // 1. Send to class (collective: false) strips puzzle if included and leaves collective false
  await harness.send('teacher', {
    action: 'launch',
    activity: 'rhythm-craft',
    collective: false,
    settings: fullPayload,
  });
  assert.equal(harness.state().mode, 'rhythm-craft');
  assert.equal(harness.state().collective, false);
  assert.equal(harness.state().settings?.puzzle, undefined);

  // Student cannot submit craftResult during non-collective Send to class
  const errNonCollective = await harness.send('Acoustic Akita', {
    action: 'craftResult',
    result: { correct: 1, total, solved: false, attempts: 1, activeMs: 1200 },
  });
  assert.ok(errNonCollective?.error);

  // 2. Start round with class requires puzzle
  const errMissingPuzzle = await harness.send('teacher', {
    action: 'launch',
    activity: 'rhythm-craft',
    collective: true,
    settings: captureRhythmCraft(config, 84, 'triangle'),
  });
  assert.ok(errMissingPuzzle?.error);

  // Valid Start round with class
  await harness.send('teacher', {
    action: 'launch',
    activity: 'rhythm-craft',
    collective: true,
    settings: fullPayload,
  });
  assert.equal(harness.state().collective, true);
  assert.ok(harness.state().settings?.puzzle);

  // Role isolation checks
  const projectorView = harness.room.view(harness.state(), { role: 'projector' });
  assert.equal(projectorView.roster, undefined);
  assert.equal(projectorView.name, undefined);
  assert.ok((projectorView.classMode as { rhythmCraft?: { puzzle?: unknown } }).rhythmCraft?.puzzle);

  const studentView = harness.room.view(harness.state(), { role: 'student', name: 'Acoustic Akita' });
  assert.equal(studentView.roster, undefined);
  assert.equal(studentView.name, 'Acoustic Akita');
  assert.ok((studentView.classMode as { rhythmCraft?: { puzzle?: unknown } }).rhythmCraft?.puzzle);

  // 3. Students submit partial and full results, including resubmissions
  await harness.send('Acoustic Akita', {
    action: 'craftResult',
    result: { correct: total, total, solved: true, attempts: 1, activeMs: 4200 },
  });
  await harness.send('Bebop Beagle', {
    action: 'craftResult',
    result: { correct: Math.max(1, total - 2), total, solved: false, attempts: 1, activeMs: 3900 },
  });

  const teacherMid = harness.room.view(harness.state(), { role: 'teacher' }) as {
    roster: { name: string; submitted: number; response?: { correct: number; solved: boolean; attempts: number } }[];
  };
  assert.equal(teacherMid.roster.find(s => s.name === 'Acoustic Akita')?.response?.solved, true);
  assert.equal(teacherMid.roster.find(s => s.name === 'Bebop Beagle')?.response?.solved, false);

  // Resubmission from Bebop Beagle with higher attempt updates score
  await harness.send('Bebop Beagle', {
    action: 'craftResult',
    result: { correct: total, total, solved: true, attempts: 2, activeMs: 6500 },
  });
  const teacherUpdated = harness.room.view(harness.state(), { role: 'teacher' }) as {
    roster: { name: string; response?: { correct: number; solved: boolean; attempts: number } }[];
  };
  assert.equal(teacherUpdated.roster.find(s => s.name === 'Bebop Beagle')?.response?.attempts, 2);
  assert.equal(teacherUpdated.roster.find(s => s.name === 'Bebop Beagle')?.response?.solved, true);

  // Stale lower attempt is ignored silently without reverting score
  await harness.send('Bebop Beagle', {
    action: 'craftResult',
    result: { correct: 0, total, solved: false, attempts: 1, activeMs: 1000 },
  });
  const teacherAfterStale = harness.room.view(harness.state(), { role: 'teacher' }) as {
    roster: { name: string; response?: { correct: number; solved: boolean; attempts: number } }[];
  };
  assert.equal(teacherAfterStale.roster.find(s => s.name === 'Bebop Beagle')?.response?.attempts, 2);
  assert.equal(teacherAfterStale.roster.find(s => s.name === 'Bebop Beagle')?.response?.solved, true);

  // Forged totals / impossible solved flags / projector submissions / paused submissions are rejected
  assert.ok((await harness.send('Acoustic Akita', {
    action: 'craftResult',
    result: { correct: total + 1, total: total + 1, solved: true, attempts: 2, activeMs: 1000 },
  }))?.error);
  assert.ok((await harness.send('Acoustic Akita', {
    action: 'craftResult',
    result: { correct: Math.max(0, total - 1), total, solved: true, attempts: 2, activeMs: 1000 },
  }))?.error);
  assert.ok((await harness.send('projector', {
    action: 'craftResult',
    result: { correct: total, total, solved: true, attempts: 1, activeMs: 1000 },
  }))?.error);

  await harness.send('teacher', { action: 'pause' });
  assert.equal(harness.state().paused, true);
  assert.ok((await harness.send('Acoustic Akita', {
    action: 'craftResult',
    result: { correct: total, total, solved: true, attempts: 2, activeMs: 5000 },
  }))?.error);
  await harness.send('teacher', { action: 'resume' });
  assert.equal(harness.state().paused, false);

  // endRound returns room to lobby and clears seat responses
  await harness.send('teacher', { action: 'endRound' });
  assert.equal(harness.state().mode, 'lobby');
  assert.equal(harness.state().collective, false);
  const teacherLobby = harness.room.view(harness.state(), { role: 'teacher' }) as {
    roster: { submitted: number }[];
  };
  assert.equal(teacherLobby.roster.every(s => s.submitted === 0), true);
});
