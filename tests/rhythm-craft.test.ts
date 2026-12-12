import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUpgradePath,
  craftPathIds,
  craftPaths,
  getItemLevel,
  getNextItemLevel,
  MAX_ITEM_LEVEL,
  missingMaterialsForUpgrade,
  parseSavedProgress,
  serializeProgress,
  upgradePath,
  upgradeReadiness,
  zeroPathLevels,
  type CraftProgress,
} from '../src/apps/rhythm-craft/crafting.ts';
import {
  crewBuildFrames,
  crewCelebrateGrid,
  getItemPixelGrid,
  itemArtworkGrids,
} from '../src/apps/rhythm-craft/art/index.ts';
import {
  CREW_BUILD_HEIGHT,
  CREW_BUILD_WIDTH,
  CREW_CELEBRATE_HEIGHT,
  CREW_CELEBRATE_WIDTH,
} from '../src/official/apps/rhythm-craft/art/crew.ts';
import {
  ART_HEIGHT,
  ART_WIDTH,
  gridToSvgMarkup,
  PALETTE,
} from '../src/apps/rhythm-craft/art/pixel-engine.ts';
import { materialCatalog, zeroMaterials } from '../src/apps/rhythm-craft/rewards.ts';
import { compare, fraction } from '../src/music/fraction.ts';
import { note, score } from '../src/music/measure.ts';
import { deriveScore } from '../src/music/score.ts';
import {
  compatibleMeters,
  configSuppliedMaterials,
  craftConfigForPreset,
  craftConfigFromGeneration,
  craftConfigToGeneration,
  craftPresets,
  defaultCraftConfig,
  effectiveConfigForBuildGoal,
  formatBuildGoalBoostNotice,
  formatPresetRestrictionNotice,
  hasReturningSoloSession,
  parseCraftEntryState,
  sanitizeSoloCraftConfig,
  unsuppliedMissingMaterials,
} from '../src/apps/rhythm-craft/config.ts';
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
  attachDotResolving,
  attachDynamic,
  attachTie,
  moveArticulation,
  moveDot,
  moveDynamic,
  moveEvent,
  moveOrSwapEvent,
  moveTie,
  placeEvent,
  placeOrReplaceEvent,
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
  const puzzle = generateCraftPuzzle({ ...craftConfigForPreset('uno-3'), meter: '4/4' }, seededRandom(18));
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

test('all four crafting paths define Level 0–5 with free Level 0 and independent upgrades', () => {
  assert.deepEqual(craftPaths.map(p => p.id), [...craftPathIds]);
  const expectedNames = {
    house: ['Basic Doghouse', 'Painted Doghouse', 'Deluxe Doghouse', 'Dog Cottage', 'Luxury Dog Villa', 'Uno Manor'],
    toy: ['Stick', 'Chew Bone', 'Tennis Ball', 'Squirrel Plushie', 'Treat Puzzle Toy', 'Automatic Ball Launcher'],
    food: ['Plastic Bowls', 'Matching Bowls', 'Raised Feeder', 'Automatic Feeder', 'Deluxe Feeding Station', 'Doggy Diner'],
    bed: ['Blanket', 'Cushion', 'Bolstered Dog Bed', 'Orthopedic Bed', 'Luxury Four-Poster Bed', 'Royal Throne'],
  } as const;

  for (const path of craftPaths) {
    assert.equal(path.levels.length, MAX_ITEM_LEVEL + 1);
    assert.deepEqual(path.levels.map(l => l.name), [...expectedNames[path.id]]);
    assert.deepEqual(path.levels[0]!.cost, zeroMaterials());

    for (let level = 0; level < MAX_ITEM_LEVEL; level++) {
      const next = getNextItemLevel(path.id, level);
      assert.ok(next);
      assert.equal(next.level, level + 1);

      const otherLevels = { ...zeroPathLevels(), [path.id]: level, bed: path.id === 'bed' ? level : 3 };
      const ready = { levels: otherLevels, materials: next.cost };
      assert.equal(canUpgradePath(ready, path.id), true);

      const upgraded = upgradePath(ready, path.id, level);
      assert.deepEqual(upgraded.materials, zeroMaterials());
      assert.equal(upgraded.levels[path.id], level + 1);
      for (const otherId of craftPathIds) {
        if (otherId !== path.id) {
          assert.equal(upgraded.levels[otherId], otherLevels[otherId], 'Upgrading one path leaves others unchanged');
        }
      }

      // Guard against stale expectedLevel
      assert.equal(upgradePath(ready, path.id, level + 1), ready);

      // Guard against material shortage
      for (const { id: matId } of materialCatalog) {
        if (!next.cost[matId]) continue;
        const short: CraftProgress = {
          levels: otherLevels,
          materials: { ...next.cost, [matId]: next.cost[matId] - 1 },
        };
        assert.equal(canUpgradePath(short, path.id), false);
        assert.equal(upgradePath(short, path.id, level), short);
      }
    }

    const maxed = { levels: { ...zeroPathLevels(), [path.id]: MAX_ITEM_LEVEL }, materials: { structure: 99, detail: 99, connectors: 99, decor: 99 } };
    assert.equal(getNextItemLevel(path.id, MAX_ITEM_LEVEL), null);
    assert.equal(canUpgradePath(maxed, path.id), false);
    assert.equal(upgradePath(maxed, path.id, MAX_ITEM_LEVEL), maxed);
  }
});

test('upgradeReadiness and missingMaterialsForUpgrade track partial and complete affordability', () => {
  const progress = {
    levels: { house: 1, toy: 0, food: 5, bed: 2 },
    materials: { structure: 5, detail: 0, connectors: 0, decor: 0 },
  };
  // House Level 1 -> 2 costs structure 7, detail 1
  const houseReady = upgradeReadiness(progress, 'house');
  assert.equal(houseReady.have, 5);
  assert.equal(houseReady.total, 8);
  assert.equal(houseReady.ready, false);
  assert.equal(houseReady.maxed, false);
  assert.deepEqual(missingMaterialsForUpgrade(progress, 'house'), {
    structure: 2,
    detail: 1,
    connectors: 0,
    decor: 0,
  });

  // Toy Level 0 -> 1 costs structure 4
  const toyReady = upgradeReadiness(progress, 'toy');
  assert.equal(toyReady.have, 4);
  assert.equal(toyReady.total, 4);
  assert.equal(toyReady.ready, true);
  assert.equal(toyReady.maxed, false);
  assert.deepEqual(missingMaterialsForUpgrade(progress, 'toy'), zeroMaterials());

  // Food Level 5 is maxed
  const foodReady = upgradeReadiness(progress, 'food');
  assert.equal(foodReady.maxed, true);
  assert.equal(foodReady.ready, false);
  assert.equal(foodReady.ratio, 1);
});

test('parseSavedProgress migrates legacy house tier & wallet safely and round-trips multi-path progress', () => {
  // Fresh empty or malformed storage starts all four paths at Level 0 with zero materials
  for (const blank of [undefined, null, {}, [], 'bad', 42]) {
    assert.deepEqual(parseSavedProgress(blank), {
      levels: zeroPathLevels(),
      materials: zeroMaterials(),
    });
  }

  // Legacy house-only save with tier & materials migrates cleanly
  const legacyWithTier = parseSavedProgress({
    structure: 18,
    detail: 2,
    connectors: 4,
    decor: 1,
    tier: 2,
  });
  assert.deepEqual(legacyWithTier, {
    levels: { house: 2, toy: 0, food: 0, bed: 0 },
    materials: { structure: 18, detail: 2, connectors: 4, decor: 1 },
  });

  // Legacy wallet-only save without tier starts all items at Level 0 while preserving materials
  const legacyWallet = parseSavedProgress({
    structure: 12,
    detail: 3,
    connectors: 1,
    decor: 0,
  });
  assert.deepEqual(legacyWallet, {
    levels: { house: 0, toy: 0, food: 0, bed: 0 },
    materials: { structure: 12, detail: 3, connectors: 1, decor: 0 },
  });

  // Multi-path serialization round-trip preserves materials, levels, and legacy tier mirror
  const multi = {
    levels: { house: 4, toy: 3, food: 5, bed: 1 },
    materials: { structure: 10, detail: 4, connectors: 2, decor: 7 },
  };
  const serialized = JSON.parse(serializeProgress(multi));
  assert.equal(serialized.tier, 4);
  assert.deepEqual(parseSavedProgress(serialized), multi);

  // Out-of-range / non-integer values are sanitized cleanly
  const sanitized = parseSavedProgress({
    structure: -5,
    detail: 2.5,
    connectors: 3,
    decor: 1,
    tier: 99,
    levels: { house: -1, toy: 2.2, food: 4, bed: 'max' },
  });
  assert.deepEqual(sanitized, {
    levels: { house: 0, toy: 0, food: 4, bed: 0 },
    materials: { structure: 0, detail: 0, connectors: 3, decor: 1 },
  });
});

test('all 24 item pixel-art grids are valid 48x36 crisp-rect SVGs, visually distinct, and obey item rules', () => {
  const seen = new Set<string>();
  for (const pathId of craftPathIds) {
    assert.equal(itemArtworkGrids[pathId].length, MAX_ITEM_LEVEL + 1);
    for (let level = 0; level <= MAX_ITEM_LEVEL; level++) {
      const grid = getItemPixelGrid(pathId, level);
      assert.equal(grid.length, ART_HEIGHT, `${pathId} level ${level} height`);
      for (const row of grid) {
        assert.equal(row.length, ART_WIDTH, `${pathId} level ${level} width`);
        for (const ch of row) {
          assert.ok(ch === '.' || Object.hasOwn(PALETTE, ch), `Invalid palette key "${ch}" in ${pathId} L${level}`);
        }
      }
      const signature = grid.join('\n');
      assert.equal(seen.has(signature), false, `${pathId} level ${level} must be visually distinct`);
      seen.add(signature);

      const svgMarkup = gridToSvgMarkup(grid);
      assert.ok(svgMarkup.includes(`viewBox="0 0 ${ART_WIDTH} ${ART_HEIGHT}"`));
      assert.ok(svgMarkup.includes('shape-rendering="crispEdges"'));
      assert.ok(svgMarkup.includes('<rect '));
      assert.equal(svgMarkup.includes('<path'), false);
      assert.equal(svgMarkup.includes('<circle'), false);
    }
  }

  // Food Level 0 (Plastic Bowls) must strictly have no colored trim, paw prints, or decorative hues
  assert.equal(getItemLevel('food', 0).name, 'Plastic Bowls');
  const forbiddenFood0Keys = new Set(['e', 'a', 'E', 'p', 'P', 'v', 'r', 'R', 'o', 'y', 'Y', 'h', 'T', 't', 'g', 'G', 'l', 'q', 'Q', 'f']);
  for (const row of getItemPixelGrid('food', 0)) {
    for (const ch of row) {
      assert.equal(forbiddenFood0Keys.has(ch), false, `Food L0 plastic bowls must not use decorative key "${ch}"`);
    }
  }
});

test('crew pixel-art frames (4x 64x36 build scenes + 64x16 celebration strip) are valid distinct crisp SVGs', () => {
  assert.equal(crewBuildFrames.length, 4);
  const frameSigs = new Set<string>();
  for (const [idx, grid] of crewBuildFrames.entries()) {
    assert.equal(grid.length, CREW_BUILD_HEIGHT, `crew frame ${idx} height`);
    let hasOrangeVest = false;
    let hasYellowHat = false;
    let hasSteelHammer = false;
    for (const row of grid) {
      assert.equal(row.length, CREW_BUILD_WIDTH, `crew frame ${idx} width`);
      for (const ch of row) {
        assert.ok(ch === '.' || Object.hasOwn(PALETTE, ch), `Invalid palette key "${ch}" in crew frame ${idx}`);
        if (ch === 'o') hasOrangeVest = true;
        if (ch === 'y') hasYellowHat = true;
        if (ch === 'S') hasSteelHammer = true;
      }
    }
    assert.ok(hasOrangeVest, `crew frame ${idx} uses orange safety vest color`);
    assert.ok(hasYellowHat, `crew frame ${idx} uses yellow hard hat color`);
    assert.ok(hasSteelHammer, `crew frame ${idx} includes hammer steel color`);
    const sig = grid.join('\n');
    assert.equal(frameSigs.has(sig), false, `crew frame ${idx} must be distinct`);
    frameSigs.add(sig);

    const svg = gridToSvgMarkup(grid);
    assert.ok(svg.includes(`viewBox="0 0 ${CREW_BUILD_WIDTH} ${CREW_BUILD_HEIGHT}"`));
    assert.ok(svg.includes('shape-rendering="crispEdges"'));
    assert.ok(svg.includes('<rect '));
  }

  assert.equal(crewCelebrateGrid.length, CREW_CELEBRATE_HEIGHT);
  for (const row of crewCelebrateGrid) {
    assert.equal(row.length, CREW_CELEBRATE_WIDTH);
    for (const ch of row) {
      assert.ok(ch === '.' || Object.hasOwn(PALETTE, ch), `Invalid palette key "${ch}" in crew celebrate strip`);
    }
  }
  const celebrateSvg = gridToSvgMarkup(crewCelebrateGrid);
  assert.ok(celebrateSvg.includes(`viewBox="0 0 ${CREW_CELEBRATE_WIDTH} ${CREW_CELEBRATE_HEIGHT}"`));
  assert.ok(celebrateSvg.includes('shape-rendering="crispEdges"'));
});

test('preset recipes accurately govern generated vocabulary, meters, elements, and material supply', () => {
  const rand = seededRandom(9001);
  for (const preset of craftPresets) {
    const cfg = craftConfigForPreset(preset.id);
    assert.equal(cfg.meter, 'auto');
    const seenMeters = new Set<string>();

    for (let i = 0; i < 12; i++) {
      const puzzle = generateCraftPuzzle(cfg, rand);
      seenMeters.add(puzzle.meter);
      assert.ok(compatibleMeters(preset.id).includes(puzzle.meter));
      const derived = deriveScore(puzzle.score);

      for (const sym of derived.symbols) {
        assert.equal(sym.source.timeModification, undefined, `${preset.id} omits tuplets`);
        if (!preset.elements.dots) assert.equal(sym.source.dots, 0, `${preset.id} omits dots`);
        if (!preset.elements.ties) assert.equal(sym.source.tieNext, false, `${preset.id} omits ties`);
        const expr = puzzle.expressions[sym.source.id];
        if (!preset.elements.dynamics) assert.equal(expr?.dynamic, undefined, `${preset.id} omits dynamics`);
        if (!preset.elements.articulations) {
          assert.equal(expr?.articulation, undefined, `${preset.id} omits articulations`);
        }
        if (preset.id === 'uno-1') {
          assert.ok(['quarter', 'half'].includes(sym.source.type));
          if (sym.source.kind === 'rest') assert.equal(sym.source.type, 'quarter');
        }
      }
    }

    const supplied = configSuppliedMaterials(cfg);
    assert.equal(supplied.structure, true);
    assert.equal(supplied.detail, true);
    if (preset.id === 'uno-1') {
      assert.deepEqual(supplied, { structure: true, detail: true, connectors: false, decor: false });
    } else if (preset.id === 'uno-2') {
      assert.deepEqual(supplied, { structure: true, detail: true, connectors: false, decor: true });
    } else {
      assert.deepEqual(supplied, { structure: true, detail: true, connectors: true, decor: true });
    }
  }
});

test('unsuppliedMissingMaterials accounts for preset supply and already-owned wallet materials', () => {
  const fresh: CraftProgress = { levels: zeroPathLevels(), materials: zeroMaterials() };
  const uno1 = craftConfigForPreset('uno-1');
  const uno2 = craftConfigForPreset('uno-2');
  const uno3 = craftConfigForPreset('uno-3');

  // Fresh save (Level 0 -> Level 1 only needs Structure) has zero warnings on any preset
  for (const pathId of craftPathIds) {
    assert.deepEqual(unsuppliedMissingMaterials(fresh, pathId, uno1), []);
  }

  // Toy Level 2 -> 3 costs { structure: 9, detail: 1, connectors: 2, decor: 2 }
  const toyLevel2: CraftProgress = {
    levels: { house: 0, toy: 2, food: 0, bed: 0 },
    materials: zeroMaterials(),
  };
  assert.deepEqual(unsuppliedMissingMaterials(toyLevel2, 'toy', uno1), ['connectors', 'decor']);
  assert.match(
    formatPresetRestrictionNotice('uno-1', ['connectors', 'decor']),
    /Needs Connectors & Decor — Uno1 doesn’t include/,
  );
  assert.deepEqual(unsuppliedMissingMaterials(toyLevel2, 'toy', uno2), ['connectors']);
  assert.deepEqual(unsuppliedMissingMaterials(toyLevel2, 'toy', uno3), []);

  // When student already owns required Connectors and Decor, warning clears even on Uno1
  const alreadyOwned: CraftProgress = {
    levels: { house: 0, toy: 2, food: 0, bed: 0 },
    materials: { structure: 3, detail: 0, connectors: 2, decor: 2 },
  };
  assert.deepEqual(unsuppliedMissingMaterials(alreadyOwned, 'toy', uno1), []);
});

test('entry state persistence and solo preset config sanitization behave safely across legacy and fresh data', () => {
  assert.deepEqual(parseCraftEntryState(null), { walkthroughDismissed: false });
  assert.equal(hasReturningSoloSession({ presetId: 'uno-1', walkthroughDismissed: false }), false);
  assert.equal(hasReturningSoloSession({ buildGoal: 'toy', walkthroughDismissed: true }), false);
  assert.equal(
    hasReturningSoloSession({ presetId: 'uno-2', buildGoal: 'food', walkthroughDismissed: true }),
    true,
  );

  // Invalid fields sanitize cleanly
  assert.deepEqual(
    parseCraftEntryState({ presetId: 'invalid', buildGoal: 'rocket', walkthroughDismissed: 'yes' }),
    { walkthroughDismissed: false },
  );

  // Legacy solo config with disabled element toggles still resolves to the full Uno3 recipe
  const migrated = sanitizeSoloCraftConfig({
    presetId: 'uno-3',
    meter: '4/4',
    elements: { notes: true, rests: false, dots: false, ties: false, dynamics: false, articulations: false },
  });
  assert.deepEqual(migrated, craftConfigForPreset('uno-3'));
});

test('effectiveConfigForBuildGoal exceeds preset only when active upgrade still needs unsupplied materials', () => {
  const rand = seededRandom(5511);
  const uno1 = craftConfigForPreset('uno-1');
  const fresh: CraftProgress = { levels: zeroPathLevels(), materials: zeroMaterials() };

  // Level 0 -> 1 needs Structure only: no boost on Uno1
  for (const pathId of craftPathIds) {
    const res = effectiveConfigForBuildGoal(uno1, fresh, pathId);
    assert.deepEqual(res.addedMaterials, []);
    assert.deepEqual(res.config, uno1);
  }

  // Toy Level 2 -> 3 (Squirrel Plushie) needs Connectors & Decor not in Uno1
  const toyLevel2: CraftProgress = {
    levels: { house: 0, toy: 2, food: 0, bed: 0 },
    materials: zeroMaterials(),
  };
  const boosted = effectiveConfigForBuildGoal(uno1, toyLevel2, 'toy');
  assert.deepEqual(boosted.addedMaterials, ['connectors', 'decor']);
  assert.equal(boosted.config.elements.dots, true);
  assert.equal(boosted.config.elements.ties, true);
  assert.equal(boosted.config.elements.dynamics, true);
  assert.equal(boosted.config.elements.articulations, true);
  assert.match(
    formatBuildGoalBoostNotice('Squirrel Plushie', boosted),
    /^For Squirrel Plushie, puzzles also add dots & ties and dynamics & articulations so you can earn Connectors & Decor/,
  );

  // Boosted puzzles reliably produce the needed Connectors and Decor rewards
  const boostedPuzzles = Array.from({ length: 6 }, () => generateCraftPuzzle(boosted.config, rand));
  assert.ok(boostedPuzzles.some(p => p.reward.connectors > 0), 'Boosted Uno1 supplies Connectors');
  assert.ok(boostedPuzzles.every(p => p.reward.decor > 0), 'Boosted Uno1 supplies Decor');

  // If student already owns enough Connectors & Decor, Uno1 stays unboosted
  const alreadyOwned: CraftProgress = {
    levels: { house: 0, toy: 2, food: 0, bed: 0 },
    materials: { structure: 0, detail: 0, connectors: 2, decor: 2 },
  };
  assert.deepEqual(effectiveConfigForBuildGoal(uno1, alreadyOwned, 'toy').addedMaterials, []);

  // Sparse custom quarter-note-only config boosts Rests, Dots/Ties, and Expressions when needed
  const sparseCustom = craftConfigFromGeneration(
    {
      meters: ['4/4'],
      measures: 2,
      ingredients: ['quarter'],
      allowUnintuitiveNotation: false,
      ties: false,
      syncopation: false,
      teachingPreset: { id: 'uno-1', version: 2, customized: true },
    },
    { dynamics: false, articulations: false },
  );
  const sparseBoosted = effectiveConfigForBuildGoal(sparseCustom, toyLevel2, 'toy');
  assert.deepEqual(sparseBoosted.addedMaterials, ['detail', 'connectors', 'decor']);
  const sparsePuzzles = Array.from({ length: 6 }, () => generateCraftPuzzle(sparseBoosted.config, rand));
  assert.ok(sparsePuzzles.some(p => p.reward.detail > 0), 'Boosted sparse custom supplies Detail');
  assert.ok(sparsePuzzles.some(p => p.reward.connectors > 0), 'Boosted sparse custom supplies Connectors');
  assert.ok(sparsePuzzles.every(p => p.reward.decor > 0), 'Boosted sparse custom supplies Decor');
});

test('craftConfigToGeneration and craftConfigFromGeneration round-trip presets and strip unsupported custom pieces', () => {
  const uno1Gen = craftConfigToGeneration(craftConfigForPreset('uno-1'));
  assert.deepEqual(
    craftConfigFromGeneration(uno1Gen, { dynamics: false, articulations: false }),
    craftConfigForPreset('uno-1'),
  );

  // Pure Uno5 strips triplet-eighth & dotted-quarter-rest while keeping clean preset identity
  const uno5Gen = craftConfigToGeneration(craftConfigForPreset('uno-5'));
  assert.equal(uno5Gen.ingredients.includes('triplet-eighth'), false);
  assert.equal(uno5Gen.ingredients.includes('dotted-quarter-rest'), false);
  assert.deepEqual(
    craftConfigFromGeneration(uno5Gen, { dynamics: true, articulations: true }),
    craftConfigForPreset('uno-5'),
  );

  // Customized rhythm with unsupported items sanitizes cleanly and survives solo reload
  const customCfg = craftConfigFromGeneration(
    {
      meters: ['3/4', '4/4'],
      measures: 4,
      ingredients: ['quarter', 'eighth', 'triplet-eighth', 'dotted-quarter-rest'],
      allowUnintuitiveNotation: false,
      ties: true,
      syncopation: false,
      teachingPreset: { id: 'uno-2', version: 2, customized: true },
    },
    { dynamics: true, articulations: true },
  );
  assert.equal(customCfg.generation?.measures, 2);
  assert.equal(customCfg.generation?.ingredients.includes('triplet-eighth'), false);
  assert.equal(customCfg.generation?.ingredients.includes('dotted-quarter-rest'), false);
  assert.deepEqual(sanitizeSoloCraftConfig(customCfg), customCfg);
});

function buildEditingPuzzle(): CraftPuzzle {
  const customScore = score([
    {
      meter: [4, 4],
      notes: [
        note('quarter', { dots: 1 }),
        note('eighth'),
        note('quarter'),
        note('quarter'),
      ],
    },
    {
      meter: [4, 4],
      notes: [
        note('half'),
        note('quarter', { kind: 'rest' }),
        note('quarter'),
      ],
    },
  ]);
  return {
    id: 'test-editing',
    config: defaultCraftConfig(),
    score: customScore,
    meter: '4/4',
    expressions: {},
    pieces: [
      { key: 'note:whole', category: 'note', count: 1 },
      { key: 'note:half', category: 'note', count: 2 },
      { key: 'note:quarter', category: 'note', count: 5 },
      { key: 'note:eighth', category: 'note', count: 2 },
      { key: 'note:16th', category: 'note', count: 2 },
      { key: 'rest:quarter', category: 'rest', count: 2 },
      { key: 'mod:dot', category: 'modifier', count: 1 },
      { key: 'mod:tie', category: 'modifier', count: 1 },
      { key: 'dyn:p', category: 'expression', count: 1 },
      { key: 'dyn:mf', category: 'expression', count: 1 },
      { key: 'dyn:f', category: 'expression', count: 1 },
      { key: 'art:accent', category: 'expression', count: 1 },
      { key: 'art:staccato', category: 'expression', count: 1 },
    ],
    reward: { structure: 12, detail: 2, connectors: 2, decor: 5 },
    snapStep: fraction(1, 16),
  };
}

function assertInventoryConserved(puzzle: CraftPuzzle, ws: WorkspaceState) {
  const rem = remainingPieceCounts(puzzle, ws);
  for (const [k, count] of Object.entries(rem)) {
    assert.ok(count >= 0, `Remaining count for ${k} must never go negative (got ${count})`);
  }
  let cleared = ws;
  for (const ev of ws.events) {
    cleared = must(removeEvent(cleared, ev.id));
  }
  const restored = remainingPieceCounts(puzzle, cleared);
  for (const spec of puzzle.pieces) {
    assert.equal(restored[spec.key], spec.count, `Restored count for ${spec.key}`);
  }
}

test('placeOrReplaceEvent handles no-ops, compatible treatment retention, tie survival, and multi-overlap cleanup', () => {
  const puzzle = buildEditingPuzzle();
  let ws = createEmptyWorkspace();

  // Empty placement
  const p0 = placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(0));
  assert.equal(p0.ok, true);
  assert.equal(p0.ok && p0.changed, true);
  assert.equal(p0.ok && p0.mode, 'place');
  ws = must(p0);
  const q1Id = ws.events[0]!.id;

  // Same-type placement at same spot is a no-op
  const noop = placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(0));
  assert.equal(noop.ok, true);
  assert.equal(noop.ok && noop.changed, false);

  // Place quarter at 1/4 tied to q1, and quarter at 1/2 with mf + staccato
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(1, 4)));
  const q2Id = ws.events[1]!.id;
  ws = must(attachTie(ws, puzzle, q1Id, q2Id));
  ws = must(attachDynamic(ws, puzzle, q2Id, 'mf'));
  ws = must(attachArticulation(ws, puzzle, q2Id, 'staccato'));

  // Replace q2 (quarter) with eighth: staccato is <= quarter so BOTH dynamic and staccato stay, AND incoming tie q1->q2 survives!
  const q2ToEighth = placeOrReplaceEvent(ws, puzzle, 'note', 'eighth', 0, fraction(1, 4));
  assert.equal(q2ToEighth.ok, true);
  assert.equal(q2ToEighth.ok && q2ToEighth.changed, true);
  assert.equal(q2ToEighth.ok && q2ToEighth.mode, 'replace');
  ws = must(q2ToEighth);
  const updatedQ2 = ws.events.find(e => e.id === q2Id)!;
  assert.equal(updatedQ2.type, 'eighth');
  assert.equal(updatedQ2.dynamic, 'mf');
  assert.equal(updatedQ2.articulation, 'staccato');
  assert.equal(ws.ties.length, 1, 'Incoming tie survives when start remains contiguous');

  // Replace updatedQ2 (eighth) with half: keeps mf, strips incompatible staccato, keeps incoming tie q1->updatedQ2
  const eighthToHalf = placeOrReplaceEvent(ws, puzzle, 'note', 'half', 0, fraction(1, 4));
  assert.equal(eighthToHalf.ok, true);
  assert.equal(eighthToHalf.ok && eighthToHalf.detail?.removedMarks[0]?.mark, 'articulation');
  assert.ok(eighthToHalf.ok && eighthToHalf.detail?.returnedLabels.includes('staccato'));
  ws = must(eighthToHalf);
  const halfUpdated = ws.events.find(e => e.id === q2Id)!;
  assert.equal(halfUpdated.type, 'half');
  assert.equal(halfUpdated.dynamic, 'mf');
  assert.equal(halfUpdated.articulation, undefined);
  assert.equal(ws.ties.length, 1);

  // Replace note with rest returns dynamic & tie cleanly
  const noteToRest = placeOrReplaceEvent(ws, puzzle, 'rest', 'quarter', 0, fraction(1, 4));
  assert.equal(noteToRest.ok, true);
  assert.equal(noteToRest.ok && noteToRest.mode, 'replace');
  assert.ok(noteToRest.ok && noteToRest.detail?.returnedLabels.includes('mf'));
  assert.ok(noteToRest.ok && noteToRest.detail?.returnedLabels.includes('tie'));
  ws = must(noteToRest);
  assert.equal(ws.ties.length, 0);

  // Replace note having dot & accent with half strips dot & keeps accent
  ws = must(attachDotResolving(ws, puzzle, q1Id));
  ws = must(attachArticulation(ws, puzzle, q1Id, 'accent'));
  const dottedToHalf = placeOrReplaceEvent(ws, puzzle, 'note', 'half', 0, fraction(0));
  assert.equal(dottedToHalf.ok, true);
  assert.deepEqual(dottedToHalf.ok && dottedToHalf.detail?.removedEventIds.length, 2);
  assert.ok(dottedToHalf.ok && dottedToHalf.detail?.returnedLabels.includes('dot'));
  assert.ok(dottedToHalf.ok && dottedToHalf.detail?.returnedLabels.includes('Quarter Note'));
  assert.ok(dottedToHalf.ok && dottedToHalf.detail?.returnedLabels.includes('Quarter Rest'));
  ws = must(dottedToHalf);
  const q1AsHalf = ws.events.find(e => e.id === q1Id)!;
  assert.equal(q1AsHalf.type, 'half');
  assert.equal(q1AsHalf.dots, 0);
  assert.equal(q1AsHalf.articulation, 'accent');

  // Overlapping two notes with a wider note reports both in removedEventIds & returnedLabels
  let wideWs = createEmptyWorkspace();
  wideWs = must(placeOrReplaceEvent(wideWs, puzzle, 'note', 'quarter', 1, fraction(0)));
  wideWs = must(placeOrReplaceEvent(wideWs, puzzle, 'note', 'quarter', 1, fraction(1, 4)));
  const idA = wideWs.events[0]!.id;
  const idB = wideWs.events[1]!.id;
  const wideRes = placeOrReplaceEvent(wideWs, puzzle, 'note', 'half', 1, fraction(0));
  assert.equal(wideRes.ok, true);
  assert.deepEqual(wideRes.ok && wideRes.detail?.removedEventIds, [idA, idB]);
  assert.deepEqual(wideRes.ok && wideRes.detail?.returnedLabels, ['Quarter Note', 'Quarter Note']);
  wideWs = must(wideRes);
  assert.equal(wideWs.events.length, 1);

  assertInventoryConserved(puzzle, ws);
  assertInventoryConserved(puzzle, wideWs);
});

test('moveOrSwapEvent supports self-nudging, same-duration swaps, adjacent flips, and conflict cleanup', () => {
  const puzzle = buildEditingPuzzle();
  let ws = createEmptyWorkspace();

  // Self-overlap nudge: Half note at 0 -> Beat 2 (1/4)
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'half', 0, fraction(0)));
  const hId = ws.events[0]!.id;
  const sameSpot = moveOrSwapEvent(ws, puzzle, hId, 0, fraction(0));
  assert.equal(sameSpot.ok, true);
  assert.equal(sameSpot.ok && sameSpot.changed, false);

  ws = must(moveOrSwapEvent(ws, puzzle, hId, 0, fraction(1, 4)));
  assert.deepEqual(ws.events.find(e => e.id === hId)!.start, fraction(1, 4));
  ws = must(moveOrSwapEvent(ws, puzzle, hId, 0, fraction(0)));

  // Adjacent flip: [Half at 0][Quarter at 1/2][Quarter at 3/4] -> flip Half & first Quarter leaving Beat 4 untouched
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(1, 2)));
  const q1Id = ws.events[1]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  const q2Id = ws.events[2]!.id;

  const flipHover = moveOrSwapEvent(ws, puzzle, hId, 0, fraction(1, 2), q1Id);
  assert.equal(flipHover.ok, true);
  assert.equal(flipHover.ok && flipHover.mode, 'swap');
  ws = must(flipHover);
  assert.deepEqual(ws.events.find(e => e.id === q1Id)!.start, fraction(0));
  assert.deepEqual(ws.events.find(e => e.id === hId)!.start, fraction(1, 4));
  assert.deepEqual(ws.events.find(e => e.id === q2Id)!.start, fraction(3, 4));

  // Nudge flip back: move Half from 1/4 to 0 -> flips [Q][H][Q] -> [H][Q][Q]
  const flipNudge = moveOrSwapEvent(ws, puzzle, hId, 0, fraction(0));
  assert.equal(flipNudge.ok, true);
  assert.equal(flipNudge.ok && flipNudge.mode, 'swap');
  ws = must(flipNudge);
  assert.deepEqual(ws.events.find(e => e.id === hId)!.start, fraction(0));
  assert.deepEqual(ws.events.find(e => e.id === q1Id)!.start, fraction(1, 2));
  assert.deepEqual(ws.events.find(e => e.id === q2Id)!.start, fraction(3, 4));

  // Same-duration swap across measures even when palette remaining for rest:quarter / note:quarter is low/0
  ws = must(placeOrReplaceEvent(ws, puzzle, 'rest', 'quarter', 1, fraction(0)));
  const rId = ws.events.find(e => e.kind === 'rest')!.id;
  const crossSwap = moveOrSwapEvent(ws, puzzle, q1Id, 1, fraction(0), rId);
  assert.equal(crossSwap.ok, true);
  assert.equal(crossSwap.ok && crossSwap.mode, 'swap');
  ws = must(crossSwap);
  assert.equal(ws.events.find(e => e.id === q1Id)!.measure, 1);
  assert.deepEqual(ws.events.find(e => e.id === q1Id)!.start, fraction(0));
  assert.equal(ws.events.find(e => e.id === rId)!.measure, 0);
  assert.deepEqual(ws.events.find(e => e.id === rId)!.start, fraction(1, 2));

  // Non-swappable collision removes collided piece(s) and reports them
  const collideRes = moveOrSwapEvent(ws, puzzle, hId, 0, fraction(1, 2));
  assert.equal(collideRes.ok, true);
  assert.equal(collideRes.ok && collideRes.mode, 'replace');
  assert.deepEqual(collideRes.ok && collideRes.detail?.removedEventIds, [rId, q2Id]);
  ws = must(collideRes);
  assert.equal(ws.events.filter(e => e.measure === 0).length, 1);

  assertInventoryConserved(puzzle, ws);
});

test('attachDotResolving and moveDot handle full-bar compaction, sparse bars, staccato conflicts, and cross-bar moves', () => {
  const puzzle = buildEditingPuzzle();

  // Full bar: [Q.][Q][E][Q] with palette mod:dot === 0 -> moveDot Q1 -> Q2 compacts cleanly to [Q][Q.][E][Q]
  let ws = createEmptyWorkspace();
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(0)));
  const q1 = ws.events[0]!.id;
  ws = must(attachDotResolving(ws, puzzle, q1));
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(3, 8)));
  const q2 = ws.events[1]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'eighth', 0, fraction(5, 8)));
  const e3 = ws.events[2]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  const q4 = ws.events[3]!.id;

  assert.equal(remainingPieceCounts(puzzle, ws)['mod:dot'], 0);
  const moveRight = moveDot(ws, puzzle, q1, q2);
  assert.equal(moveRight.ok, true);
  assert.equal(moveRight.ok && moveRight.mode, 'move');
  ws = must(moveRight);
  assert.equal(ws.events.find(e => e.id === q1)!.dots, 0);
  assert.equal(ws.events.find(e => e.id === q2)!.dots, 1);
  assert.deepEqual(ws.events.find(e => e.id === q2)!.start, fraction(1, 4));
  assert.deepEqual(ws.events.find(e => e.id === e3)!.start, fraction(5, 8));
  assert.deepEqual(ws.events.find(e => e.id === q4)!.start, fraction(3, 4));

  // Right-to-left: [Q][Q.][E][Q] -> [Q.][Q][E][Q]
  const moveLeft = moveDot(ws, puzzle, q2, q1);
  assert.equal(moveLeft.ok, true);
  ws = must(moveLeft);
  assert.equal(ws.events.find(e => e.id === q1)!.dots, 1);
  assert.equal(ws.events.find(e => e.id === q2)!.dots, 0);
  assert.deepEqual(ws.events.find(e => e.id === q2)!.start, fraction(3, 8));

  // Sparse bar: [Q. at 0][gap][Q at 1/2] keeps Q2 anchored at 1/2
  let sparseWs = createEmptyWorkspace();
  sparseWs = must(placeOrReplaceEvent(sparseWs, puzzle, 'note', 'quarter', 0, fraction(0)));
  const sq1 = sparseWs.events[0]!.id;
  sparseWs = must(attachDotResolving(sparseWs, puzzle, sq1));
  sparseWs = must(placeOrReplaceEvent(sparseWs, puzzle, 'note', 'quarter', 0, fraction(1, 2)));
  const sq2 = sparseWs.events[1]!.id;
  sparseWs = must(moveDot(sparseWs, puzzle, sq1, sq2));
  assert.equal(sparseWs.events.find(e => e.id === sq2)!.dots, 1);
  assert.deepEqual(sparseWs.events.find(e => e.id === sq2)!.start, fraction(1, 2));

  // attachDotResolving strips staccato on quarter note & bumps direct neighbor on barline overflow leaving later note anchored
  let conflictWs = createEmptyWorkspace();
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', 'half', 0, fraction(0)));
  const ch = conflictWs.events[0]!.id;
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', 'quarter', 0, fraction(1, 2)));
  const cq = conflictWs.events[1]!.id;
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  const cqLast = conflictWs.events[2]!.id;
  const overflowDot = attachDotResolving(conflictWs, puzzle, ch);
  assert.equal(overflowDot.ok, true);
  assert.equal(overflowDot.ok && overflowDot.mode, 'replace');
  assert.deepEqual(overflowDot.ok && overflowDot.detail?.removedEventIds, [cq]);
  conflictWs = must(overflowDot);
  assert.equal(conflictWs.events.find(e => e.id === cq), undefined);
  assert.deepEqual(conflictWs.events.find(e => e.id === cqLast)!.start, fraction(3, 4));

  // Cross-measure moveDot onto staccato quarter strips staccato cleanly
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', 'quarter', 1, fraction(0)));
  const m2q = conflictWs.events.find(e => e.measure === 1)!.id;
  conflictWs = must(attachArticulation(conflictWs, puzzle, m2q, 'staccato'));
  const crossDot = moveDot(conflictWs, puzzle, ch, m2q);
  assert.equal(crossDot.ok, true);
  assert.equal(crossDot.ok && crossDot.mode, 'replace');
  assert.deepEqual(crossDot.ok && crossDot.detail?.removedMarks, [{ eventId: m2q, mark: 'articulation' }]);
  conflictWs = must(crossDot);
  assert.equal(conflictWs.events.find(e => e.id === m2q)!.dots, 1);
  assert.equal(conflictWs.events.find(e => e.id === m2q)!.articulation, undefined);

  // Invalid targets for moveDot
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', 'whole', 0, fraction(0)));
  const wholeId = conflictWs.events.find(e => e.type === 'whole')!.id;
  assert.equal(moveDot(conflictWs, puzzle, m2q, wholeId).ok, false);
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'rest', 'quarter', 1, fraction(1, 2)));
  const restId = conflictWs.events.find(e => e.kind === 'rest')!.id;
  assert.equal(moveDot(conflictWs, puzzle, m2q, restId).ok, false);
  conflictWs = must(placeOrReplaceEvent(conflictWs, puzzle, 'note', '16th', 1, fraction(3, 4)));
  const s16Id = conflictWs.events.find(e => e.type === '16th')!.id;
  assert.equal(moveDot(conflictWs, puzzle, m2q, s16Id).ok, false);

  assertInventoryConserved(puzzle, ws);
  assertInventoryConserved(puzzle, sparseWs);
  assertInventoryConserved(puzzle, conflictWs);
});

test('moveTie, moveDynamic, and moveArticulation support moving, swapping, incompatibility cleanup, and inventory conservation', () => {
  const puzzle = buildEditingPuzzle();
  let ws = createEmptyWorkspace();
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'half', 0, fraction(0)));
  const h1 = ws.events[0]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(1, 2)));
  const q1 = ws.events[1]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 0, fraction(3, 4)));
  const q2 = ws.events[2]!.id;
  ws = must(placeOrReplaceEvent(ws, puzzle, 'note', 'quarter', 1, fraction(0)));
  const m2q = ws.events[3]!.id;

  // Tie move at remaining['mod:tie'] === 0
  ws = must(attachTie(ws, puzzle, h1, q1));
  const tieId = ws.ties[0]!.id;
  assert.equal(remainingPieceCounts(puzzle, ws)['mod:tie'], 0);
  const tieSame = moveTie(ws, puzzle, tieId, h1, q1);
  assert.equal(tieSame.ok, true);
  assert.equal(tieSame.ok && tieSame.changed, false);
  assert.equal(moveTie(ws, puzzle, tieId, h1, m2q).ok, false);
  const tieMoved = moveTie(ws, puzzle, tieId, q1, q2);
  assert.equal(tieMoved.ok, true);
  assert.equal(tieMoved.ok && tieMoved.mode, 'move');
  ws = must(tieMoved);
  assert.deepEqual(ws.ties[0], { id: tieId, fromId: q1, toId: q2 });

  // Dynamic move and swap
  ws = must(attachDynamic(ws, puzzle, h1, 'p'));
  const dynMoved = moveDynamic(ws, puzzle, h1, q1);
  assert.equal(dynMoved.ok, true);
  assert.equal(dynMoved.ok && dynMoved.mode, 'move');
  ws = must(dynMoved);
  assert.equal(ws.events.find(e => e.id === h1)!.dynamic, undefined);
  assert.equal(ws.events.find(e => e.id === q1)!.dynamic, 'p');

  ws = must(attachDynamic(ws, puzzle, m2q, 'f'));
  const dynSwap = moveDynamic(ws, puzzle, q1, m2q);
  assert.equal(dynSwap.ok, true);
  assert.equal(dynSwap.ok && dynSwap.mode, 'swap');
  ws = must(dynSwap);
  assert.equal(ws.events.find(e => e.id === q1)!.dynamic, 'f');
  assert.equal(ws.events.find(e => e.id === m2q)!.dynamic, 'p');

  // Articulation move, compatible swap, incompatible swap -> replace, and staccato rejection on half
  ws = must(attachArticulation(ws, puzzle, q1, 'accent'));
  ws = must(attachArticulation(ws, puzzle, q2, 'staccato'));
  const artSwap = moveArticulation(ws, puzzle, q1, q2);
  assert.equal(artSwap.ok, true);
  assert.equal(artSwap.ok && artSwap.mode, 'swap');
  ws = must(artSwap);
  assert.equal(ws.events.find(e => e.id === q1)!.articulation, 'staccato');
  assert.equal(ws.events.find(e => e.id === q2)!.articulation, 'accent');

  // Cannot move staccato onto half note
  assert.equal(moveArticulation(ws, puzzle, q1, h1).ok, false);

  // Move accent from q2 onto empty h1, then move accent from h1 onto staccato q1 -> incompatible swap becomes replace (staccato returned)
  ws = must(moveArticulation(ws, puzzle, q2, h1));
  const artReplace = moveArticulation(ws, puzzle, h1, q1);
  assert.equal(artReplace.ok, true);
  assert.equal(artReplace.ok && artReplace.mode, 'replace');
  assert.deepEqual(artReplace.ok && artReplace.detail?.removedMarks, [{ eventId: q1, mark: 'articulation' }]);
  assert.deepEqual(artReplace.ok && artReplace.detail?.returnedLabels, ['staccato']);
  ws = must(artReplace);
  assert.equal(ws.events.find(e => e.id === h1)!.articulation, undefined);
  assert.equal(ws.events.find(e => e.id === q1)!.articulation, 'accent');
  assert.equal(remainingPieceCounts(puzzle, ws)['art:staccato'], 1);

  assertInventoryConserved(puzzle, ws);
});
