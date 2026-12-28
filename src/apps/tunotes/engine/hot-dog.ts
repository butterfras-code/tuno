import { inputInstruments, instrumentAvailability } from '../domain/input.ts';
import { sequenceProblem, targetChoices, type TargetInput } from '../domain/playability.ts';
import { instruments } from '../domain/presets.ts';
import { highestRise, soundsHigher } from './microphone.ts';
import type { SpelledPitch } from '../domain/notation.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { pitchSyllable, movableReady } from '../domain/solfege.ts';
import { pitchLabel, spelling } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';
import { acceptsNote, type NoteAnswer } from '../domain/fingering.ts';
import { createTimeline } from '../../../music/rhythm.ts';
import { displayNames, MAX_PLAYERS } from './multiplayer.ts';

export interface RelayRules { start: number; beats: number; rounds: number; increase: number; maximum?: number }
export const speedPresets = {
  Steady: { turns: 0, increase: 0 },
  Gentle: { turns: 12, increase: 5 },
  Classic: { turns: 8, increase: 10 },
  Zoomies: { turns: 4, increase: 20 },
};
export function relayPresetRules(name: keyof typeof speedPresets, playerCount: number): RelayRules {
  const { turns, increase } = speedPresets[name];
  return { start: 60, beats: 4, rounds: Math.max(1, Math.ceil(turns / playerCount)), increase };
}
export interface RelaySeat { name: string; preset: Preset; input: string }
export function relayInput({input, preset, name}: RelaySeat): TargetInput {
  const item = inputInstruments.find(item => item.value === input);
  const method = input === 'mic'
    ? { micOffset: (instruments.find(i => i.id === preset.instrument)?.transpose ?? 0) - (soundsHigher(preset.instrument) ? highestRise : 0) }
    : { chart: item && instrumentAvailability(item, preset).chart };
  const problem = sequenceProblem(preset.pool, method);
  if (problem) throw Error(name + ' · ' + problem);
  return method;
}

export function relayRoster(seats: RelaySeat[], count: number, quick: boolean, sharedNames: readonly string[] = []) {
  if (!Number.isInteger(count) || count < 2 || count > MAX_PLAYERS) throw Error('Choose 2–' + MAX_PLAYERS + ' players.');
  const players = Array.from({length: count}, (_, i) => {
    const seat = seats[quick ? 0 : i];
    if (!seat?.preset.pool.length) throw Error('Choose notes for every player.');
    return {...seat, id: String(i), name: (quick ? sharedNames[i]?.trim() : seat.name.trim()) || 'Player ' + (i + 1)};
  });
  const names = displayNames(players);
  return players.map(p => ({...p, name: names.get(p.id)!}));
}

export type PendingAttack = { onset: number; limit: number };
export class HotDog {
  readonly players: readonly RelaySeat[];
  readonly rules: RelayRules;
  readonly eliminated: {seat: number; reason: string; expected: string; entered?: string}[] = [];
  private readonly inputs: TargetInput[];
  private readonly lastHand = new Map<number, SpelledPitch>();
  private lastSound?: { pitch: SpelledPitch; offset: number };
  private rotation: number[];
  private survivors: number[];
  private clock: ReturnType<typeof createTimeline>;
  private random: () => number;
  bpm: number;
  round = 1;
  active = 0;
  prompt = 0;
  pitchIndex = 0;
  left = 0;
  countdown = 0;
  opened = 0;
  deadline = 0;
  feedback = '';
  lastOutcome?: 'pass' | 'out';
  turnHandoffs = false;
  private confirmedPrompt = 0;
  phase: 'handoff' | 'waiting' | 'eliminated' | 'playing' | 'over' = 'waiting';
  constructor(players: readonly RelaySeat[], rules: RelayRules, firstBeat: number, random = Math.random) {
    if (players.length < 2 || players.some(p => !p.preset.pool.length)) throw Error('Choose players and notes.');
    if (![rules.start, rules.beats, rules.rounds].every(n => Number.isSafeInteger(n) && n > 0)
      || !Number.isSafeInteger(rules.increase) || rules.increase < 0
      || (rules.maximum !== undefined && (!Number.isSafeInteger(rules.maximum) || rules.maximum < rules.start))) throw Error('Check the tempo settings. Maximum BPM must be at least the starting BPM.');
    this.inputs = players.map(relayInput);
    this.players = players; this.rules = {...rules}; this.random = random;
    this.bpm = rules.start;
    this.survivors = players.map((_, i) => i);
    this.rotation = [...this.survivors];
    this.clock = createTimeline(firstBeat / 1000);
  }
  get nextBeat() { return this.clock.time * 1000; }
  get remaining() { return this.survivors.length; }
  get next() { return this.rotation[0] ?? this.survivors[0]!; }
  get player() { return this.players[this.active]!; }
  get pitch() { return this.player.preset.pool[this.pitchIndex]!; }
  private finish(reason = '', answer?: NoteAnswer) {
    this.lastOutcome = reason ? 'out' : 'pass';
    if (reason) {
      const {input,preset} = this.player;
      const solfege = answer && 'kind' in answer && answer.kind === 'solfege' ? answer : undefined;
      const movable = solfege ? solfege.doAccidental !== undefined : input === 'movable-do' && movableReady(preset);
      const expected = solfege || input === 'movable-do' || input === 'fixed-do' ? pitchSyllable(this.pitch,movable ? preset.key : undefined) : pitchLabel(this.pitch);
      const entered = solfege?.syllable ?? (answer && !('kind' in answer) ? spelling(answer) : undefined);
      this.eliminated.push({seat:this.active,reason,expected,...(entered ? {entered} : {})});
      this.survivors = this.survivors.filter(i => i !== this.active);
    }
    this.feedback = this.player.name + (reason ? ' is out · ' + reason : ` passed ${brandNames.character}!`);
    this.countdown = reason ? 4 : 0;
    this.phase = reason ? 'eliminated' : 'waiting';
  }
  eligible(attack: PendingAttack | undefined, now: number) {
    return !!attack && attack.onset >= this.opened && attack.onset < this.deadline && now >= attack.onset && now <= attack.onset + attack.limit;
  }
  private get handoffDue() {
    if (!this.turnHandoffs || this.remaining < 2 || this.confirmedPrompt === this.prompt) return false;
    return this.phase === 'waiting' || (this.phase === 'eliminated' && this.countdown === 1);
  }
  continueTurn(firstBeat: number, skipFuture: boolean) {
    if (this.phase !== 'handoff') return;
    this.confirmedPrompt = this.prompt;
    this.turnHandoffs = !skipFuture;
    this.clock = createTimeline(firstBeat / 1000);
    this.phase = 'waiting';
  }
  /** The next click stays on its scheduled boundary as the input decision changes. */
  nextClick(): 'accent' | 'beat' | 'silent' {
    if (this.phase === 'over' || this.phase === 'handoff' || this.handoffDue) return 'silent';
    if (this.phase === 'eliminated') {
      if (this.countdown > 1) return 'beat';
      return this.remaining === 1 ? 'silent' : 'accent';
    }
    if (this.phase === 'waiting') return 'accent';
    return 'beat';
  }
  expire(now: number, attack?: PendingAttack) {
    if (this.phase === 'playing' && now >= this.deadline && !this.eligible(attack, now)) this.finish('Time ran out');
  }
  answer(answer: NoteAnswer, prompt: number, now: number, attack?: PendingAttack) {
    if (this.phase !== 'playing' || prompt !== this.prompt || now < this.opened) return;
    if (attack && (attack.onset < this.opened || attack.onset > now)) return;
    if (now >= this.deadline && !this.eligible(attack, now)) { this.expire(now); return; }
    this.finish(acceptsNote(this.pitch, answer, this.player.preset.instrument) ? '' : 'Wrong note', answer);
  }
  /** Called at each scheduled audio boundary. A timeout starts the count at this boundary. */
  beat(attack?: PendingAttack) {
    if (this.phase === 'handoff') return;
    if (this.handoffDue) {
      this.countdown = 0;
      this.phase = 'handoff';
      return;
    }
    const time = this.nextBeat;
    if (this.phase === 'eliminated' && --this.countdown === 0)
      this.phase = this.remaining === 1 ? 'over' : 'waiting';
    this.expire(time, attack);
    if (this.phase === 'over') return;
    if (this.phase === 'waiting') {
      if (!this.rotation.length) {
        this.round++;
        this.rotation = [...this.survivors];
        if ((this.round - 1) % this.rules.rounds === 0) {
          this.bpm = Math.min(this.rules.maximum ?? Infinity, this.bpm + this.rules.increase);
        }
      }
      this.active = this.rotation.shift()!;
      // Each student has their own hand. One microphone listens across all seats, even after a pause.
      const input = this.inputs[this.active]!, pool = this.player.preset.pool;
      const choices = input.micOffset === undefined
        ? targetChoices(pool, input, this.lastHand.get(this.active))
        : targetChoices(pool, input, this.lastSound?.pitch, this.lastSound?.offset);
      const pitch = choices[Math.floor(this.random() * choices.length)]!;
      this.pitchIndex = pool.indexOf(pitch);
      if (input.chart) this.lastHand.set(this.active, pitch);
      if (input.micOffset !== undefined) this.lastSound = { pitch, offset: input.micOffset };
      this.prompt++; this.opened = time; this.left = this.rules.beats;
      this.phase = 'playing';
    } else if (this.phase === 'playing') this.left = Math.max(0, this.left - 1);
    this.clock.next({tempo: this.bpm, beats: 1, subdivision: 1});
    // Derive expiry from the same accumulated boundaries as the audio clock.
    if (this.phase !== 'playing') return;
    if (this.left === this.rules.beats) this.deadline = time + this.left * 60000 / this.bpm;
    if (this.left === 1) this.deadline = this.nextBeat;
  }
}
