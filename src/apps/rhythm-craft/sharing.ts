import { names as brandNames } from '../../shared/brand/names.ts';
import { compare, fraction } from '../../music/fraction.ts';
import { createScore, deriveScore } from '../../music/score.ts';
import type { RhythmScore } from '../../music/score.ts';
import { TONE_SOUNDS, type ToneSound } from '../../music/tone-sounds.ts';
import { bool, choice, list, number, record, text, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import type { InstrumentScope } from '../rhythm-walk/shared/figures.ts';
import {
  generationIssue,
  ingredients,
  selectedMeters,
  sixteenthPatterns,
  type GenerationSettings,
  type IngredientId,
  type SixteenthPatternId,
} from '../rhythm-walk/shared/generation.ts';
import { meters as allMeters, type CountMeter } from '../rhythm-walk/shared/meter.ts';
import {
  adaptGenerationSettings,
  compatibleMeters,
  CRAFT_EXCLUDED_INGREDIENTS,
  craftConfigLabel,
  craftConfigMetersLabel,
  craftPresets,
  getCraftPreset,
} from './config.ts';
import {
  articulationMarks,
  dynamicLevels,
  materialRewardForPieces,
  pieceSpecsFromPuzzle,
  snapStepForScore,
  type ArticulationMark,
  type CraftConfig,
  type CraftMeterChoice,
  type CraftPresetId,
  type CraftPuzzle,
  type DynamicMark,
  type EventExpression,
  type MaterialCounts,
} from './model.ts';

export interface SharedCraftPuzzle {
  readonly score: RhythmScore;
  readonly expressions: Readonly<Record<string, EventExpression>>;
}

export interface RhythmCraftActivity {
  readonly config: CraftConfig;
  readonly bpm: number;
  readonly sound: ToneSound;
  readonly puzzle?: SharedCraftPuzzle;
}

const soundValues = TONE_SOUNDS.map(s => s.value);
const presetIds = craftPresets.map(p => p.id);
const excludedIngredients = new Set<IngredientId>(CRAFT_EXCLUDED_INGREDIENTS);
const validIngredients = ingredients.map(i => i.id).filter(id => !excludedIngredients.has(id));
const validSixteenthPatterns = sixteenthPatterns.map(p => p.id);
const scopes: readonly InstrumentScope[] = ['general', 'percussion'];

export function totalMaterialCount(counts: MaterialCounts): number {
  return counts.structure + counts.detail + counts.connectors + counts.decor;
}

export function craftPuzzleTotal(puzzle: SharedCraftPuzzle | CraftPuzzle): number {
  const pieces = 'pieces' in puzzle ? puzzle.pieces : pieceSpecsFromPuzzle(puzzle.score, puzzle.expressions);
  return totalMaterialCount(materialRewardForPieces(pieces));
}

export function captureCraftPuzzle(puzzle: CraftPuzzle): SharedCraftPuzzle {
  return {
    score: structuredClone(puzzle.score),
    expressions: structuredClone(puzzle.expressions),
  };
}

export function captureRhythmCraft(
  config: CraftConfig,
  bpm: number,
  sound: ToneSound,
  puzzle?: CraftPuzzle,
): RhythmCraftActivity {
  return rhythmCraftAdapter.validate({
    config,
    bpm,
    sound,
    ...(puzzle ? { puzzle: captureCraftPuzzle(puzzle) } : {}),
  });
}

export function hydrateCraftPuzzle(
  id: string,
  config: CraftConfig,
  shared: SharedCraftPuzzle,
): CraftPuzzle {
  const score = createScore(shared.score);
  deriveScore(score);
  const firstMeter = score.measures[0]!.meter;
  const meter = `${firstMeter[0]}/${firstMeter[1]}` as CountMeter;
  const expressions = Object.freeze(
    Object.fromEntries(
      Object.entries(shared.expressions).map(([key, expr]) => [
        key,
        Object.freeze({
          ...(expr.dynamic ? { dynamic: expr.dynamic } : {}),
          ...(expr.articulation ? { articulation: expr.articulation } : {}),
        }),
      ]),
    ),
  );
  const pieces = pieceSpecsFromPuzzle(score, expressions);
  const reward = materialRewardForPieces(pieces);
  const snapStep = snapStepForScore(score);
  return Object.freeze({
    id,
    config: structuredClone(config),
    score,
    meter,
    expressions,
    pieces,
    reward,
    snapStep,
  });
}

export function describeRhythmCraft(activity: RhythmCraftActivity): string {
  const label = craftConfigLabel(activity.config);
  const meterText = activity.puzzle
    ? activity.puzzle.score.measures[0]!.meter.join('/')
    : craftConfigMetersLabel(activity.config);
  return `${label} · ${meterText} · ${activity.bpm} BPM`;
}

function validateGeneration(raw: unknown): GenerationSettings {
  const gen = record(raw, [
    'meters',
    'measures',
    'ingredients',
    'allowUnintuitiveNotation',
    'ties',
    'syncopation',
    'sixteenthPatterns',
    'figureProfile',
    'teachingPreset',
    'restrictions',
  ]);
  const measures = number(gen.measures, 2, 2, true);
  const meterRaw = list(gen.meters, allMeters.length);
  if (meterRaw.length === 0) throw new Error('Select at least one time signature.');
  const meters = [...new Set(meterRaw.map(m => choice(m, allMeters)))];
  const ingRaw = list(gen.ingredients, ingredients.length);
  const ingList = [...new Set(ingRaw.map(i => choice(i, validIngredients)))];
  const allowUnintuitiveNotation = bool(gen.allowUnintuitiveNotation);
  const ties = gen.ties === undefined ? false : bool(gen.ties);
  const syncopation = gen.syncopation === undefined ? false : bool(gen.syncopation);

  let patterns: SixteenthPatternId[] | undefined;
  if (gen.sixteenthPatterns !== undefined) {
    patterns = [...new Set(list(gen.sixteenthPatterns, validSixteenthPatterns.length).map(p => choice(p, validSixteenthPatterns)))];
  }

  let figureProfile: GenerationSettings['figureProfile'];
  if (gen.figureProfile !== undefined) {
    const fp = record(gen.figureProfile, ['version', 'level', 'scope']);
    const version = number(fp.version, 1, 1, true);
    const level = number(fp.level, 1, 4, true);
    const scope = choice(fp.scope, scopes);
    figureProfile = { version: version as 1, level, scope };
  }

  let teachingPreset: GenerationSettings['teachingPreset'];
  if (gen.teachingPreset !== undefined) {
    const tp = record(gen.teachingPreset, ['id', 'version', 'customized', 'scope']);
    const id = text(tp.id, 40);
    const version = number(tp.version, 1, 10, true);
    const customized = bool(tp.customized);
    const scope = tp.scope === undefined ? undefined : choice(tp.scope, scopes);
    teachingPreset = { id, version, customized, ...(scope ? { scope } : {}) };
  }

  let restrictions: GenerationSettings['restrictions'];
  if (gen.restrictions !== undefined) {
    const res = record(gen.restrictions, ['pairedEighths', 'noQuarterRestBeatOne']);
    restrictions = {
      pairedEighths: bool(res.pairedEighths),
      noQuarterRestBeatOne: bool(res.noQuarterRestBeatOne),
    };
  }

  return {
    meters,
    measures,
    ingredients: ingList,
    allowUnintuitiveNotation,
    ties,
    syncopation,
    ...(patterns ? { sixteenthPatterns: patterns } : {}),
    ...(figureProfile ? { figureProfile } : {}),
    ...(teachingPreset ? { teachingPreset } : {}),
    ...(restrictions ? { restrictions } : {}),
  };
}

function validateConfig(raw: unknown): CraftConfig {
  const cfg = record(raw, ['presetId', 'meter', 'elements', 'scope', 'generation']);
  const presetId = choice(cfg.presetId, presetIds) as CraftPresetId;
  const preset = getCraftPreset(presetId);
  const scope = cfg.scope === undefined ? undefined : choice(cfg.scope, scopes);
  if (scope === 'percussion' && preset.group !== 'uil') {
    throw new Error('Percussion scope is only supported for UIL presets.');
  }
  const generation = cfg.generation === undefined ? undefined : validateGeneration(cfg.generation);
  const allowed = generation ? selectedMeters(generation) : compatibleMeters(presetId);
  const meter = choice(cfg.meter, ['auto', ...allowed]) as CraftMeterChoice;
  const el = record(cfg.elements, ['notes', 'rests', 'dots', 'ties', 'dynamics', 'articulations']);
  if (el.notes !== true) throw new Error('Notes element must stay enabled.');
  const result: CraftConfig = {
    presetId,
    meter,
    elements: {
      notes: true,
      rests: bool(el.rests),
      dots: bool(el.dots),
      ties: bool(el.ties),
      dynamics: bool(el.dynamics),
      articulations: bool(el.articulations),
    },
    ...(scope === 'percussion' ? { scope } : {}),
    ...(generation ? { generation } : {}),
  };
  const issue = generationIssue(adaptGenerationSettings(result));
  if (issue) throw new Error(issue);
  return result;
}

function validateSharedPuzzle(raw: unknown, config: CraftConfig): SharedCraftPuzzle {
  const puzzleRaw = record(raw, ['score', 'expressions']);
  const scoreInput = record(puzzleRaw.score, ['measures']);
  const measures = list(scoreInput.measures, 2);
  if (measures.length !== 2) throw new Error(`${brandNames.craft} puzzles require two measures.`);
  const allowedMeters = config.generation
    ? selectedMeters(adaptGenerationSettings(config))
    : compatibleMeters(config.presetId);
  let expectedMeter: string | undefined;

  for (const measure of measures) {
    const m = record(measure, ['meter', 'notes']);
    const meterParts = list(m.meter, 2);
    if (meterParts.length !== 2) throw new Error('Unsupported meter.');
    const meterStr = `${meterParts[0]}/${meterParts[1]}`;
    if (!allowedMeters.includes(meterStr as CountMeter)) {
      throw new Error('Puzzle meter is incompatible with the selected preset.');
    }
    if (config.meter !== 'auto' && meterStr !== config.meter) {
      throw new Error('Puzzle meter does not match the selected meter.');
    }
    if (!expectedMeter) expectedMeter = meterStr;
    else if (meterStr !== expectedMeter) throw new Error('Both measures must share one meter.');

    for (const note of list(m.notes, 32)) {
      const n = record(note, ['id', 'kind', 'type', 'dots', 'timeModification', 'tieNext']);
      text(n.id, 80);
      const kind = choice(n.kind, ['note', 'rest']);
      if (n.timeModification !== undefined) throw new Error(`Tuplets are not supported in ${brandNames.craft}.`);
      if (n.dots !== 0 && n.dots !== 1) throw new Error('Invalid dot count.');
      const tieNext = bool(n.tieNext);
      if (!config.elements.rests && kind !== 'note') throw new Error('Puzzle contains rests while Rests are disabled.');
      if (kind === 'rest' && n.dots !== 0) throw new Error(`Rests cannot carry dots in ${brandNames.craft}.`);
      if (!config.elements.dots && n.dots !== 0) throw new Error('Puzzle contains dots while Dots are disabled.');
      if (n.dots === 1 && (n.type === 'whole' || n.type === '16th')) {
        throw new Error(`Whole and 16th notes cannot take dots in ${brandNames.craft}.`);
      }
      if (!config.elements.ties && tieNext) throw new Error('Puzzle contains ties while Ties are disabled.');
    }
  }

  const score = createScore(puzzleRaw.score as RhythmScore);
  const derived = deriveScore(score);
  const noteSymbolById = new Map(
    derived.symbols.filter(s => s.source.kind === 'note').map(s => [s.source.id, s]),
  );

  const exprInput = record(puzzleRaw.expressions, [...noteSymbolById.keys()]);
  const expressions: Record<string, EventExpression> = {};
  for (const [id, value] of Object.entries(exprInput)) {
    const sym = noteSymbolById.get(id);
    if (!sym) throw new Error('Expression target must be a note in the puzzle.');
    const entry = record(value, ['dynamic', 'articulation']);
    let dynamic: DynamicMark | undefined;
    let articulation: ArticulationMark | undefined;
    if (entry.dynamic !== undefined) {
      if (!config.elements.dynamics) throw new Error('Puzzle contains dynamics while Dynamics are disabled.');
      dynamic = choice(entry.dynamic, dynamicLevels);
    }
    if (entry.articulation !== undefined) {
      if (!config.elements.articulations) {
        throw new Error('Puzzle contains articulations while Articulations are disabled.');
      }
      articulation = choice(entry.articulation, articulationMarks);
      if (
        articulation === 'staccato' &&
        (sym.tiedToPrevious || sym.source.tieNext || compare(sym.duration, fraction(1, 4)) > 0)
      ) {
        throw new Error('Staccato requires an untied quarter note or shorter.');
      }
    }
    if (!dynamic && !articulation) throw new Error('Empty expression entry.');
    expressions[id] = {
      ...(dynamic ? { dynamic } : {}),
      ...(articulation ? { articulation } : {}),
    };
  }

  const shared: SharedCraftPuzzle = { score, expressions };
  if (craftPuzzleTotal(shared) <= 0) throw new Error('Puzzle must include at least one scoreable piece.');
  return shared;
}

export const rhythmCraftAdapter: ActivityAdapter<RhythmCraftActivity> = {
  app: 'rhythm-craft',
  version: 1,
  path: () => '/rhythm/?game=rhythm-craft',
  validate(input) {
    const raw = record(input, ['config', 'bpm', 'sound', 'puzzle']);
    const config = validateConfig(raw.config);
    const bpm = number(raw.bpm, 40, 200, true);
    const sound = choice(raw.sound, soundValues);
    if (raw.puzzle === undefined) return { config, bpm, sound };
    const puzzle = validateSharedPuzzle(raw.puzzle, config);
    return { config, bpm, sound, puzzle };
  },
  describe: describeRhythmCraft,
};
