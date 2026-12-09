import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHouse, houseRecipes } from '../src/apps/rhythm-craft/doghouse.ts';
import { materialCatalog, zeroMaterials } from '../src/apps/rhythm-craft/rewards.ts';
import { compare, fraction } from '../src/music/fraction.ts';
import { note, score } from '../src/music/measure.ts';
import { deriveScore } from '../src/music/score.ts';
import { compatibleMeters, craftPresets, defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import {
  createEmptyWorkspace,
  eventPieceKey,
  remainingPieceCounts,
  totalRemainingPieces,
  type CraftElementsConfig,
  type CraftPuzzle,
  type WorkspaceState,
} from '../src/apps/rhythm-craft/model.ts';
import {
  eventSpanX,
  markGeometry,
  noteheadX,
  tieGeometry,
} from '../src/apps/rhythm-craft/staff.ts';
import { buildEffectiveTimeline, validatePuzzle } from '../src/apps/rhythm-craft/validator.ts';
import {
  adjacentTiePairs,
  attachArticulation,
  attachDot,
  attachDynamic,
  attachTie,
  moveEvent,
  placeEvent,
  removeDot,
  removeEvent,
  removeTie,
  type WorkspaceMutationResult,
} from '../src/apps/rhythm-craft/workspace-state.ts';

function must(result: WorkspaceMutationResult): WorkspaceState {
  if (!result.ok) assert.fail(result.reason);
  return result.state;
}

function seededRandom(initial = 42) {
  let state = initial >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function reconstructTargetWorkspace(puzzle: CraftPuzzle): WorkspaceState {
  let ws = createEmptyWorkspace();
  const derived = deriveScore(puzzle.score);
  const placedIds: string[] = [];

  for (const sym of derived.symbols) {
    ws = must(placeEvent(ws, puzzle, sym.source.kind, sym.source.type, sym.measure, sym.localStart));
    const placedId = ws.events[ws.events.length - 1]!.id;
    placedIds.push(placedId);

    if (sym.source.dots === 1) {
      ws = must(attachDot(ws, puzzle, placedId));
    }

    const expr = puzzle.expressions[sym.source.id];
    if (expr?.dynamic) {
      ws = must(attachDynamic(ws, puzzle, placedId, expr.dynamic));
    }
    if (expr?.articulation) {
      ws = must(attachArticulation(ws, puzzle, placedId, expr.articulation));
    }
  }

  for (let i = 0; i < derived.symbols.length - 1; i++) {
    if (derived.symbols[i]!.source.tieNext) {
      ws = must(attachTie(ws, puzzle, placedIds[i]!, placedIds[i + 1]!));
    }
  }
  return ws;
}

test('all presets, compatible meters, and all 32 element combinations generate valid 2-measure puzzles', () => {
  const rand = seededRandom(1337);
  for (const preset of craftPresets) {
    for (const meter of compatibleMeters(preset.id)) {
      for (let mask = 0; mask < 32; mask++) {
        const elements: CraftElementsConfig = {
          notes: true,
          rests: Boolean(mask & 1),
          dots: Boolean(mask & 2),
          ties: Boolean(mask & 4),
          dynamics: Boolean(mask & 8),
          articulations: Boolean(mask & 16),
        };
        const puzzle = generateCraftPuzzle({ presetId: preset.id, meter, elements }, rand);
        assert.equal(puzzle.score.measures.length, 2);
        assert.equal(puzzle.meter, meter);

        const derived = deriveScore(puzzle.score);
        for (const sym of derived.symbols) {
          assert.equal(sym.source.timeModification, undefined, 'No tuplets in MVP');
          if (!elements.rests) assert.equal(sym.source.kind, 'note');
          if (!elements.dots) assert.equal(sym.source.dots, 0);
          if (!elements.ties) assert.equal(sym.source.tieNext, false);
          const expr = puzzle.expressions[sym.source.id];
          if (!elements.dynamics) assert.equal(expr?.dynamic, undefined);
          if (!elements.articulations) assert.equal(expr?.articulation, undefined);
          assert.notEqual(expr?.articulation as string | undefined, 'tenuto');
          if (expr?.articulation === 'staccato') {
            assert.ok(compare(sym.duration, fraction(1, 4)) <= 0, 'Staccato only attaches to quarter notes or shorter');
          }
        }

        // Exact palette inventory & reward mapping check
        const specMap = new Map(puzzle.pieces.map(p => [p.key, p.count]));
        let noteSum = 0;
        let restSum = 0;
        let connSum = 0;
        let decorSum = 0;
        for (const sym of derived.symbols) {
          const baseKey = eventPieceKey(sym.source.kind, sym.source.type);
          assert.ok((specMap.get(baseKey) ?? 0) > 0);
          if (sym.source.kind === 'note') noteSum++;
          else restSum++;
          if (sym.source.dots === 1) connSum++;
          if (sym.source.tieNext) connSum++;
          const expr = puzzle.expressions[sym.source.id];
          if (expr?.dynamic) decorSum++;
          if (expr?.articulation) decorSum++;
        }
        assert.equal(puzzle.reward.structure, noteSum);
        assert.equal(puzzle.reward.detail, restSum);
        assert.equal(puzzle.reward.connectors, connSum);
        assert.equal(puzzle.reward.decor, decorSum);

        // Full target reconstruction passes exact validation
        const ws = reconstructTargetWorkspace(puzzle);
        assert.equal(totalRemainingPieces(puzzle, ws), 0);
        const validation = validatePuzzle(puzzle, ws, 'exact');
        assert.equal(validation.ok, true, `${preset.id} ${meter} mask=${mask}: ${validation.summary}`);
      }
    }
  }
});

test('a generated cross-bar chain uses and scores one tie piece per adjacent pair', () => {
  const puzzle = generateCraftPuzzle(defaultCraftConfig(), seededRandom(18));
  const chain = deriveScore(puzzle.score).attacks.find(a => a.sources.length === 3);
  assert.ok(chain);
  assert.notEqual(chain.sources[0]!.measure, chain.sources[2]!.measure);
  const complete = reconstructTargetWorkspace(puzzle);
  assert.equal(complete.ties.length, 2);
  assert.equal(puzzle.pieces.find(p => p.key === 'mod:tie')?.count, 2);
  assert.deepEqual(validatePuzzle(puzzle, complete).earned, puzzle.reward);
  for (const tie of complete.ties) {
    const partial = must(removeTie(complete, tie.id));
    assert.equal(remainingPieceCounts(puzzle, partial)['mod:tie'], 1);
    assert.equal(attachTie(partial, puzzle, complete.ties[0]!.fromId, complete.ties[1]!.toId).ok, false);
    const result = validatePuzzle(puzzle, partial);
    assert.deepEqual(result.mismatches.map(m => m.kind), ['tie']);
    assert.deepEqual(result.earned, { ...puzzle.reward, connectors: puzzle.reward.connectors - 1 });
    assert.ok(validatePuzzle(puzzle, must(attachTie(partial, puzzle, tie.fromId, tie.toId))).ok);
  }
});

test('workspace state enforces overlaps, dot auto-shift, tie detachment, and palette restoration', () => {
  const customScore = score([
    {
      meter: [4, 4],
      notes: [
        note('quarter', { dots: 1 }),
        note('eighth'),
        note('quarter', { kind: 'rest' }),
        note('quarter', { tieNext: true }),
      ],
    },
    {
      meter: [4, 4],
      notes: [
        note('half'),
        note('quarter'),
        note('quarter'),
      ],
    },
  ]);

  const puzzle: CraftPuzzle = {
    id: 'test-ws',
    config: defaultCraftConfig(),
    score: customScore,
    meter: '4/4',
    expressions: {
      m1n1: { dynamic: 'mf', articulation: 'accent' },
      m2n2: { dynamic: 'p', articulation: 'staccato' },
    },
    pieces: [
      { key: 'note:half', category: 'note', count: 1 },
      { key: 'note:quarter', category: 'note', count: 4 },
      { key: 'note:eighth', category: 'note', count: 1 },
      { key: 'rest:quarter', category: 'rest', count: 1 },
      { key: 'mod:dot', category: 'modifier', count: 1 },
      { key: 'mod:tie', category: 'modifier', count: 1 },
      { key: 'dyn:p', category: 'expression', count: 1 },
      { key: 'dyn:mf', category: 'expression', count: 1 },
      { key: 'art:accent', category: 'expression', count: 1 },
      { key: 'art:staccato', category: 'expression', count: 1 },
    ],
    reward: { structure: 6, detail: 1, connectors: 2, decor: 4 },
    snapStep: fraction(1, 8),
  };

  let ws = createEmptyWorkspace();
  // Place quarter at 0 and quarter at 1/4, then attach dot to first quarter -> second shifts to 3/8!
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 0, fraction(0)));
  const q1 = ws.events[0]!.id;
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 0, fraction(1, 4)));
  const q2 = ws.events[1]!.id;

  // Overlap blocked
  const overlap = placeEvent(ws, puzzle, 'rest', 'quarter', 0, fraction(1, 8));
  assert.equal(overlap.ok, false);

  // Dot auto-shifts q2 from 1/4 to 3/8
  ws = must(attachDot(ws, puzzle, q1));
  assert.deepEqual(ws.events.find(e => e.id === q2)!.start, fraction(3, 8));

  // Cross-bar tie between m1 end (quarter at 3/4) and m2 start (half at 0)
  ws = must(moveEvent(ws, puzzle, q2, 0, fraction(3, 4)));
  ws = must(placeEvent(ws, puzzle, 'note', 'half', 1, fraction(0)));
  const h2 = ws.events.find(e => e.measure === 1)!.id;
  const pairs = adjacentTiePairs(ws, puzzle);
  const crossPair = pairs.find(p => p.from.id === q2 && p.to.id === h2);
  assert.ok(crossPair && crossPair.crossBar);

  ws = must(attachTie(ws, puzzle, q2, h2));
  assert.equal(ws.ties.length, 1);

  // Removing dot from q1 leaves q2 in place and keeps valid cross-bar tie
  ws = must(removeDot(ws, puzzle, q1));
  assert.equal(ws.ties.length, 1);

  // Moving q2 away breaks its cross-bar tie cleanly
  ws = must(moveEvent(ws, puzzle, q2, 0, fraction(1, 2)));
  assert.equal(ws.ties.length, 0);

  // Re-tie at 3/4, attach expressions, then remove event and verify palette restores completely
  ws = must(moveEvent(ws, puzzle, q2, 0, fraction(3, 4)));
  ws = must(attachTie(ws, puzzle, q2, h2));
  ws = must(attachDynamic(ws, puzzle, q1, 'mf'));
  ws = must(attachArticulation(ws, puzzle, q1, 'accent'));
  ws = must(attachDot(ws, puzzle, q1));

  ws = must(removeEvent(ws, q1));
  ws = must(removeEvent(ws, q2));
  assert.equal(removeTie(ws, 'nonexistent').ok, false);
  ws = must(removeEvent(ws, h2));

  const rem = remainingPieceCounts(puzzle, ws);
  assert.equal(rem['note:quarter'], 4);
  assert.equal(rem['note:half'], 1);
  assert.equal(rem['mod:dot'], 1);
  assert.equal(rem['mod:tie'], 1);
  assert.equal(rem['dyn:mf'], 1);
  assert.equal(rem['art:accent'], 1);

  // Staccato cannot attach to half notes or dotted quarter notes
  let staccatoWs = createEmptyWorkspace();
  staccatoWs = must(placeEvent(staccatoWs, puzzle, 'note', 'half', 1, fraction(0)));
  const halfId = staccatoWs.events[0]!.id;
  assert.equal(attachArticulation(staccatoWs, puzzle, halfId, 'staccato').ok, false);
  staccatoWs = must(placeEvent(staccatoWs, puzzle, 'note', 'quarter', 0, fraction(0)));
  const quarterId = staccatoWs.events[1]!.id;
  staccatoWs = must(attachArticulation(staccatoWs, puzzle, quarterId, 'staccato'));
  assert.equal(attachDot(staccatoWs, puzzle, quarterId).ok, false);
});

test('validator catches incomplete puzzles and reports rhythm, dot, tie, dynamic, and articulation mismatches', () => {
  const customScore = score([
    {
      meter: [4, 4],
      notes: [
        note('quarter', { dots: 1 }),
        note('eighth'),
        note('quarter', { kind: 'rest' }),
        note('quarter', { tieNext: true }),
      ],
    },
    {
      meter: [4, 4],
      notes: [
        note('half'),
        note('quarter'),
        note('quarter'),
      ],
    },
  ]);

  const puzzle: CraftPuzzle = {
    id: 'test-val',
    config: defaultCraftConfig(),
    score: customScore,
    meter: '4/4',
    expressions: {
      m1n1: { dynamic: 'f', articulation: 'accent' },
      m2n2: { dynamic: 'p', articulation: 'staccato' },
    },
    pieces: [
      { key: 'note:half', category: 'note', count: 1 },
      { key: 'note:quarter', category: 'note', count: 4 },
      { key: 'note:eighth', category: 'note', count: 1 },
      { key: 'rest:quarter', category: 'rest', count: 1 },
      { key: 'mod:dot', category: 'modifier', count: 1 },
      { key: 'mod:tie', category: 'modifier', count: 1 },
      { key: 'dyn:p', category: 'expression', count: 1 },
      { key: 'dyn:f', category: 'expression', count: 1 },
      { key: 'art:accent', category: 'expression', count: 1 },
      { key: 'art:staccato', category: 'expression', count: 1 },
    ],
    reward: { structure: 6, detail: 1, connectors: 2, decor: 4 },
    snapStep: fraction(1, 8),
  };

  // Incomplete check
  const emptyCheck = validatePuzzle(puzzle, createEmptyWorkspace());
  assert.equal(emptyCheck.ok, false);
  assert.equal(emptyCheck.unplacedCount, 13);
  assert.deepEqual(emptyCheck.earned, { structure: 0, detail: 0, connectors: 0, decor: 0 });

  // Exact match check
  const exactWs = reconstructTargetWorkspace(puzzle);
  const pass = validatePuzzle(puzzle, exactWs);
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.measureOk, [true, true]);
  assert.deepEqual(pass.earned, puzzle.reward);

  const baseOnly = validatePuzzle(puzzle, {
    ...exactWs,
    events: exactWs.events.map(({ dynamic, articulation, ...event }) => ({ ...event, dots: 0 })),
    ties: [],
  });
  assert.equal(baseOnly.ok, false);
  assert.deepEqual(baseOnly.earned, { structure: 6, detail: 1, connectors: 0, decor: 0 });

  // Swap dynamic positions (p on m1n1, f on m2n2) + swap tie to m2n1->m2n2
  let wrongWs = createEmptyWorkspace();
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'quarter', 0, fraction(0)));
  const e1 = wrongWs.events.at(-1)!.id;
  wrongWs = must(attachDot(wrongWs, puzzle, e1));
  wrongWs = must(attachDynamic(wrongWs, puzzle, e1, 'p'));
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'eighth', 0, fraction(3, 8)));
  const e2 = wrongWs.events.at(-1)!.id;
  wrongWs = must(attachArticulation(wrongWs, puzzle, e2, 'staccato'));
  wrongWs = must(placeEvent(wrongWs, puzzle, 'rest', 'quarter', 0, fraction(1, 2)));
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'half', 1, fraction(0)));
  const e5 = wrongWs.events.at(-1)!.id;
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'quarter', 1, fraction(1, 2)));
  const e6 = wrongWs.events.at(-1)!.id;
  wrongWs = must(attachDynamic(wrongWs, puzzle, e6, 'f'));
  wrongWs = must(attachArticulation(wrongWs, puzzle, e6, 'accent'));
  wrongWs = must(placeEvent(wrongWs, puzzle, 'note', 'quarter', 1, fraction(3, 4)));
  wrongWs = must(attachTie(wrongWs, puzzle, e5, e6));

  const wrongResult = validatePuzzle(puzzle, wrongWs);
  assert.equal(wrongResult.ok, false);
  assert.deepEqual(wrongResult.earned, { structure: 6, detail: 1, connectors: 1, decor: 0 });
  const kinds = new Set(wrongResult.mismatches.map(m => m.kind));
  assert.ok(kinds.has('dynamic'));
  assert.ok(kinds.has('articulation'));
  assert.ok(kinds.has('tie'));

  // Future equivalent timeline helper preserves inherited dynamic across tie
  const timeline = buildEffectiveTimeline(customScore, puzzle.expressions);
  assert.equal(timeline[0]!.dynamic, 'f');
  assert.equal(timeline[0]!.articulation, 'accent');
  assert.deepEqual(timeline[2]!.duration, fraction(3, 4));
  assert.equal(timeline[3]!.dynamic, 'p');
});

test('staff geometry places noteheads at onset, separates markings vertically, and spans ties notehead-to-notehead', () => {
  const customScore = score([
    {
      meter: [4, 4],
      notes: [
        note('half'),
        note('quarter'),
        note('quarter', { tieNext: true }),
      ],
    },
    {
      meter: [4, 4],
      notes: [
        note('quarter'),
        note('quarter', { dots: 1 }),
        note('eighth'),
        note('quarter'),
      ],
    },
  ]);

  const puzzle: CraftPuzzle = {
    id: 'test-staff-geom',
    config: defaultCraftConfig(),
    score: customScore,
    meter: '4/4',
    expressions: {
      m1n1: { dynamic: 'mf', articulation: 'accent' },
      m1n3: { dynamic: 'f', articulation: 'accent' },
      m2n1: { articulation: 'staccato' },
    },
    pieces: [
      { key: 'note:half', category: 'note', count: 1 },
      { key: 'note:quarter', category: 'note', count: 5 },
      { key: 'note:eighth', category: 'note', count: 1 },
      { key: 'mod:dot', category: 'modifier', count: 1 },
      { key: 'mod:tie', category: 'modifier', count: 1 },
      { key: 'dyn:mf', category: 'expression', count: 1 },
      { key: 'dyn:f', category: 'expression', count: 1 },
      { key: 'art:accent', category: 'expression', count: 2 },
      { key: 'art:staccato', category: 'expression', count: 1 },
    ],
    reward: { structure: 7, detail: 0, connectors: 2, decor: 5 },
    snapStep: fraction(1, 8),
  };

  let ws = createEmptyWorkspace();
  ws = must(placeEvent(ws, puzzle, 'note', 'half', 0, fraction(0)));
  const h1 = ws.events.at(-1)!;
  ws = must(attachDynamic(ws, puzzle, h1.id, 'mf'));
  ws = must(attachArticulation(ws, puzzle, h1.id, 'accent'));

  // Half note notehead is aligned at beat onset, well left of the half-note horizontal midpoint
  const halfSpan = eventSpanX(puzzle, h1);
  const halfNx = noteheadX(puzzle, ws.events.find(e => e.id === h1.id)!);
  assert.ok(halfNx < halfSpan.rawX + halfSpan.rawW * 0.25, 'Half notehead sits near beat onset, not box center');

  // Untied accent sits directly below notehead and clears the dynamic cleanly below it
  const untiedMarks = markGeometry(puzzle, ws, ws.events.find(e => e.id === h1.id)!);
  assert.ok(untiedMarks.articulation && untiedMarks.dynamic);
  assert.equal(untiedMarks.articulation.x, halfNx);
  assert.equal(untiedMarks.dynamic.x, halfNx);
  assert.ok(untiedMarks.dynamic.y - untiedMarks.articulation.y >= 20, 'Dynamic sits cleanly below accent');

  // Dotted quarter + within-bar and cross-bar ties
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 0, fraction(1, 2)));
  const q12 = ws.events.at(-1)!;
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  const q13Id = ws.events.at(-1)!.id;
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 1, fraction(0)));
  const q21Id = ws.events.at(-1)!.id;
  ws = must(placeEvent(ws, puzzle, 'note', 'quarter', 1, fraction(1, 4)));
  const q22Id = ws.events.at(-1)!.id;
  ws = must(attachDot(ws, puzzle, q22Id));
  ws = must(attachArticulation(ws, puzzle, q13Id, 'accent'));
  ws = must(attachDynamic(ws, puzzle, q13Id, 'f'));
  ws = must(attachArticulation(ws, puzzle, q21Id, 'staccato'));

  // Dot sits to the right of the dotted quarter notehead
  const q22Updated = ws.events.find(e => e.id === q22Id)!;
  const dotMarks = markGeometry(puzzle, ws, q22Updated);
  assert.ok(dotMarks.dot && dotMarks.dot.x > noteheadX(puzzle, q22Updated));

  // Cross-bar tie spans from m1 beat 4 notehead across center barline to m2 beat 1 notehead
  ws = must(attachTie(ws, puzzle, q13Id, q21Id));
  const q13Updated = ws.events.find(e => e.id === q13Id)!;
  const q21Updated = ws.events.find(e => e.id === q21Id)!;
  const crossTie = tieGeometry(puzzle, q13Updated, q21Updated);
  assert.ok(crossTie.x1 > noteheadX(puzzle, q13Updated));
  assert.ok(crossTie.x2 < noteheadX(puzzle, q21Updated));
  assert.ok(crossTie.midX > crossTie.x1 && crossTie.midX < crossTie.x2);

  // Tied note articulation drops lower than untied accent while still clearing dynamic below
  const tiedMarks = markGeometry(puzzle, ws, q13Updated);
  const q12Untied = markGeometry(puzzle, ws, q12);
  void q12Untied;
  assert.ok(tiedMarks.articulation && tiedMarks.dynamic);
  assert.ok(tiedMarks.articulation.y > untiedMarks.articulation.y, 'Tied articulation clears tie shoulders');
  assert.ok(tiedMarks.dynamic.y - tiedMarks.articulation.y >= 16);

  // Within-bar tie connects adjacent quarter notes in Measure 1 cleanly
  ws = must(removeTie(ws, ws.ties[0]!.id));
  ws = must(attachTie(ws, puzzle, q12.id, q13Id));
  const withinTie = tieGeometry(puzzle, ws.events.find(e => e.id === q12.id)!, q13Updated);
  assert.ok(withinTie.x2 - withinTie.x1 > 50);
  assert.ok(withinTie.pathD.startsWith('M '));
});

test('each house upgrade spends only its own recipe and requires the current tier', () => {
  for (const [tier, recipe] of houseRecipes.entries()) {
    const ready = { tier, materials: recipe.cost };
    assert.deepEqual(buildHouse(ready, tier), { tier: tier + 1, materials: zeroMaterials() });
    assert.equal(buildHouse(ready, tier + 1), ready);
    for (const { id } of materialCatalog) {
      if (!recipe.cost[id]) continue;
      const short = { tier, materials: { ...recipe.cost, [id]: recipe.cost[id] - 1 } };
      assert.equal(buildHouse(short, tier), short);
    }
  }
  const complete = { tier: houseRecipes.length, materials: zeroMaterials() };
  assert.equal(buildHouse(complete, complete.tier), complete);
});
