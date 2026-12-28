import { compare, fraction } from '../../music/fraction.ts';
import { derivePassage, score } from '../../music/measure.ts';
import type { RhythmEvent, RhythmMeasure } from '../../music/measure.ts';
import { deriveScore } from '../../music/score.ts';
import type { RhythmScore } from '../../music/score.ts';
import {
  generateExercise,
  minimumExerciseAttacks,
} from '../rhythm-walk/shared/generation.ts';
import { meterPolicy, syncopated, type CountMeter } from '../rhythm-walk/shared/meter.ts';
import { adaptGenerationSettings } from './config.ts';
import {
  dynamicLevels,
  materialRewardForPieces,
  pieceSpecsFromPuzzle,
  snapStepForScore,
  type ArticulationMark,
  type CraftConfig,
  type CraftElementsConfig,
  type CraftPuzzle,
  type DynamicMark,
  type EventExpression,
} from './model.ts';

let puzzleSequence = 0;

function drawInt(limit: number, random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('Random source must return a number in [0, 1).');
  }
  return Math.floor(value * limit);
}

function scoreHasRest(rhythmScore: RhythmScore): boolean {
  return rhythmScore.measures.some(m => m.notes.some(n => n.kind === 'rest'));
}

function scoreHasDot(rhythmScore: RhythmScore): boolean {
  return rhythmScore.measures.some(m => m.notes.some(n => n.dots > 0));
}

function scoreHasTie(rhythmScore: RhythmScore): boolean {
  return rhythmScore.measures.some(m => m.notes.some(n => n.tieNext));
}

function collectTieCandidates(
  rhythmScore: RhythmScore,
  allowSyncopated: boolean,
): RhythmMeasure[][] {
  const policy = meterPolicy(`${rhythmScore.measures[0]!.meter[0]}/${rhythmScore.measures[0]!.meter[1]}` as CountMeter);
  const notes = rhythmScore.measures.flatMap(bar => bar.notes);
  const preferred: RhythmMeasure[][] = [];
  const fallback: RhythmMeasure[][] = [];

  for (let start = 0; start < notes.length - 1; start++) {
    for (const size of [2, 3]) {
      const chain = notes.slice(start, start + size);
      if (chain.length < size || chain.some(n => n.kind !== 'note' || n.timeModification)) break;
      const outgoing = new Set(chain.slice(0, -1).map(n => n.id));
      const candidate = rhythmScore.measures.map(bar => ({
        meter: bar.meter,
        notes: bar.notes.map(n => outgoing.has(n.id) ? { ...n, tieNext: true } : n),
      }));
      const derived = derivePassage(candidate);
      if (derived.attacks.length < minimumExerciseAttacks) continue;
      if (allowSyncopated || derived.attacks.every(a => !syncopated(a.start, a.duration, policy.pulse))) {
        preferred.push(candidate);
      } else {
        fallback.push(candidate);
      }
    }
  }
  return preferred.length ? preferred : fallback;
}

function applyCraftTies(
  rhythmScore: RhythmScore,
  syncopationAllowed: boolean,
  random: () => number,
): RhythmScore {
  if (scoreHasTie(rhythmScore)) return rhythmScore;
  const candidates = collectTieCandidates(rhythmScore, syncopationAllowed);
  if (!candidates.length) return rhythmScore;
  return score(candidates[drawInt(candidates.length, random)]!);
}

function generateExpressions(
  rhythmScore: RhythmScore,
  elements: CraftElementsConfig,
  random: () => number,
  clearDynamics: boolean,
): Readonly<Record<string, EventExpression>> {
  const derived = deriveScore(rhythmScore);
  const attacks = derived.attacks;
  const map: Record<string, { dynamic?: DynamicMark; articulation?: ArticulationMark }> = {};

  // By ear, a low note sounds softer than a high one at the same level, by more than one dynamic step. Marks at least two
  // steps apart stay apart whatever the melody does. Four levels allow only pairs, so a third mark returns to the first.
  const follows = (from: DynamicMark, first: DynamicMark) => dynamicLevels.filter(d => !clearDynamics ? d !== from
    : from === first ? Math.abs(dynamicLevels.indexOf(d) - dynamicLevels.indexOf(from)) > 1 : d === first);
  if (elements.dynamics && attacks.length > 0) {
    const firstDynamic = dynamicLevels[drawInt(dynamicLevels.length, random)]!;
    const firstId = attacks[0]!.sources[0]!.source.id;
    map[firstId] = { ...map[firstId], dynamic: firstDynamic };

    if (attacks.length >= 3) {
      const m2Index = attacks.findIndex(a => a.sources[0]!.measure === 1);
      const targetIndex = m2Index > 0 ? m2Index : Math.floor(attacks.length / 2);
      const otherDynamics = follows(firstDynamic, firstDynamic);
      const secondDynamic = otherDynamics[drawInt(otherDynamics.length, random)]!;
      const secondId = attacks[targetIndex]!.sources[0]!.source.id;
      map[secondId] = { ...map[secondId], dynamic: secondDynamic };

      if (attacks.length >= 7 && targetIndex + 2 < attacks.length && random() < 0.45) {
        const laterCandidates = follows(secondDynamic, firstDynamic);
        const thirdDynamic = laterCandidates[drawInt(laterCandidates.length, random)]!;
        const thirdIndex = Math.min(attacks.length - 1, targetIndex + 2);
        const thirdId = attacks[thirdIndex]!.sources[0]!.source.id;
        map[thirdId] = { ...map[thirdId], dynamic: thirdDynamic };
      }
    }
  }

  if (elements.articulations && attacks.length > 0) {
    const accentEligible = attacks.map(a => a.sources[0]!);
    const staccatoEligible = attacks
      .filter(
        a =>
          a.sources.length === 1 &&
          !a.sources[0]!.source.tieNext &&
          compare(a.duration, fraction(1, 4)) <= 0,
      )
      .map(a => a.sources[0]!);

    const eligibleIds = [...new Set([...accentEligible, ...staccatoEligible].map(s => s.source.id))];
    const desiredCount = Math.min(eligibleIds.length, 1 + drawInt(Math.min(3, eligibleIds.length), random));
    const pool = [...eligibleIds];

    for (let i = 0; i < desiredCount && pool.length > 0; i++) {
      const pickedId = pool.splice(drawInt(pool.length, random), 1)[0]!;
      const canStaccato = staccatoEligible.some(s => s.source.id === pickedId);
      const mark: ArticulationMark = canStaccato && random() < 0.5 ? 'staccato' : 'accent';
      map[pickedId] = { ...map[pickedId], articulation: mark };
    }
  }

  return Object.freeze(
    Object.fromEntries(Object.entries(map).map(([id, expr]) => [id, Object.freeze(expr)])),
  );
}

/** Generate a validated two-measure Rhythm Craft puzzle from configuration.
 * `clearDynamics` never puts neighboring levels, such as mp and mf, in one puzzle, so they can be told apart by ear. */
export function generateCraftPuzzle(config: CraftConfig, random = Math.random, { clearDynamics = false } = {}): CraftPuzzle {
  const settings = adaptGenerationSettings(config);
  const wantsDot = config.elements.dots && settings.ingredients.some(id => id.startsWith('dotted-'));
  const wantsRest = config.elements.rests && settings.ingredients.some(id => id.endsWith('-rest'));
  const wantsTie = config.elements.ties;

  let chosen = generateExercise(settings, random);
  // Bounded preference search so toggled-on elements reliably appear in the puzzle.
  for (let attempt = 0; attempt < 8; attempt++) {
    const hasWantedRest = !wantsRest || scoreHasRest(chosen);
    const hasWantedDot = !wantsDot || scoreHasDot(chosen);
    const canSupportTie = !wantsTie || collectTieCandidates(chosen, Boolean(settings.syncopation)).length > 0;
    if (hasWantedRest && hasWantedDot && canSupportTie) break;
    const candidate = generateExercise(settings, random);
    const scoreOf = (s: RhythmScore) =>
      Number(!wantsRest || scoreHasRest(s)) +
      Number(!wantsDot || scoreHasDot(s)) +
      Number(!wantsTie || collectTieCandidates(s, Boolean(settings.syncopation)).length > 0);
    if (scoreOf(candidate) > scoreOf(chosen)) chosen = candidate;
  }

  if (wantsTie) {
    chosen = applyCraftTies(chosen, Boolean(settings.syncopation), random);
  }

  if (!config.elements.ties && scoreHasTie(chosen)) {
    chosen = score(
      chosen.measures.map(m => ({
        meter: m.meter,
        notes: m.notes.map((n): RhythmEvent => ({ ...n, tieNext: false })),
      })),
    );
  }
  if (!config.elements.dots && scoreHasDot(chosen)) {
    throw new Error('Generated puzzle contains dots while Dots are disabled.');
  }

  deriveScore(chosen);
  const firstMeter = chosen.measures[0]!.meter;
  const meter = `${firstMeter[0]}/${firstMeter[1]}` as CountMeter;
  const expressions = generateExpressions(chosen, config.elements, random, clearDynamics);
  const pieces = pieceSpecsFromPuzzle(chosen, expressions);
  const reward = materialRewardForPieces(pieces);
  const snapStep = snapStepForScore(chosen);

  puzzleSequence += 1;
  return Object.freeze({
    id: `rc-${puzzleSequence}`,
    config: structuredClone(config),
    score: chosen,
    meter,
    expressions,
    pieces,
    reward,
    snapStep,
  });
}
