import { MIC_HOLD_MS } from './microphone.ts';
import { handCode, OPEN_FINGERING } from '../../../shared/input/fingering-code.ts';
import { acceptsNote, type FingeringConfiguration, type NoteAnswer } from '../domain/fingering.ts';
import { chromatic, type WrittenPitch } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';

const tiers = [
  { through: 5, note: 800, gap: 250, response: 5000 },
  { through: 9, note: 650, gap: 200, response: 4000 },
  { through: 13, note: 500, gap: 150, response: 3000 },
  { through: Infinity, note: 400, gap: 100, response: 2500 },
];
export type MemoryInput = 'direct' | 'fingering' | 'mic';
export const memoryTiming = {
  prepare: 700, celebrate: 850, fingeringSettle: 120, keyboardAccidental: 90,
  roundsPerStep: 4, responseStep: 500,
  minimumResponse: { direct: 1000, fingering: 1500, mic: 2000 },
};
export function memoryRoundTiming(length: number, input: MemoryInput) {
  const tier = tiers.find(t => length <= t.through)!;
  const steps = Math.max(0, Math.floor((length - 14) / memoryTiming.roundsPerStep));
  return {...tier, response: Math.max(memoryTiming.minimumResponse[input], tier.response - steps * memoryTiming.responseStep)};
}
export type MemoryPhase = 'setup' | 'watch' | 'gap' | 'prepare' | 'response' | 'complete' | 'over';

/** Map each pitch in the pool to pitches whose accepted hand shapes never overlap it. */
export function disjointFingeringNeighbors(pool: readonly WrittenPitch[], chart: FingeringConfiguration): Map<WrittenPitch, WrittenPitch[]> {
  const fingerings = pool.map(note => ({note, shapes: (chart.pitches[chromatic(note)] ?? []).map(handCode)}))
    .filter(candidate => candidate.shapes.length > 0);
  const following = new Map<WrittenPitch, WrittenPitch[]>();
  for (const {note, shapes} of fingerings) {
    following.set(note, fingerings.filter(other => shapes.every(code => !other.shapes.includes(code))).map(other => other.note));
  }
  return following;
}

function sequenceChoices(pool: Preset['pool'], input: MemoryInput, chart?: FingeringConfiguration) {
  if (input === 'direct') return () => pool;
  if (input === 'mic') {
    if (new Set(pool.map(chromatic)).size < 2) throw Error('Choose at least two different pitches for microphone play.');
    return (last?: WrittenPitch) => last ? pool.filter(note => chromatic(note) !== chromatic(last)) : pool;
  }
  // String selection is optional, so compare the physical hand shapes of every accepted alternate.
  const following = chart ? disjointFingeringNeighbors(pool, chart) : new Map<WrittenPitch, WrittenPitch[]>();
  const opening: WrittenPitch[] = [];
  for (const [note, choices] of following) {
    const shapes = (chart?.pitches[chromatic(note)] ?? []).map(handCode);
    if (choices.length && !shapes.includes(OPEN_FINGERING)) opening.push(note);
  }
  if (!opening.length) throw Error('Choose two notes with no fingering in common, including one that requires a finger or valve.');
  return (last?: WrittenPitch) => last ? following.get(last)! : opening;
}

/** Each timed transition begins when it is shown, so a delayed frame cannot skip a cue. */
export class NoteMemory {
  readonly preset: Preset;
  readonly input: MemoryInput;
  private readonly choices: (last?: WrittenPitch) => Preset['pool'];
  private random: () => number;
  readonly sequence: WrittenPitch[] = [];
  phase: MemoryPhase = 'setup';
  index = 0;
  score = 0;
  deadline = 0;
  submitted?: NoteAnswer;
  timing: ReturnType<typeof memoryRoundTiming>;
  constructor(preset: Preset, random = Math.random, input: MemoryInput = 'direct', chart?: FingeringConfiguration) {
    this.preset = preset;
    this.input = input;
    this.choices = sequenceChoices(preset.pool, input, chart);
    this.random = random;
    this.timing = memoryRoundTiming(1, input);
  }
  private beginResponse(now: number) {
    this.index = 0;
    this.phase = 'response';
    this.deadline = now + this.timing.response;
  }
  get pitch() { return this.sequence[this.index]!; }
  private nextRound(now: number) {
    const pool = this.choices(this.sequence.at(-1));
    this.sequence.push(pool[Math.floor(this.random() * pool.length)]!);
    this.timing = memoryRoundTiming(this.sequence.length, this.input);
    this.index = 0;
    this.phase = 'watch';
    this.deadline = now + this.timing.note;
  }
  start(now: number) { if (this.phase === 'setup') this.nextRound(now); }
  advance(now: number, pendingAttack?: number) {
    if (now < this.deadline) return;
    switch (this.phase) {
      case 'watch':
        if (this.index + 1 < this.sequence.length) {
          this.phase = 'gap'; this.deadline = now + this.timing.gap;
        } else if (this.input === 'mic') {
          this.phase = 'prepare'; this.deadline = now + memoryTiming.prepare;
        } else this.beginResponse(now);
        break;
      case 'gap':
        this.index++; this.phase = 'watch'; this.deadline = now + this.timing.note;
        break;
      case 'prepare':
        this.beginResponse(now);
        break;
      case 'response':
        // A stable attack begun in time may finish microphone validation after zero.
        if (pendingAttack === undefined || pendingAttack >= this.deadline || now - pendingAttack > MIC_HOLD_MS + 200) this.phase = 'over';
        break;
      case 'complete': this.nextRound(now); break;
    }
  }
  answer(answer: NoteAnswer, now: number, onset = now) {
    if (this.phase !== 'response') return;
    if (onset >= this.deadline) { this.phase = 'over'; return; }
    if (!acceptsNote(this.pitch, answer, this.preset.instrument)) {
      this.phase = 'over'; this.submitted = answer; return;
    }
    if (++this.index === this.sequence.length) {
      this.score = this.sequence.length;
      this.phase = 'complete'; this.deadline = now + memoryTiming.celebrate;
    } else this.deadline = now + this.timing.response;
  }
}
