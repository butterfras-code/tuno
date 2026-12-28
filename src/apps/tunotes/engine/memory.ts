import { MIC_HOLD_MS } from './microphone.ts';
import { sequenceProblem, targetChoices } from '../domain/playability.ts';
import { acceptsNote, type FingeringConfiguration, type NoteAnswer } from '../domain/fingering.ts';
import { type SpelledPitch } from '../domain/notation.ts';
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

/** Each timed transition begins when it is shown, so a delayed frame cannot skip a cue. */
export class NoteMemory {
  readonly preset: Preset;
  readonly input: MemoryInput;
  private readonly choices: (last?: SpelledPitch) => Preset['pool'];
  private random: () => number;
  readonly sequence: SpelledPitch[] = [];
  phase: MemoryPhase = 'setup';
  index = 0;
  score = 0;
  deadline = 0;
  submitted?: NoteAnswer;
  timing: ReturnType<typeof memoryRoundTiming>;
  constructor(preset: Preset, random = Math.random, input: MemoryInput = 'direct', chart?: FingeringConfiguration, micOffset = 0) {
    this.preset = preset;
    this.input = input;
    if (input === 'fingering' && !chart) throw Error('Choose an instrument for fingering play.');
    const method = input === 'mic' ? { micOffset } : input === 'fingering' ? { chart } : {};
    const problem = sequenceProblem(preset.pool, method);
    if (problem) throw Error(problem);
    this.choices = last => targetChoices(preset.pool, method, last);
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
